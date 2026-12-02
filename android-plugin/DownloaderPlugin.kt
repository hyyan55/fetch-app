package com.fetch.app.plugins

import android.Manifest
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.Settings
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.documentfile.provider.DocumentFile
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLException
import com.yausername.youtubedl_android.YoutubeDLRequest
import com.yausername.ffmpeg.FFmpeg
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.Calendar
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Downloader — the REAL FETCH engine.
 *
 * Wraps youtubedl-android 0.18.1 (yt-dlp + Python + QuickJS) for analysing and
 * downloading media from YouTube, TikTok, Instagram, Facebook, X and more,
 * plus a real FFmpeg binary (libffmpeg.so) for video->MP3 conversion,
 * plus a Storage Access Framework reader for WhatsApp statuses.
 *
 * No demo data anywhere: every method either does the real work on the
 * device or rejects with an honest error.
 */
@CapacitorPlugin(name = "Downloader")
class DownloaderPlugin : Plugin() {

    /** Mobile Chrome user agent for plain HTTP requests (TikTok page
     * fetches, short-link resolution, direct file downloads). */
    private companion object {
        const val MOBILE_UA =
            "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 " +
                "(KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
    }

    private var engineReady = false
    private var initError: String? = null

    /** Serializes yt-dlp self-updates. Updating the binary while another
     * yt-dlp process is running can corrupt it, so auto-update only runs
     * when no engine task is active. */
    private val engineUpdateLock = Any()
    private val activeEngineTasks = AtomicInteger(0)
    @Volatile private var autoEngineUpdateAttempted = false

    /** Direct HTTP downloads (TikTok photos/music): taskId -> connection, so
     * cancel() can abort them the same way it kills yt-dlp processes. */
    private val directDownloads = ConcurrentHashMap<String, java.net.HttpURLConnection>()
    private val cancelledDirectTasks = ConcurrentHashMap.newKeySet<String>()

    override fun load() {
        super.load()
        // A link shared into FETCH from another app lands in the launch
        // intent — capture it now; the web side pulls it with getSharedText().
        captureSharedText(activity?.intent)
        Thread {
            try {
                YoutubeDL.getInstance().init(context)
                try {
                    FFmpeg.getInstance().init(context)
                } catch (e: Exception) {
                    // FFmpeg is only needed for merging above 720p and MP3
                    // conversion; extraction of progressive formats still works.
                    android.util.Log.w("Downloader", "FFmpeg init failed: ${e.message}")
                }
                engineReady = true
            } catch (e: Exception) {
                initError = e.message ?: e.toString()
                android.util.Log.e("Downloader", "Engine init failed", e)
            }
        }.start()
    }

    // A link shared into FETCH from another app (Android share sheet, like
    // Snaptube): the other app sends ACTION_SEND with the video URL as
    // EXTRA_TEXT. The link is captured on launch (load) and on every new
    // intent while the app runs (handleOnNewIntent — the Bridge forwards
    // onNewIntent to all plugins), and the web side pulls it once with
    // getSharedText() or receives it live via the "sharedText" event.
    private var pendingSharedText: String? = null

    private fun captureSharedText(intent: Intent?) {
        if (intent?.action != Intent.ACTION_SEND) return
        if (intent.type != "text/plain") return
        val raw = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return
        // Shared text is often "caption https://..." — take the first URL.
        val url = Regex("https?://\\S+").find(raw)?.value
            ?.trimEnd('.', ',', ')', ']', '"', '\'') ?: return
        pendingSharedText = url
    }

    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        val before = pendingSharedText
        captureSharedText(intent)
        val url = pendingSharedText
        if (url != null && url != before) {
            notifyListeners("sharedText", JSObject().apply { put("text", url) })
        }
    }

    @PluginMethod
    fun getSharedText(call: PluginCall) {
        // Fallback: re-read the current activity intent. A share that
        // arrives while the app is backgrounded lands via onNewIntent, and
        // MainActivity forwards it with setIntent().
        if (pendingSharedText == null) {
            captureSharedText(activity?.intent)
        }
        val text = pendingSharedText
        pendingSharedText = null
        call.resolve(JSObject().apply { put("text", text) })
    }

    private fun requireReady(call: PluginCall): Boolean {
        if (!engineReady) {
            call.reject(initError ?: "جارٍ تهيئة محرك التنزيل، حاول بعد لحظات", "engine_not_ready")
            return false
        }
        return true
    }

    /** Never reject with a bare Exception: when its message is null/empty
     * Capacitor surfaces the error CODE ("download_failed") as the message
     * and the user sees a code instead of a reason. */
    private fun errMessage(e: Exception, fallback: String): String =
        e.message?.takeIf { it.isNotBlank() } ?: fallback

    private fun mimeFor(ext: String): String? = when (ext.lowercase()) {
        "mp4" -> "video/mp4"
        "mkv" -> "video/x-matroska"
        "webm" -> "video/webm"
        "mov" -> "video/quicktime"
        "jpg", "jpeg" -> "image/jpeg"
        "png" -> "image/png"
        "webp" -> "image/webp"
        "mp3" -> "audio/mpeg"
        "m4a" -> "audio/mp4"
        else -> null
    }

    private fun galleryRelativePath(ext: String): String? = when (ext.lowercase()) {
        "mp4", "mkv", "webm", "mov" -> "${Environment.DIRECTORY_MOVIES}/FETCH"
        "jpg", "jpeg", "png", "webp" -> "${Environment.DIRECTORY_PICTURES}/FETCH"
        "mp3", "m4a" -> "${Environment.DIRECTORY_MUSIC}/FETCH"
        else -> null
    }

    private fun galleryCollection(ext: String): Uri? = when (ext.lowercase()) {
        "mp4", "mkv", "webm", "mov" -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI
        "jpg", "jpeg", "png", "webp" -> MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        "mp3", "m4a" -> MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        else -> null
    }

    private fun galleryDirs(): List<File> = listOf(
        Environment.DIRECTORY_MOVIES,
        Environment.DIRECTORY_PICTURES,
        Environment.DIRECTORY_MUSIC
    ).map { File(Environment.getExternalStoragePublicDirectory(it), "FETCH") }

    /** Best-effort MediaScanner request with an explicit MIME type.
     * Kept only as a fallback: on the user's Honor phone a scanFile()
     * request for a file in Download/FETCH never indexed it, so the
     * video played inside FETCH but was invisible in the Gallery and
     * in the Files app's media views. publishToGallery() below is the
     * real fix; this runs when publishing is not possible. */
    private fun scanIntoGallery(path: String) {
        try {
            val mime = mimeFor(File(path).extension)
            MediaScannerConnection.scanFile(
                context,
                arrayOf(path),
                if (mime != null) arrayOf(mime) else null
            ) { scannedPath, uri ->
                Log.i("FETCH", "gallery scan $scannedPath -> $uri")
            }
        } catch (e: Exception) {
            Log.w("Downloader", "MediaScanner failed for $path", e)
        }
    }

    /** Publishes a finished download into the Gallery the official
     * Android way: insert it into MediaStore (Video -> Movies/FETCH,
     * Images -> Pictures/FETCH, Audio -> Music/FETCH) with DATE_TAKEN
     * set to now, so it appears at the top of the Gallery immediately
     * instead of depending on a MediaScanner request that may never
     * index a raw File-API write in Download/FETCH. The staging copy
     * in Download/FETCH is deleted once the published copy exists.
     * Returns the published file, or the original file unchanged if
     * publishing failed (the download itself must never be lost). */
    private fun publishToGallery(file: File): File {
        if (!file.isFile || file.length() == 0L) return file
        val ext = file.extension.lowercase()
        val mime = mimeFor(ext) ?: return file
        val relativePath = galleryRelativePath(ext) ?: return file
        val parent = file.parentFile
        val alreadyInGallery = parent?.name == "FETCH" &&
            parent.parentFile?.name?.let { it in setOf("Movies", "Pictures", "Music") } == true
        if (alreadyInGallery) {
            scanIntoGallery(file.absolutePath)
            return file
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            try {
                val publicDir = when (ext) {
                    "jpg", "jpeg", "png", "webp" -> Environment.DIRECTORY_PICTURES
                    "mp3", "m4a" -> Environment.DIRECTORY_MUSIC
                    else -> Environment.DIRECTORY_MOVIES
                }
                val dir = File(
                    Environment.getExternalStoragePublicDirectory(publicDir),
                    "FETCH"
                )
                if (!dir.exists()) dir.mkdirs()
                var target = File(dir, file.name)
                var n = 1
                while (target.exists()) {
                    target = File(dir, "${file.nameWithoutExtension}_$n.${file.extension}")
                    n++
                }
                file.inputStream().use { input ->
                    FileOutputStream(target).use { output -> input.copyTo(output) }
                }
                if (target.length() == file.length()) {
                    file.delete()
                    target.setLastModified(System.currentTimeMillis())
                    scanIntoGallery(target.absolutePath)
                    return target
                }
                target.delete()
            } catch (e: Exception) {
                Log.w("FETCH", "publishToGallery (pre-Q) failed for ${file.absolutePath}", e)
            }
            scanIntoGallery(file.absolutePath)
            return file
        }
        val collection = galleryCollection(ext) ?: return file
        var uri: Uri? = null
        try {
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
                put(MediaStore.MediaColumns.MIME_TYPE, mime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
                put(MediaStore.MediaColumns.IS_PENDING, 1)
                if (ext in setOf("mp4", "mkv", "webm", "mov", "jpg", "jpeg", "png", "webp")) {
                    put(MediaStore.MediaColumns.DATE_TAKEN, System.currentTimeMillis())
                }
            }
            uri = context.contentResolver.insert(collection, values)
                ?: throw IllegalStateException("MediaStore insert returned null")
            context.contentResolver.openOutputStream(uri)?.use { output ->
                file.inputStream().use { input -> input.copyTo(output) }
            } ?: throw IllegalStateException("MediaStore output stream unavailable")
            val done = ContentValues().apply {
                put(MediaStore.MediaColumns.IS_PENDING, 0)
            }
            context.contentResolver.update(uri, done, null, null)
            // MediaStore may dedupe the display name; resolve the real
            // path so playback/share/delete keep working on the file
            // that actually exists.
            var publishedPath = ""
            var publishedName = file.name
            context.contentResolver.query(
                uri,
                arrayOf(
                    MediaStore.MediaColumns.DATA,
                    MediaStore.MediaColumns.DISPLAY_NAME
                ),
                null, null, null
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    publishedPath = cursor.getString(0) ?: ""
                    publishedName = cursor.getString(1) ?: publishedName
                }
            }
            val published = if (publishedPath.isNotEmpty()) {
                File(publishedPath)
            } else {
                File(
                    File(Environment.getExternalStorageDirectory(), relativePath),
                    publishedName
                )
            }
            Log.i(
                "FETCH",
                "published to gallery: ${file.absolutePath} -> ${published.absolutePath}"
            )
            if (published.exists()) {
                if (published.absolutePath != file.absolutePath) file.delete()
                return published
            }
            // Insert succeeded but the path is not visible via the File
            // API; keep the staging copy so nothing is lost.
            return file
        } catch (e: Exception) {
            Log.w(
                "FETCH",
                "publishToGallery failed for ${file.absolutePath}; keeping original",
                e
            )
            try {
                uri?.let { context.contentResolver.delete(it, null, null) }
            } catch (_: Exception) {
            }
            scanIntoGallery(file.absolutePath)
            return file
        }
    }

    /** Removes a file's MediaStore entry so deleting/renaming inside
     * FETCH does not leave a ghost item in the Gallery. Best effort. */
    private fun removeFromGallery(path: String) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
        val collection = galleryCollection(File(path).extension) ?: return
        try {
            context.contentResolver.delete(
                collection,
                "${MediaStore.MediaColumns.DATA}=?",
                arrayOf(path)
            )
        } catch (e: Exception) {
            Log.w("FETCH", "removeFromGallery failed for $path", e)
        }
    }

    private fun downloadsDir(): File {
        val dir = File(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
            "FETCH"
        )
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    private fun statusesDir(): File {
        val dir = File(downloadsDir(), "Statuses")
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    // ------------------------------------------------------------------
    // All-files access (MANAGE_EXTERNAL_STORAGE).
    //
    // Android 11+ scoped storage: raw File writes to the public Download
    // folder AND raw File reads of another app's Android/media folder
    // (WhatsApp .Statuses) both need All Files Access — a Settings toggle,
    // not a runtime dialog. Without it, yt-dlp dies with Errno 13
    // Permission denied and the download fails instantly. So downloads
    // deliberately stay in the public Download/FETCH folder (no silent
    // fallback to a hidden app folder the user can never find); the app
    // asks for the permission and reports the missing permission honestly.
    // ------------------------------------------------------------------

    private fun hasAllFilesAccess(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Environment.isExternalStorageManager()
        } else {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.WRITE_EXTERNAL_STORAGE
            ) == PackageManager.PERMISSION_GRANTED
        }
    }

    @PluginMethod
    fun hasAllFilesAccess(call: PluginCall) {
        call.resolve(JSObject().apply { put("granted", hasAllFilesAccess()) })
    }

    @PluginMethod
    fun requestAllFilesAccess(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val intent = Intent(
                Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                Uri.parse("package:${context.packageName}")
            ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
            context.startActivity(intent)
            call.resolve(JSObject().apply { put("opened", true) })
        } else {
            call.resolve(JSObject().apply { put("opened", false) })
        }
    }

    @PluginMethod
    fun getDownloadsDir(call: PluginCall) {
        call.resolve(JSObject().apply {
            put("path", downloadsDir().absolutePath)
            put("public", true)
        })
    }

    /** Auto-detect the real WhatsApp .Statuses folder (no picker needed). */
    @PluginMethod
    fun listStatusesDirect(call: PluginCall) {
        val folder = call.getString("folder") ?: "standard"
        Thread {
            try {
                val candidates = if (folder == "business") {
                    listOf(
                        "Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses",
                        "WhatsApp Business/Media/.Statuses"
                    )
                } else {
                    listOf(
                        "Android/media/com.whatsapp/WhatsApp/Media/.Statuses",
                        "WhatsApp/Media/.Statuses"
                    )
                }
                val extRoot = Environment.getExternalStorageDirectory()
                var found: File? = null
                for (rel in candidates) {
                    val dir = File(extRoot, rel)
                    if (dir.exists() && dir.isDirectory && dir.canRead()) {
                        found = dir
                        break
                    }
                }
                if (found == null) {
                    call.resolve(JSObject().apply {
                        put("statuses", JSArray())
                        put("path", null as String?)
                    })
                    return@Thread
                }
                val arr = JSArray()
                for (f in found.listFiles()?.sortedByDescending { it.lastModified() } ?: emptyList()) {
                    if (!f.isFile) continue
                    val ext = f.extension.lowercase()
                    val mime = when (ext) {
                        "jpg", "jpeg" -> "image/jpeg"
                        "png" -> "image/png"
                        "gif" -> "image/gif"
                        "webp" -> "image/webp"
                        "mp4" -> "video/mp4"
                        "mkv" -> "video/x-matroska"
                        "webm" -> "video/webm"
                        "mov" -> "video/quicktime"
                        else -> continue
                    }
                    arr.put(JSObject().apply {
                        put("uri", f.absolutePath)
                        put("name", f.name)
                        put("size", f.length())
                        put("mime", mime)
                        put("lastModified", f.lastModified())
                        put("type", if (mime.startsWith("video/")) "video" else "image")
                    })
                }
                call.resolve(JSObject().apply {
                    put("statuses", arr)
                    put("path", found.absolutePath)
                })
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّر قراءة الملفات"), "list_failed")
            }
        }.start()
    }

    // ------------------------------------------------------------------
    // Engine status / update
    // ------------------------------------------------------------------

    @PluginMethod
    fun engineVersion(call: PluginCall) {
        Thread {
            try {
                val version = if (engineReady) YoutubeDL.getInstance().version(context) else ""
                call.resolve(JSObject().apply {
                    put("ready", engineReady)
                    put("version", version)
                    put("initError", initError)
                })
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّر قراءة إصدار المحرك"), "version_failed")
            }
        }.start()
    }

    /** Runs yt-dlp's self-update under the update lock. Returns the
     * library status name, or null when the library reports none. */
    private fun updateEngineLocked(nightly: Boolean): String? =
        synchronized(engineUpdateLock) {
            YoutubeDL.getInstance().updateYoutubeDL(
                context,
                if (nightly) YoutubeDL.UpdateChannel.NIGHTLY else YoutubeDL.UpdateChannel.STABLE
            )?.name
        }

    /** True when the installed yt-dlp is older than yt-dlp's own 90-day
     * freshness window. Versions are date-based (YYYY.MM.DD[.build]). */
    private fun engineIsStale(): Boolean {
        return try {
            val version = YoutubeDL.getInstance().version(context) ?: return true
            val parts = version.split(".")
            if (parts.size < 3) return true
            val year = parts[0].toIntOrNull() ?: return true
            val month = parts[1].toIntOrNull() ?: return true
            val day = parts[2].takeWhile { it.isDigit() }.toIntOrNull() ?: return true
            val release = Calendar.getInstance().apply {
                clear()
                set(year, month - 1, day)
            }
            val ageMs = System.currentTimeMillis() - release.timeInMillis
            ageMs > 90L * 24L * 60L * 60L * 1000L
        } catch (_: Exception) {
            false
        }
    }

    /** TikTok breaks first when yt-dlp ages: the bundled 2025.11.12
     * extractor fails current videos with "Unable to extract webpage
     * video data" (plus the impersonation warning) because TikTok's
     * page/challenge handling changed after that release. Before a
     * TikTok analysis/download, self-update a stale engine once; if the
     * update itself fails, fall through and let the old engine try. */
    private fun ensureFreshEngineForTikTok(url: String) {
        if (!url.lowercase().contains("tiktok.com")) return
        if (autoEngineUpdateAttempted || activeEngineTasks.get() > 0) return
        if (!engineIsStale()) return
        autoEngineUpdateAttempted = true
        try {
            val status = updateEngineLocked(false)
            Log.i("FETCH", "auto-updated stale yt-dlp before TikTok task: $status")
        } catch (e: Exception) {
            Log.w("FETCH", "auto yt-dlp update failed; continuing with bundled engine", e)
        }
    }

    @PluginMethod
    fun updateEngine(call: PluginCall) {
        val nightly = call.getBoolean("nightly", false) ?: false
        Thread {
            try {
                if (activeEngineTasks.get() > 0) {
                    call.reject("انتظر انتهاء التنزيلات الحالية قبل تحديث المحرك", "engine_busy")
                    return@Thread
                }
                val status = updateEngineLocked(nightly)
                call.resolve(JSObject().apply { put("status", status ?: "unknown") })
            } catch (e: Exception) {
                call.reject(errMessage(e, "فشل تحديث المحرك"), "update_failed")
            }
        }.start()
    }

    // ------------------------------------------------------------------
    // Analyse a URL: real yt-dlp --dump-json (+ flat-playlist probe)
    // ------------------------------------------------------------------

    @PluginMethod
    fun extractInfo(call: PluginCall) {
        val url = call.getString("url") ?: return call.reject("missing_url")
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            return call.reject("الرابط غير صالح — الصق رابطاً يبدأ بـ http", "invalid_url")
        }
        if (!requireReady(call)) return
        Thread {
            try {
                // TikTok photo posts (/photo/<id>) are NOT supported by
                // yt-dlp at all — the extractor rejects them with
                // "Unsupported URL". Detect them up front (resolving
                // vt/vm.tiktok.com short links first, which hide the
                // /photo/ path) so the user gets the true reason instead
                // of a misleading "check your connection".
                if (isTiktokPhotoUrl(url)) {
                    call.reject("منشور صور من تيك توك — غير مدعوم حالياً، المحرك يدعم روابط الفيديو فقط", "tiktok_photo_unsupported")
                    return@Thread
                }
                ensureFreshEngineForTikTok(url)
                activeEngineTasks.incrementAndGet()
                val info = try {
                    YoutubeDL.getInstance().getInfo(url)
                } finally {
                    activeEngineTasks.decrementAndGet()
                }
                val formats = info.formats
                if (formats.isNullOrEmpty()) {
                    // No formats: maybe a playlist (or an unextractable page).
                    val playlist = probePlaylist(url)
                    if (playlist != null) {
                        call.resolve(playlist)
                    } else {
                        call.reject("تعذّر استخراج أي صيغة قابلة للتنزيل من هذا الرابط", "extract_failed")
                    }
                    return@Thread
                }
                val formatsJson = JSArray()
                for (f in formats) {
                    formatsJson.put(JSObject().apply {
                        put("formatId", f.formatId ?: "")
                        put("ext", f.ext ?: "")
                        put("format", f.format ?: "")
                        put("formatNote", f.formatNote ?: "")
                        put("height", f.height)
                        put("width", f.width)
                        put("fps", f.fps)
                        put("filesize", if (f.fileSize > 0) f.fileSize else f.fileSizeApproximate)
                        // Bitrates (kbps) — the size fallback when yt-dlp
                        // reports no filesize at all (e.g. Facebook DASH
                        // formats): size ≈ bitrate × duration.
                        put("tbr", f.tbr)
                        put("abr", f.abr)
                        put("vcodec", f.vcodec ?: "")
                        put("acodec", f.acodec ?: "")
                    })
                }
                val thumbs = info.thumbnails?.mapNotNull { it.url } ?: emptyList()
                call.resolve(JSObject().apply {
                    put("isPlaylist", false)
                    put("id", info.id ?: "")
                    put("title", info.title ?: "")
                    put("uploader", info.uploader ?: "")
                    put("duration", info.duration)
                    put("thumbnail", thumbs.lastOrNull() ?: info.thumbnail ?: "")
                    put("extractor", info.extractor ?: "")
                    put("webpageUrl", info.webpageUrl ?: url)
                    put("formats", formatsJson)
                })
            } catch (e: YoutubeDLException) {
                call.reject(errMessage(e, "تعذّر تحليل الرابط — تحقق من الرابط والاتصال وحاول مجدداً"), "extract_failed")
            } catch (e: InterruptedException) {
                call.reject(errMessage(e, "تم الإلغاء"), "cancelled")
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّر تحليل الرابط — تحقق من الرابط والاتصال وحاول مجدداً"), "extract_failed")
            }
        }.start()
    }

    /** True when the URL is a TikTok photo post. Short links
     * (vt.tiktok.com / vm.tiktok.com) hide the /photo/ path, so they are
     * resolved first. NOTE: HttpURLConnection.getURL() returns the
     * ORIGINAL url after redirects, so the chain is walked manually via
     * Location headers — relying on conn.url silently never resolves
     * a short link (proven 2026-12-01: vt.tiktok.com/ZSsHssCqY/ ->
     * /photo/7713982816727387410, yet isTiktokPhotoUrl returned false).
     * Any resolve failure returns false, falling through to the normal
     * yt-dlp path. */
    private fun isTiktokPhotoUrl(url: String): Boolean {
        val lower = url.lowercase()
        if (lower.contains("tiktok.com") && lower.contains("/photo/")) return true
        if (!(lower.contains("vt.tiktok.com") || lower.contains("vm.tiktok.com"))) return false
        val finalUrl = resolveFinalUrl(url) ?: return false
        return finalUrl.lowercase().contains("/photo/")
    }

    /** Follows HTTP redirects manually (up to 5 hops) and returns the
     * final URL, or null on any failure. */
    private fun resolveFinalUrl(url: String): String? {
        var current = url
        repeat(5) {
            try {
                val conn = java.net.URL(current).openConnection() as java.net.HttpURLConnection
                conn.instanceFollowRedirects = false
                conn.connectTimeout = 10_000
                conn.readTimeout = 10_000
                conn.requestMethod = "GET"
                conn.setRequestProperty("User-Agent", MOBILE_UA)
                conn.connect()
                val code = conn.responseCode
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (code in 301..308 && !location.isNullOrEmpty()) {
                    current = java.net.URL(java.net.URL(current), location).toString()
                } else {
                    return current
                }
            } catch (_: Exception) {
                return null
            }
        }
        return current
    }

    // ------------------------------------------------------------------
    // TikTok photo posts: yt-dlp rejects them outright ("Unsupported
    // URL"), so they get their own extractor. The post page itself
    // carries everything: imagePost.images[].imageURL.urlList[] and
    // music.playUrl inside __UNIVERSAL_DATA_FOR_REHYDRATION__
    // (webapp.reflow.video.detail -> itemInfo -> itemStruct). A regex
    // fallback covers page-structure changes. The music playUrl is a
    // real MP3 file (verified 2026-12-01: 128 kbps, ID3v2.4).
    // ------------------------------------------------------------------

    private fun httpGetText(url: String, timeoutMs: Int = 15_000): String? {
        return try {
            val conn = java.net.URL(url).openConnection() as java.net.HttpURLConnection
            conn.instanceFollowRedirects = true
            conn.connectTimeout = timeoutMs
            conn.readTimeout = timeoutMs
            conn.requestMethod = "GET"
            conn.setRequestProperty("User-Agent", MOBILE_UA)
            conn.setRequestProperty("Referer", "https://www.tiktok.com/")
            conn.setRequestProperty("Accept-Language", "ar,en-US;q=0.9,en;q=0.8")
            conn.connect()
            if (conn.responseCode != java.net.HttpURLConnection.HTTP_OK) return null
            conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } catch (_: Exception) {
            null
        }
    }

    private fun unescapeJsonString(s: String): String =
        s.replace("\\u002F", "/").replace("\\/", "/").replace("\\u0026", "&")

    /** Parses a TikTok photo post page into image URLs + music URL, or null. */
    private fun parseTiktokPhotoPost(html: String): JSObject? {
        var images: List<String> = emptyList()
        var musicUrl: String? = null
        var musicTitle = ""
        var title = ""
        var author = ""
        var postId = ""
        // Primary: the rehydration JSON blob.
        try {
            val startMarker = "__UNIVERSAL_DATA_FOR_REHYDRATION__"
            val start = html.indexOf(startMarker)
            if (start >= 0) {
                val jsonStart = html.indexOf('>', start) + 1
                val jsonEnd = html.indexOf("</script>", jsonStart)
                if (jsonStart > 0 && jsonEnd > jsonStart) {
                    val root = JSONObject(html.substring(jsonStart, jsonEnd))
                    val item = root.optJSONObject("__DEFAULT_SCOPE__")
                        ?.optJSONObject("webapp.reflow.video.detail")
                        ?.optJSONObject("itemInfo")
                        ?.optJSONObject("itemStruct")
                    if (item != null) {
                        postId = item.optString("id", "")
                        title = item.optString("desc", "")
                        val authorObj = item.optJSONObject("author")
                        author = authorObj?.optString("nickname", "")
                            ?.takeIf { it.isNotEmpty() }
                            ?: authorObj?.optString("uniqueId", "") ?: ""
                        val imgs = item.optJSONObject("imagePost")?.optJSONArray("images")
                        if (imgs != null) {
                            val list = mutableListOf<String>()
                            for (i in 0 until imgs.length()) {
                                val u = imgs.optJSONObject(i)
                                    ?.optJSONObject("imageURL")
                                    ?.optJSONArray("urlList")
                                    ?.optString(0, "")
                                if (!u.isNullOrEmpty()) list.add(u)
                            }
                            images = list
                        }
                        val music = item.optJSONObject("music")
                        musicUrl = music?.optString("playUrl", "")?.takeIf { it.isNotEmpty() }
                        musicTitle = music?.optString("title", "") ?: ""
                    }
                }
            }
        } catch (_: Exception) {
            // Fall through to the regex fallback below.
        }
        // Fallback: raw regex scan (page structure changed, JSON path moved).
        if (images.isEmpty()) {
            images = Regex("\"imageURL\":\\{\"urlList\":\\[\"([^\"]+)\"")
                .findAll(html)
                .map { unescapeJsonString(it.groupValues[1]) }
                .distinct()
                .toList()
        }
        if (musicUrl == null) {
            musicUrl = Regex("\"playUrl\":\"([^\"]+)\"").find(html)
                ?.groupValues?.get(1)?.let { unescapeJsonString(it) }
                ?.takeIf { it.isNotEmpty() }
        }
        if (title.isEmpty()) {
            title = Regex("\"shareMeta\":\\{\"desc\":\"([^\"]*)\"").find(html)
                ?.groupValues?.get(1)?.let { unescapeJsonString(it) } ?: ""
        }
        if (images.isEmpty()) return null
        val imagesJson = org.json.JSONArray()
        images.forEach { imagesJson.put(it) }
        return JSObject().apply {
            put("isPhotoPost", true)
            put("id", postId)
            put("title", title)
            put("author", author)
            put("images", imagesJson)
            put("musicUrl", musicUrl ?: "")
            put("musicTitle", musicTitle)
        }
    }

    @PluginMethod
    fun extractPhotoPost(call: PluginCall) {
        val url = call.getString("url") ?: return call.reject("missing_url")
        Thread {
            try {
                val html = httpGetText(url)
                    ?: return@Thread call.reject("تعذّر تحميل صفحة منشور الصور — تحقق من الاتصال وحاول مجدداً", "photo_fetch_failed")
                val post = parseTiktokPhotoPost(html)
                    ?: return@Thread call.reject("لم أجد صوراً في هذا المنشور — قد يكون خاصاً أو محمياً", "photo_no_images")
                call.resolve(post)
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّر قراءة منشور الصور"), "photo_fetch_failed")
            }
        }.start()
    }

    /** Runs yt-dlp --flat-playlist --dump-single-json and parses entries. */
    private fun probePlaylist(url: String): JSObject? {
        return try {
            val req = YoutubeDLRequest(url)
            req.addOption("--flat-playlist")
            req.addOption("--dump-single-json")
            req.addOption("--no-download")
            req.addOption("--no-warnings")
            activeEngineTasks.incrementAndGet()
            val resp = try {
                YoutubeDL.getInstance().execute(req)
            } finally {
                activeEngineTasks.decrementAndGet()
            }
            if (resp.exitCode != 0) return null
            val json = JSONObject(resp.out)
            val entries = json.optJSONArray("entries") ?: return null
            if (entries.length() == 0) return null
            val items = JSArray()
            for (i in 0 until entries.length()) {
                val e = entries.optJSONObject(i) ?: continue
                val thumbs = e.optJSONArray("thumbnails")
                var thumb = ""
                if (thumbs != null && thumbs.length() > 0) {
                    thumb = thumbs.optJSONObject(thumbs.length() - 1)?.optString("url", "") ?: ""
                }
                items.put(JSObject().apply {
                    put("id", e.optString("id", ""))
                    put("title", e.optString("title", ""))
                    put("uploader", e.optString("uploader", e.optString("channel", "")))
                    put("duration", e.optInt("duration", 0))
                    put("thumbnail", thumb)
                    put("webpageUrl", e.optString("webpage_url", e.optString("url", "")))
                })
            }
            if (items.length() == 0) return null
            JSObject().apply {
                put("isPlaylist", true)
                put("playlistTitle", json.optString("title", ""))
                put("extractor", json.optString("extractor", ""))
                put("items", items)
            }
        } catch (e: Exception) {
            null
        }
    }

    /** Parses a yt-dlp progress line such as
     * "[download]  12.3% of  45.23MiB at  1.23MiB/s ETA 00:30".
     * Returns (totalBytes, speedBytesPerSec) — either may be null: the
     * total is absent for "of Unknown", the speed for the final
     * "100% of ... in 00:30" line and for "at Unknown speed". */
    private fun parseDownloadLine(line: String): Pair<Long?, Long?> {
        fun toBytes(value: String, unit: String): Long {
            val v = value.toDoubleOrNull() ?: return 0L
            val mult = when (unit) {
                "KiB" -> 1024L
                "MiB" -> 1024L * 1024L
                "GiB" -> 1024L * 1024L * 1024L
                else -> 1L
            }
            return (v * mult).toLong()
        }
        val totalMatch = Regex("""of\s+([\d.]+)\s*(KiB|MiB|GiB|B)\b""").find(line)
        val total = totalMatch?.let { toBytes(it.groupValues[1], it.groupValues[2]) }
        val speedMatch = Regex("""at\s+([\d.]+)\s*(KiB|MiB|GiB|B)/s""").find(line)
        val speed = speedMatch?.let { toBytes(it.groupValues[1], it.groupValues[2]) }
        return total to speed
    }

    // ------------------------------------------------------------------
    // Download a real file with live progress
    // ------------------------------------------------------------------

    @PluginMethod
    fun download(call: PluginCall) {
        val url = call.getString("url") ?: return call.reject("missing_url")
        val taskId = call.getString("taskId") ?: url.hashCode().toString()
        val videoId = call.getString("videoId") ?: ""
        val formatId = call.getString("formatId")
        val audioOnly = call.getBoolean("audioOnly", false) ?: false
        val embedThumbnail = call.getBoolean("embedThumbnail", false) ?: false
        if (!requireReady(call)) return
        if (!hasAllFilesAccess()) {
            call.reject("التنزيل يحتاج صلاحية الوصول لكل الملفات — امنحها من إعدادات التطبيق ثم أعد المحاولة", "storage_permission")
            return
        }
        Thread {
            try {
                val outDir = downloadsDir()
                if (!outDir.exists() && !outDir.mkdirs()) {
                    call.reject("تعذّر إنشاء مجلد التنزيلات", "download_failed")
                    return@Thread
                }
                ensureFreshEngineForTikTok(url)
                val req = YoutubeDLRequest(url)
                req.addOption("--no-playlist")
                req.addOption("--no-warnings")
                if (audioOnly) {
                    req.addOption("-f", formatId ?: "bestaudio")
                    req.addOption("-x")
                    req.addOption("--audio-format", "mp3")
                    if (embedThumbnail) req.addOption("--embed-thumbnail")
                } else if (formatId != null) {
                    req.addOption("-f", formatId)
                } else {
                    req.addOption("-f", "bestvideo[height<=720]+bestaudio/best[height<=720]")
                }
                req.addOption("--write-thumbnail")
                req.addOption("--convert-thumbnails", "jpg")
                req.addOption("-o", File(outDir, "%(id)s.%(ext)s").absolutePath)
                // Real byte counts from yt-dlp's own progress lines, so the
                // UI shows the TRUE size instead of an estimate (or nothing).
                // Merged downloads (video, then audio) print one "[download]"
                // sequence per file: when the total changes, the previous
                // file is done and its bytes join the completed base, so
                // downloaded/total stay cumulative across both parts.
                var baseBytes = 0L
                var currentTotalBytes = 0L
                activeEngineTasks.incrementAndGet()
                val resp = try {
                    YoutubeDL.getInstance().execute(req, taskId) { progress, eta, line ->
                    var downloadedBytes: Long? = null
                    var totalBytes: Long? = null
                    var speedBytesPerSec: Long? = null
                    if (line != null) {
                        val (parsedTotal, parsedSpeed) = parseDownloadLine(line)
                        if (parsedTotal != null) {
                            if (currentTotalBytes > 0L && parsedTotal != currentTotalBytes) {
                                baseBytes += currentTotalBytes
                            }
                            currentTotalBytes = parsedTotal
                        }
                        if (currentTotalBytes > 0L) {
                            downloadedBytes = baseBytes + (progress / 100.0 * currentTotalBytes).toLong()
                            totalBytes = baseBytes + currentTotalBytes
                        }
                        speedBytesPerSec = parsedSpeed
                    }
                        notifyListeners("downloadProgress", JSObject().apply {
                            put("taskId", taskId)
                            put("progress", progress)
                            put("eta", eta)
                            if (downloadedBytes != null) put("downloadedBytes", downloadedBytes)
                            if (totalBytes != null) put("totalBytes", totalBytes)
                            if (speedBytesPerSec != null) put("speedBytesPerSec", speedBytesPerSec)
                        })
                    }
                } finally {
                    activeEngineTasks.decrementAndGet()
                }
                if (resp.exitCode != 0) {
                    // Some yt-dlp errors land on stdout, not stderr — read both.
                    val err = resp.err?.trim()?.takeLast(400) ?: ""
                    val out = resp.out?.trim()?.takeLast(400) ?: ""
                    val detail = when {
                        err.isNotEmpty() -> err
                        out.isNotEmpty() -> out
                        else -> "فشل التنزيل (رمز الخروج ${resp.exitCode})"
                    }
                    Log.e("FETCH", "download failed url=$url format=$formatId exit=${resp.exitCode} err=$err out=$out")
                    call.reject(detail, "download_failed")
                    return@Thread
                }
                val files = outDir.listFiles() ?: emptyArray()
                val media = files.firstOrNull {
                    it.name.startsWith(videoId) &&
                        (it.extension.lowercase() in setOf("mp4", "mkv", "webm", "mov", "mp3", "m4a"))
                } ?: files.filter {
                    it.extension.lowercase() in setOf("mp4", "mkv", "webm", "mov", "mp3", "m4a")
                }.maxByOrNull { it.lastModified() }
                if (media == null) {
                    call.reject("اكتمل التنزيل لكن لم يتم العثور على الملف", "download_failed")
                    return@Thread
                }
                val base = media.nameWithoutExtension
                val thumb = files.firstOrNull {
                    it.nameWithoutExtension == base && it.extension.lowercase() == "jpg"
                }
                val published = publishToGallery(media)
                call.resolve(JSObject().apply {
                    put("taskId", taskId)
                    put("path", published.absolutePath)
                    put("name", published.name)
                    put("size", published.length())
                    put("thumbPath", thumb?.absolutePath ?: "")
                    put("dir", published.parentFile?.absolutePath ?: outDir.absolutePath)
                })
            } catch (e: YoutubeDLException) {
                Log.e("FETCH", "download failed url=$url", e)
                call.reject(errMessage(e, "فشل التنزيل — تحقق من الرابط والاتصال وحاول مجدداً"), "download_failed")
            } catch (e: YoutubeDL.CanceledException) {
                // destroyProcessById is only called from cancel() (user action),
                // so a cancelled process is a user cancel, not a failure.
                call.reject("تم الإلغاء", "cancelled")
            } catch (e: InterruptedException) {
                call.reject(errMessage(e, "تم الإلغاء"), "cancelled")
            } catch (e: Exception) {
                Log.e("FETCH", "download failed url=$url", e)
                call.reject(errMessage(e, "فشل التنزيل — تحقق من الرابط والاتصال وحاول مجدداً"), "download_failed")
            }
        }.start()
    }

    // ------------------------------------------------------------------
    // Direct file download (TikTok photo-post images + music): plain
    // CDN files, no yt-dlp involved. Same "downloadProgress" events as
    // the yt-dlp path, so the UI progress handling works unchanged.
    // ------------------------------------------------------------------

    @PluginMethod
    fun downloadFile(call: PluginCall) {
        val url = call.getString("url") ?: return call.reject("missing_url")
        val taskId = call.getString("taskId") ?: url.hashCode().toString()
        val fileName = call.getString("fileName") ?: return call.reject("missing_url")
        if (!hasAllFilesAccess()) {
            call.reject("التنزيل يحتاج صلاحية الوصول لكل الملفات — امنحها من إعدادات التطبيق ثم أعد المحاولة", "storage_permission")
            return
        }
        Thread {
            var conn: java.net.HttpURLConnection? = null
            try {
                val outDir = downloadsDir()
                if (!outDir.exists() && !outDir.mkdirs()) {
                    call.reject("تعذّر إنشاء مجلد التنزيلات", "download_failed")
                    return@Thread
                }
                conn = java.net.URL(url).openConnection() as java.net.HttpURLConnection
                conn.instanceFollowRedirects = true
                conn.connectTimeout = 20_000
                conn.readTimeout = 30_000
                conn.requestMethod = "GET"
                conn.setRequestProperty("User-Agent", MOBILE_UA)
                conn.setRequestProperty("Referer", "https://www.tiktok.com/")
                conn.setRequestProperty("Accept-Language", "ar,en-US;q=0.9,en;q=0.8")
                directDownloads[taskId] = conn
                conn.connect()
                if (conn.responseCode != java.net.HttpURLConnection.HTTP_OK) {
                    call.reject("تعذّر تنزيل الملف (HTTP ${conn.responseCode})", "download_failed")
                    return@Thread
                }
                val total = conn.contentLengthLong.takeIf { it > 0 } ?: 0L
                val outFile = File(outDir, fileName)
                var downloaded = 0L
                val startedAt = System.currentTimeMillis()
                var lastNotified = 0L
                conn.inputStream.use { input ->
                    FileOutputStream(outFile).use { output ->
                        val buffer = ByteArray(8192)
                        while (true) {
                            val read = input.read(buffer)
                            if (read < 0) break
                            output.write(buffer, 0, read)
                            downloaded += read
                            val now = System.currentTimeMillis()
                            if (now - lastNotified >= 200 || downloaded == total) {
                                lastNotified = now
                                val elapsedSec = ((now - startedAt) / 1000.0).coerceAtLeast(0.5)
                                val speed = (downloaded / elapsedSec).toLong()
                                val progress = if (total > 0) (downloaded * 100.0 / total).toFloat() else 0f
                                notifyListeners("downloadProgress", JSObject().apply {
                                    put("taskId", taskId)
                                    put("progress", progress)
                                    put("eta", 0)
                                    put("downloadedBytes", downloaded)
                                    if (total > 0) put("totalBytes", total)
                                    put("speedBytesPerSec", speed)
                                })
                            }
                        }
                    }
                }
                val published = publishToGallery(outFile)
                call.resolve(JSObject().apply {
                    put("taskId", taskId)
                    put("path", published.absolutePath)
                    put("name", published.name)
                    put("size", published.length())
                    put("thumbPath", "")
                    put("dir", published.parentFile?.absolutePath ?: outDir.absolutePath)
                })
            } catch (e: java.io.IOException) {
                // A disconnect() from cancel() surfaces as an IOException here.
                if (cancelledDirectTasks.remove(taskId)) {
                    call.reject("تم الإلغاء", "cancelled")
                } else {
                    call.reject(errMessage(e, "فشل التنزيل — تحقق من الاتصال وحاول مجدداً"), "download_failed")
                }
            } catch (e: Exception) {
                call.reject(errMessage(e, "فشل التنزيل — تحقق من الاتصال وحاول مجدداً"), "download_failed")
            } finally {
                directDownloads.remove(taskId)
                try { conn?.disconnect() } catch (_: Exception) {}
            }
        }.start()
    }

    @PluginMethod
    fun cancel(call: PluginCall) {
        val taskId = call.getString("taskId") ?: return call.reject("missing_task_id")
        val destroyed = YoutubeDL.getInstance().destroyProcessById(taskId)
        val direct = directDownloads.remove(taskId)
        if (direct != null) {
            cancelledDirectTasks.add(taskId)
            try { direct.disconnect() } catch (_: Exception) {}
        }
        call.resolve(JSObject().apply { put("cancelled", destroyed || direct != null) })
    }

    // ------------------------------------------------------------------
    // Real files on disk: library, rename, delete, convert, cleanup
    // ------------------------------------------------------------------

    @PluginMethod
    fun scanDownloads(call: PluginCall) {
        Thread {
            try {
                val legacyDir = downloadsDir()
                val mediaExts = setOf("mp4", "mkv", "webm", "mov", "mp3", "m4a", "jpg")
                val avExts = setOf("mp4", "mkv", "webm", "mov", "mp3", "m4a")
                // One-time migration: downloads made before the Gallery
                // fix sit in Download/FETCH (and saved statuses in its
                // Statuses subfolder) where the Gallery never indexed
                // them. Publish them into Movies/Pictures/Music FETCH
                // so they appear in the Gallery without re-downloading.
                // Cover thumbnails (a .jpg sharing a media file's name)
                // stay in Download/FETCH; they are not library items.
                if (hasAllFilesAccess()) {
                    val legacyFiles = (
                        (legacyDir.listFiles()?.toList() ?: emptyList()) +
                            (statusesDir().listFiles()?.toList() ?: emptyList())
                        ).filter { it.isFile }
                    val galleryFiles = galleryDirs().flatMap { dir ->
                        dir.listFiles()?.filter { it.isFile } ?: emptyList()
                    }
                    val avBases = (legacyFiles + galleryFiles)
                        .filter { it.extension.lowercase() in avExts }
                        .map { it.nameWithoutExtension }
                        .toSet()
                    legacyFiles.forEach { f ->
                        val ext = f.extension.lowercase()
                        val isThumb = ext == "jpg" && f.nameWithoutExtension in avBases
                        if (!isThumb && ext in mediaExts) publishToGallery(f)
                    }
                }
                val allFiles = (listOf(legacyDir) + galleryDirs()).flatMap { dir ->
                    dir.listFiles()?.filter { it.isFile } ?: emptyList()
                }
                val avBases = allFiles
                    .filter { it.extension.lowercase() in avExts }
                    .map { it.nameWithoutExtension }
                    .toSet()
                // Dedupe by name, preferring the published Gallery copy
                // over a leftover staging copy in Download/FETCH.
                val byName = LinkedHashMap<String, File>()
                for (f in allFiles.sortedBy { if (it.parentFile == legacyDir) 1 else 0 }) {
                    val ext = f.extension.lowercase()
                    if (ext !in mediaExts) continue
                    // A .jpg with the same name as a media file is a cover
                    // thumbnail, not a library item; a standalone .jpg
                    // (e.g. a saved WhatsApp image) IS a library item.
                    if (ext == "jpg" && f.nameWithoutExtension in avBases) continue
                    if (!byName.containsKey(f.name)) byName[f.name] = f
                }
                val arr = JSArray()
                for (f in byName.values.sortedByDescending { it.lastModified() }) {
                    val ext = f.extension.lowercase()
                    val thumbInLegacy = File(legacyDir, "${f.nameWithoutExtension}.jpg")
                    val thumb = if (thumbInLegacy.exists()) {
                        thumbInLegacy
                    } else {
                        File(f.parentFile, "${f.nameWithoutExtension}.jpg")
                    }
                    arr.put(JSObject().apply {
                        put("name", f.name)
                        put("path", f.absolutePath)
                        put("size", f.length())
                        put("modified", f.lastModified())
                        put("ext", ext)
                        put("thumbPath", if (thumb.exists() && ext != "jpg") thumb.absolutePath else "")
                    })
                }
                call.resolve(JSObject().apply { put("files", arr) })
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّر قراءة مجلد التنزيلات"), "scan_failed")
            }
        }.start()
    }

    @PluginMethod
    fun deleteFile(call: PluginCall) {
        val path = call.getString("path") ?: return call.reject("missing_path")
        Thread {
            try {
                val f = File(path)
                val base = f.nameWithoutExtension
                val dir = f.parentFile
                // Remove the Gallery entry first so no ghost item is
                // left behind, then the file itself if it remains.
                removeFromGallery(path)
                var ok = true
                if (f.exists()) ok = f.delete()
                // Cover thumbnail lives in Download/FETCH even when the
                // media file itself was published to Movies/FETCH etc.
                listOfNotNull(dir, downloadsDir()).distinct().forEach { d ->
                    d.listFiles()?.filter {
                        it.nameWithoutExtension == base && it.extension.lowercase() == "jpg"
                    }?.forEach { it.delete() }
                }
                call.resolve(JSObject().apply { put("deleted", ok) })
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّر حذف الملف"), "delete_failed")
            }
        }.start()
    }

    @PluginMethod
    fun renameFile(call: PluginCall) {
        val path = call.getString("path") ?: return call.reject("missing_path")
        val newName = call.getString("newName")?.trim() ?: return call.reject("missing_name")
        Thread {
            try {
                val f = File(path)
                if (!f.exists()) {
                    call.reject("الملف غير موجود", "rename_failed")
                    return@Thread
                }
                val safeName = newName.replace(Regex("[\\\\/:*?\"<>|]"), "_")
                val target = File(f.parentFile, safeName)
                if (target.exists()) {
                    call.reject("يوجد ملف بنفس الاسم", "rename_failed")
                    return@Thread
                }
                if (!f.renameTo(target)) {
                    call.reject("تعذّرت إعادة التسمية", "rename_failed")
                    return@Thread
                }
                // Keep the Gallery in sync with the new name.
                removeFromGallery(path)
                scanIntoGallery(target.absolutePath)
                val oldBase = f.nameWithoutExtension
                val newBase = target.nameWithoutExtension
                var newThumb = ""
                listOfNotNull(f.parentFile, downloadsDir()).distinct().forEach { d ->
                    d.listFiles()?.filter {
                        it.nameWithoutExtension == oldBase && it.extension.lowercase() == "jpg"
                    }?.forEach {
                        val t = File(it.parentFile, "$newBase.jpg")
                        if (it.renameTo(t)) newThumb = t.absolutePath
                    }
                }
                call.resolve(JSObject().apply {
                    put("path", target.absolutePath)
                    put("name", target.name)
                    put("thumbPath", newThumb)
                })
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّرت إعادة التسمية"), "rename_failed")
            }
        }.start()
    }

    @PluginMethod
    fun convertToMp3(call: PluginCall) {
        val path = call.getString("path") ?: return call.reject("missing_path")
        Thread {
            try {
                val ffmpegBin = File(context.applicationInfo.nativeLibraryDir, "libffmpeg.so")
                if (!ffmpegBin.exists() || !ffmpegBin.canExecute()) {
                    call.reject("محرك FFmpeg غير متاح على هذا الجهاز", "convert_failed")
                    return@Thread
                }
                val input = File(path)
                if (!input.exists()) {
                    call.reject("الملف غير موجود", "convert_failed")
                    return@Thread
                }
                val out = File(input.parentFile, "${input.nameWithoutExtension}.mp3")
                if (out.exists()) {
                    call.reject("يوجد ملف MP3 بنفس الاسم", "convert_failed")
                    return@Thread
                }
                val proc = ProcessBuilder(
                    ffmpegBin.absolutePath, "-y", "-i", input.absolutePath,
                    "-vn", "-c:a", "libmp3lame", "-q:a", "2", out.absolutePath
                ).redirectErrorStream(true).start()
                val exit = proc.waitFor()
                if (exit != 0 || !out.exists() || out.length() == 0L) {
                    out.delete()
                    call.reject("فشل تحويل الملف إلى MP3", "convert_failed")
                    return@Thread
                }
                val published = publishToGallery(out)
                call.resolve(JSObject().apply {
                    put("path", published.absolutePath)
                    put("name", published.name)
                    put("size", published.length())
                })
            } catch (e: Exception) {
                call.reject(errMessage(e, "فشل تحويل الملف إلى MP3"), "convert_failed")
            }
        }.start()
    }

    @PluginMethod
    fun clearTempFiles(call: PluginCall) {
        Thread {
            try {
                val outDir = downloadsDir()
                var count = 0
                outDir.listFiles()?.forEach { f ->
                    val ext = f.extension.lowercase()
                    if (f.isFile && (ext == "part" || ext == "tmp" || ext == "ytdl" || ext == "temp" ||
                            f.name.contains(".part-"))) {
                        if (f.delete()) count++
                    }
                }
                // Cached WhatsApp status thumbnails are regenerable.
                File(context.cacheDir, "status_thumbs").listFiles()?.forEach { f ->
                    if (f.delete()) count++
                }
                call.resolve(JSObject().apply { put("deleted", count) })
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّر مسح الملفات المؤقتة"), "clear_failed")
            }
        }.start()
    }

    @PluginMethod
    fun cacheStatusFile(call: PluginCall) {
        val uriStr = call.getString("uri") ?: return call.reject("missing_uri")
        Thread {
            try {
                val uri = Uri.parse(uriStr)
                val cacheDir = File(context.cacheDir, "status_thumbs").apply { mkdirs() }
                val doc = DocumentFile.fromSingleUri(context, uri)
                val baseName = (doc?.name ?: "status_${System.currentTimeMillis()}")
                    .replace(Regex("[\\\\/:*?\"<>|]"), "_")
                val target = File(cacheDir, baseName)
                if (!target.exists()) {
                    context.contentResolver.openInputStream(uri)?.use { input ->
                        FileOutputStream(target).use { output -> input.copyTo(output) }
                    } ?: run {
                        call.reject("تعذّر قراءة ملف الحالة", "cache_failed")
                        return@Thread
                    }
                }
                call.resolve(JSObject().apply { put("path", target.absolutePath) })
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّر قراءة ملف الحالة"), "cache_failed")
            }
        }.start()
    }

    // ------------------------------------------------------------------
    // WhatsApp statuses via Storage Access Framework (real files)
    // ------------------------------------------------------------------

    private fun prefs() = context.getSharedPreferences("fetch_downloader", Activity.MODE_PRIVATE)

    private fun statusesUriKey(folder: String) = "statuses_uri_$folder"

    @PluginMethod
    fun getStatusesFolder(call: PluginCall) {
        val folder = call.getString("folder") ?: "standard"
        val uri = prefs().getString(statusesUriKey(folder), null)
        call.resolve(JSObject().apply { put("uri", uri) })
    }

    @PluginMethod
    fun pickStatusesFolder(call: PluginCall) {
        val folder = call.getString("folder") ?: "standard"
        call.getData().put("folder", folder)
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
            addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION or
                    Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
            )
        }
        startActivityForResult(call, intent, "onStatusesFolderPicked")
    }

    @ActivityCallback
    fun onStatusesFolderPicked(call: PluginCall, result: androidx.activity.result.ActivityResult) {
        val folder = call.getString("folder") ?: "standard"
        if (result.resultCode != Activity.RESULT_OK || result.data?.data == null) {
            call.reject("لم يتم اختيار مجلد", "cancelled")
            return
        }
        val treeUri = result.data!!.data!!
        try {
            context.contentResolver.takePersistableUriPermission(
                treeUri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION
            )
        } catch (_: Exception) {
        }
        prefs().edit().putString(statusesUriKey(folder), treeUri.toString()).apply()
        call.resolve(JSObject().apply {
            put("uri", treeUri.toString())
            put("folder", folder)
        })
    }

    @PluginMethod
    fun listStatuses(call: PluginCall) {
        val folder = call.getString("folder") ?: "standard"
        Thread {
            try {
                val uriStr = prefs().getString(statusesUriKey(folder), null)
                    ?: return@Thread call.reject("لم يتم اختيار مجلد الحالات بعد", "no_folder")
                val treeUri = Uri.parse(uriStr)
                val root = DocumentFile.fromTreeUri(context, treeUri)
                    ?: return@Thread call.reject("تعذّر الوصول إلى المجلد المختار", "no_folder")
                val arr = JSArray()
                for (doc in root.listFiles()) {
                    if (!doc.isFile) continue
                    val mime = doc.type ?: ""
                    if (!mime.startsWith("image/") && !mime.startsWith("video/")) continue
                    arr.put(JSObject().apply {
                        put("uri", doc.uri.toString())
                        put("name", doc.name ?: "")
                        put("size", doc.length())
                        put("mime", mime)
                        put("lastModified", doc.lastModified())
                        put("type", if (mime.startsWith("video/")) "video" else "image")
                    })
                }
                call.resolve(JSObject().apply { put("statuses", arr) })
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّر قراءة الملفات"), "list_failed")
            }
        }.start()
    }

    @PluginMethod
    fun saveStatus(call: PluginCall) {
        val uriStr = call.getString("uri") ?: return call.reject("missing_uri")
        val name = call.getString("name") ?: "status_${System.currentTimeMillis()}"
        Thread {
            try {
                val uri = Uri.parse(uriStr)
                val outDir = statusesDir()
                var target = File(outDir, name)
                var n = 1
                while (target.exists()) {
                    val dot = name.lastIndexOf('.')
                    val stem = if (dot > 0) name.substring(0, dot) else name
                    val ext = if (dot > 0) name.substring(dot) else ""
                    target = File(outDir, "${stem}_$n$ext")
                    n++
                }
                // Direct file path (auto-detected .Statuses entry): copy with
                // the File API. SAF content:// URIs go through the resolver.
                if (uriStr.startsWith("/")) {
                    File(uriStr).inputStream().use { input ->
                        FileOutputStream(target).use { output -> input.copyTo(output) }
                    }
                } else {
                    context.contentResolver.openInputStream(uri)?.use { input ->
                        FileOutputStream(target).use { output -> input.copyTo(output) }
                    } ?: run {
                        call.reject("تعذّر قراءة ملف الحالة", "save_failed")
                        return@Thread
                    }
                }
                val published = publishToGallery(target)
                call.resolve(JSObject().apply {
                    put("path", published.absolutePath)
                    put("name", published.name)
                    put("size", published.length())
                })
            } catch (e: Exception) {
                call.reject(errMessage(e, "تعذّر حفظ الحالة"), "save_failed")
            }
        }.start()
    }
}
