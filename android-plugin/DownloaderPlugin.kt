package com.fetch.app.plugins

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.DocumentsContract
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
import java.util.concurrent.ConcurrentHashMap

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

    private var engineReady = false
    private var initError: String? = null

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
            call.reject("engine_not_ready", initError ?: "جارٍ تهيئة محرك التنزيل، حاول بعد لحظات")
            return false
        }
        return true
    }

    /** Never reject with a bare Exception: when its message is null/empty
     * Capacitor surfaces the error CODE ("download_failed") as the message
     * and the user sees a code instead of a reason. */
    private fun errMessage(e: Exception, fallback: String): String =
        e.message?.takeIf { it.isNotBlank() } ?: fallback

    /** Files written with the raw File API are invisible to Gallery apps
     * until MediaScanner indexes them — without this the app says "saved"
     * but the user finds nothing in the Gallery. Call after every
     * successful write to a public folder. */
    private fun scanIntoGallery(path: String) {
        try {
            MediaScannerConnection.scanFile(context, arrayOf(path), null, null)
        } catch (e: Exception) {
            Log.w("Downloader", "MediaScanner failed for $path", e)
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
                call.reject("list_failed", errMessage(e, "تعذّر قراءة الملفات"))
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
                call.reject("version_failed", errMessage(e, "تعذّر قراءة إصدار المحرك"))
            }
        }.start()
    }

    @PluginMethod
    fun updateEngine(call: PluginCall) {
        val nightly = call.getBoolean("nightly", false) ?: false
        Thread {
            try {
                val status = YoutubeDL.getInstance().updateYoutubeDL(
                    context,
                    if (nightly) YoutubeDL.UpdateChannel.NIGHTLY else YoutubeDL.UpdateChannel.STABLE
                )
                call.resolve(JSObject().apply { put("status", status?.name ?: "unknown") })
            } catch (e: Exception) {
                call.reject("update_failed", errMessage(e, "فشل تحديث المحرك"))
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
            return call.reject("invalid_url", "الرابط غير صالح — الصق رابطاً يبدأ بـ http")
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
                    call.reject(
                        "tiktok_photo_unsupported",
                        "منشور صور من تيك توك — غير مدعوم حالياً، المحرك يدعم روابط الفيديو فقط"
                    )
                    return@Thread
                }
                val info = YoutubeDL.getInstance().getInfo(url)
                val formats = info.formats
                if (formats.isNullOrEmpty()) {
                    // No formats: maybe a playlist (or an unextractable page).
                    val playlist = probePlaylist(url)
                    if (playlist != null) {
                        call.resolve(playlist)
                    } else {
                        call.reject("extract_failed", "تعذّر استخراج أي صيغة قابلة للتنزيل من هذا الرابط")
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
                call.reject("extract_failed", errMessage(e, "تعذّر تحليل الرابط — تحقق من الرابط والاتصال وحاول مجدداً"))
            } catch (e: InterruptedException) {
                call.reject("cancelled", errMessage(e, "تم الإلغاء"))
            } catch (e: Exception) {
                call.reject("extract_failed", errMessage(e, "تعذّر تحليل الرابط — تحقق من الرابط والاتصال وحاول مجدداً"))
            }
        }.start()
    }

    /** True when the URL is a TikTok photo post. Short links
     * (vt.tiktok.com / vm.tiktok.com) hide the /photo/ path, so they are
     * resolved first with a plain HTTP request (GET, body never read —
     * only the final URL after redirects matters). Any resolve failure
     * returns false, falling through to the normal yt-dlp path. */
    private fun isTiktokPhotoUrl(url: String): Boolean {
        val lower = url.lowercase()
        if (lower.contains("tiktok.com") && lower.contains("/photo/")) return true
        if (!(lower.contains("vt.tiktok.com") || lower.contains("vm.tiktok.com"))) return false
        return try {
            val conn = java.net.URL(url).openConnection() as java.net.HttpURLConnection
            conn.instanceFollowRedirects = true
            conn.connectTimeout = 10_000
            conn.readTimeout = 10_000
            conn.requestMethod = "GET"
            conn.setRequestProperty(
                "User-Agent",
                "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 " +
                    "(KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"
            )
            conn.connect()
            val finalUrl = conn.url.toString().lowercase()
            conn.disconnect()
            finalUrl.contains("/photo/")
        } catch (_: Exception) {
            false
        }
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
            conn.setRequestProperty(
                "User-Agent",
                "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 " +
                    "(KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"
            )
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
                    ?: return@Thread call.reject(
                        "photo_fetch_failed",
                        "تعذّر تحميل صفحة منشور الصور — تحقق من الاتصال وحاول مجدداً"
                    )
                val post = parseTiktokPhotoPost(html)
                    ?: return@Thread call.reject(
                        "photo_no_images",
                        "لم أجد صوراً في هذا المنشور — قد يكون خاصاً أو محمياً"
                    )
                call.resolve(post)
            } catch (e: Exception) {
                call.reject("photo_fetch_failed", errMessage(e, "تعذّر قراءة منشور الصور"))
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
            val resp = YoutubeDL.getInstance().execute(req)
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
            call.reject(
                "storage_permission",
                "التنزيل يحتاج صلاحية الوصول لكل الملفات — امنحها من إعدادات التطبيق ثم أعد المحاولة"
            )
            return
        }
        Thread {
            try {
                val outDir = downloadsDir()
                if (!outDir.exists() && !outDir.mkdirs()) {
                    call.reject("download_failed", "تعذّر إنشاء مجلد التنزيلات")
                    return@Thread
                }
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
                val resp = YoutubeDL.getInstance().execute(req, taskId) { progress, eta, line ->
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
                    call.reject("download_failed", detail)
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
                    call.reject("download_failed", "اكتمل التنزيل لكن لم يتم العثور على الملف")
                    return@Thread
                }
                val base = media.nameWithoutExtension
                val thumb = files.firstOrNull {
                    it.nameWithoutExtension == base && it.extension.lowercase() == "jpg"
                }
                scanIntoGallery(media.absolutePath)
                call.resolve(JSObject().apply {
                    put("taskId", taskId)
                    put("path", media.absolutePath)
                    put("name", media.name)
                    put("size", media.length())
                    put("thumbPath", thumb?.absolutePath ?: "")
                    put("dir", outDir.absolutePath)
                })
            } catch (e: YoutubeDLException) {
                Log.e("FETCH", "download failed url=$url", e)
                call.reject("download_failed", errMessage(e, "فشل التنزيل — تحقق من الرابط والاتصال وحاول مجدداً"))
            } catch (e: YoutubeDL.CanceledException) {
                // destroyProcessById is only called from cancel() (user action),
                // so a cancelled process is a user cancel, not a failure.
                call.reject("cancelled", "تم الإلغاء")
            } catch (e: InterruptedException) {
                call.reject("cancelled", errMessage(e, "تم الإلغاء"))
            } catch (e: Exception) {
                Log.e("FETCH", "download failed url=$url", e)
                call.reject("download_failed", errMessage(e, "فشل التنزيل — تحقق من الرابط والاتصال وحاول مجدداً"))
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
            call.reject(
                "storage_permission",
                "التنزيل يحتاج صلاحية الوصول لكل الملفات — امنحها من إعدادات التطبيق ثم أعد المحاولة"
            )
            return
        }
        Thread {
            var conn: java.net.HttpURLConnection? = null
            try {
                val outDir = downloadsDir()
                if (!outDir.exists() && !outDir.mkdirs()) {
                    call.reject("download_failed", "تعذّر إنشاء مجلد التنزيلات")
                    return@Thread
                }
                conn = java.net.URL(url).openConnection() as java.net.HttpURLConnection
                conn.instanceFollowRedirects = true
                conn.connectTimeout = 20_000
                conn.readTimeout = 30_000
                conn.requestMethod = "GET"
                conn.setRequestProperty(
                    "User-Agent",
                    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 " +
                        "(KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"
                )
                directDownloads[taskId] = conn
                conn.connect()
                if (conn.responseCode != java.net.HttpURLConnection.HTTP_OK) {
                    call.reject("download_failed", "تعذّر تنزيل الملف (HTTP ${conn.responseCode})")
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
                scanIntoGallery(outFile.absolutePath)
                call.resolve(JSObject().apply {
                    put("taskId", taskId)
                    put("path", outFile.absolutePath)
                    put("name", outFile.name)
                    put("size", outFile.length())
                    put("thumbPath", "")
                    put("dir", outDir.absolutePath)
                })
            } catch (e: java.io.IOException) {
                // A disconnect() from cancel() surfaces as an IOException here.
                if (cancelledDirectTasks.remove(taskId)) {
                    call.reject("cancelled", "تم الإلغاء")
                } else {
                    call.reject("download_failed", errMessage(e, "فشل التنزيل — تحقق من الاتصال وحاول مجدداً"))
                }
            } catch (e: Exception) {
                call.reject("download_failed", errMessage(e, "فشل التنزيل — تحقق من الاتصال وحاول مجدداً"))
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
                val outDir = downloadsDir()
                val files = outDir.listFiles() ?: emptyArray()
                val mediaExts = setOf("mp4", "mkv", "webm", "mov", "mp3", "m4a", "jpg")
                val arr = JSArray()
                for (f in files.sortedByDescending { it.lastModified() }) {
                    if (!f.isFile) continue
                    val ext = f.extension.lowercase()
                    if (ext !in mediaExts) continue
                    // A .jpg next to a media file with the same name is a cover
                    // thumbnail, not a library item; a standalone .jpg (e.g. a
                    // saved WhatsApp image) IS a library item.
                    if (ext == "jpg") {
                        val isThumb = files.any {
                            it != f && it.nameWithoutExtension == f.nameWithoutExtension &&
                                it.extension.lowercase() in setOf("mp4", "mkv", "webm", "mov", "mp3", "m4a")
                        }
                        if (isThumb) continue
                    }
                    val thumb = File(outDir, "${f.nameWithoutExtension}.jpg")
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
                call.reject("scan_failed", errMessage(e, "تعذّر قراءة مجلد التنزيلات"))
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
                var ok = true
                if (f.exists()) ok = f.delete()
                dir?.listFiles()?.filter {
                    it.nameWithoutExtension == base && it.extension.lowercase() == "jpg"
                }?.forEach { it.delete() }
                call.resolve(JSObject().apply { put("deleted", ok) })
            } catch (e: Exception) {
                call.reject("delete_failed", errMessage(e, "تعذّر حذف الملف"))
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
                    call.reject("rename_failed", "الملف غير موجود")
                    return@Thread
                }
                val safeName = newName.replace(Regex("[\\\\/:*?\"<>|]"), "_")
                val target = File(f.parentFile, safeName)
                if (target.exists()) {
                    call.reject("rename_failed", "يوجد ملف بنفس الاسم")
                    return@Thread
                }
                if (!f.renameTo(target)) {
                    call.reject("rename_failed", "تعذّرت إعادة التسمية")
                    return@Thread
                }
                val oldBase = f.nameWithoutExtension
                val newBase = target.nameWithoutExtension
                var newThumb = ""
                f.parentFile?.listFiles()?.filter {
                    it.nameWithoutExtension == oldBase && it.extension.lowercase() == "jpg"
                }?.forEach {
                    val t = File(it.parentFile, "$newBase.jpg")
                    if (it.renameTo(t)) newThumb = t.absolutePath
                }
                call.resolve(JSObject().apply {
                    put("path", target.absolutePath)
                    put("name", target.name)
                    put("thumbPath", newThumb)
                })
            } catch (e: Exception) {
                call.reject("rename_failed", errMessage(e, "تعذّرت إعادة التسمية"))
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
                    call.reject("convert_failed", "محرك FFmpeg غير متاح على هذا الجهاز")
                    return@Thread
                }
                val input = File(path)
                if (!input.exists()) {
                    call.reject("convert_failed", "الملف غير موجود")
                    return@Thread
                }
                val out = File(input.parentFile, "${input.nameWithoutExtension}.mp3")
                if (out.exists()) {
                    call.reject("convert_failed", "يوجد ملف MP3 بنفس الاسم")
                    return@Thread
                }
                val proc = ProcessBuilder(
                    ffmpegBin.absolutePath, "-y", "-i", input.absolutePath,
                    "-vn", "-c:a", "libmp3lame", "-q:a", "2", out.absolutePath
                ).redirectErrorStream(true).start()
                val exit = proc.waitFor()
                if (exit != 0 || !out.exists() || out.length() == 0L) {
                    out.delete()
                    call.reject("convert_failed", "فشل تحويل الملف إلى MP3")
                    return@Thread
                }
                scanIntoGallery(out.absolutePath)
                call.resolve(JSObject().apply {
                    put("path", out.absolutePath)
                    put("name", out.name)
                    put("size", out.length())
                })
            } catch (e: Exception) {
                call.reject("convert_failed", errMessage(e, "فشل تحويل الملف إلى MP3"))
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
                call.reject("clear_failed", errMessage(e, "تعذّر مسح الملفات المؤقتة"))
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
                        call.reject("cache_failed", "تعذّر قراءة ملف الحالة")
                        return@Thread
                    }
                }
                call.resolve(JSObject().apply { put("path", target.absolutePath) })
            } catch (e: Exception) {
                call.reject("cache_failed", errMessage(e, "تعذّر قراءة ملف الحالة"))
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
            call.reject("cancelled", "لم يتم اختيار مجلد")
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
                    ?: return@Thread call.reject("no_folder", "لم يتم اختيار مجلد الحالات بعد")
                val treeUri = Uri.parse(uriStr)
                val root = DocumentFile.fromTreeUri(context, treeUri)
                    ?: return@Thread call.reject("no_folder", "تعذّر الوصول إلى المجلد المختار")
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
                call.reject("list_failed", errMessage(e, "تعذّر قراءة الملفات"))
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
                        call.reject("save_failed", "تعذّر قراءة ملف الحالة")
                        return@Thread
                    }
                }
                scanIntoGallery(target.absolutePath)
                call.resolve(JSObject().apply {
                    put("path", target.absolutePath)
                    put("name", target.name)
                    put("size", target.length())
                })
            } catch (e: Exception) {
                call.reject("save_failed", errMessage(e, "تعذّر حفظ الحالة"))
            }
        }.start()
    }
}
