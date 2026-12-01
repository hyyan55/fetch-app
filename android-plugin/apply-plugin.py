#!/usr/bin/env python3
"""Apply FETCH's native Downloader plugin to a freshly generated Capacitor android/ tree.

`npx cap add android` regenerates android/ from scratch on every CI build, so
hand edits inside android/ would be wiped. This script re-applies them after
`cap add android` (and after `cap sync`) and before `./gradlew assembleDebug`.

IMPORTANT — AGP 9.0+ has Kotlin built in: do NOT apply the Kotlin Gradle
plugin (`org.jetbrains.kotlin.android`) and do NOT add the kotlin-gradle-plugin
classpath. Applying it under AGP 9.4.1 fails the build ("The
'org.jetbrains.kotlin.android' plugin is no longer required for Kotlin support
since AGP 9.0") and the failure surfaces as the misleading secondary error
"project ':app' does not specify `compileSdk`". Kotlin sources compile with
AGP's built-in Kotlin; only the kotlin-stdlib dependency is needed.

Run from the repo root:  python3 android-plugin/apply-plugin.py

Idempotent: every patch is skipped when its marker is already present, so
running it twice is safe.
"""

import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLUGIN_DIR = ROOT / "android-plugin"
ANDROID_DIR = ROOT / "android"

KOTLIN_VERSION = "2.2.10"
YTDLP_VERSION = "0.18.1"


def fail(msg: str) -> None:
    print(f"apply-plugin: ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def insert_once(path: Path, anchor: str, insertion: str, marker: str) -> bool:
    text = path.read_text(encoding="utf-8")
    if marker in text:
        print(f"  skip (already applied): {marker!r} in {path.name}")
        return False
    if anchor not in text:
        fail(f"anchor not found in {path}:\n{anchor!r}")
    text = text.replace(anchor, anchor + insertion, 1)
    path.write_text(text, encoding="utf-8")
    print(f"  patched: {path.name} (+{marker!r})")
    return True


def main() -> None:
    if not ANDROID_DIR.is_dir():
        fail("android/ not found — run `npx cap add android` first")

    print("apply-plugin: copying plugin sources")
    plugin_java_dir = ANDROID_DIR / "app/src/main/java/com/fetch/app/plugins"
    plugin_java_dir.mkdir(parents=True, exist_ok=True)
    for name in ("DownloaderPlugin.kt",):
        src = PLUGIN_DIR / name
        if not src.is_file():
            fail(f"missing plugin source: {src}")
        shutil.copyfile(src, plugin_java_dir / name)
        print(f"  copied: {name} -> {plugin_java_dir.relative_to(ROOT)}")

    main_java_dir = ANDROID_DIR / "app/src/main/java/com/fetch/app"
    main_kt = PLUGIN_DIR / "MainActivity.kt"
    if not main_kt.is_file():
        fail(f"missing plugin source: {main_kt}")
    shutil.copyfile(main_kt, main_java_dir / "MainActivity.kt")
    print("  copied: MainActivity.kt")
    old_main = main_java_dir / "MainActivity.java"
    if old_main.is_file():
        old_main.unlink()
        print("  removed: MainActivity.java (replaced by Kotlin version)")

    print("apply-plugin: patching app/build.gradle")
    app_gradle = ANDROID_DIR / "app/build.gradle"
    # AGP 9 forbids android:extractNativeLibs in the manifest when ABI splits
    # are used (packageDebug fails: "Avoid setting extractNativeLibs=true
    # explicitly in AndroidManifest.xml"). The sanctioned replacement is
    # packagingOptions.jniLibs.useLegacyPackaging in app/build.gradle, which
    # extracts the .so files to the lib dir at install — yt-dlp needs the
    # ffmpeg binary as a real file (ProcessBuilder), not mmap'd from the APK.
    insert_once(
        app_gradle,
        "    compileSdk = rootProject.ext.compileSdkVersion",
        "\n    packagingOptions {\n"
        "        jniLibs {\n"
        "            useLegacyPackaging = true\n"
        "        }\n"
        "    }",
        "useLegacyPackaging",
    )
    insert_once(
        app_gradle,
        "    implementation project(':capacitor-android')",
        "\n    implementation \"org.jetbrains.kotlin:kotlin-stdlib:"
        + KOTLIN_VERSION
        + "\""
        + "\n    def ytdlpVersion = \""
        + YTDLP_VERSION
        + "\""
        + "\n    implementation \"io.github.junkfood02.youtubedl-android:library:$ytdlpVersion\""
        + "\n    implementation \"io.github.junkfood02.youtubedl-android:ffmpeg:$ytdlpVersion\""
        + "\n    implementation 'androidx.documentfile:documentfile:1.0.1'",
        "youtubedl-android",
    )
    insert_once(
        app_gradle,
        "            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'\n        }\n    }",
        "\n    splits {\n"
        "        abi {\n"
        "            enable true\n"
        "            reset()\n"
        "            include 'arm64-v8a', 'armeabi-v7a'\n"
        "            universalApk false\n"
        "        }\n"
        "    }",
        "universalApk false",
    )

    # Storage permissions: All Files Access is what lets the app write to
    # the public Download/FETCH folder and read WhatsApp's .Statuses folder
    # directly on Android 11+ (scoped storage). Without it, yt-dlp dies
    # with Errno 13 Permission denied. The legacy read/write permissions
    # only apply on older Android versions.
    print("apply-plugin: patching AndroidManifest.xml (storage permissions)")
    manifest = ANDROID_DIR / "app/src/main/AndroidManifest.xml"
    text = manifest.read_text(encoding="utf-8")
    for perm in (
        '<uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" />',
        '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
        '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
    ):
        if perm in text:
            print(f"  skip (already applied): {perm.split(chr(34))[1]}")
            continue
        anchor = '    <uses-permission android:name="android.permission.INTERNET" />'
        if anchor not in text:
            fail("anchor not found in AndroidManifest.xml: INTERNET permission")
        text = text.replace(anchor, anchor + "\n" + perm, 1)
        print(f"  patched: AndroidManifest.xml (+{perm.split(chr(34))[1]})")
    manifest.write_text(text, encoding="utf-8")

    # The manifest must NOT carry android:extractNativeLibs (AGP 9 rejects
    # it at package time when ABI splits are used — see packagingOptions
    # above). Strip it if a previous script version added it.
    print("apply-plugin: checking AndroidManifest.xml (no extractNativeLibs)")
    text = manifest.read_text(encoding="utf-8")
    if "extractNativeLibs" in text:
        text = text.replace(' android:extractNativeLibs="true"', "")
        text = text.replace('\n        android:extractNativeLibs="true"', "")
        manifest.write_text(text, encoding="utf-8")
        print("  removed: android:extractNativeLibs from AndroidManifest.xml")
    else:
        print("  ok: no extractNativeLibs in AndroidManifest.xml")

    # FileProvider for @capacitor/share: the Share plugin shares files via
    # FileProvider.getUriForFile(..., "<package>.fileprovider", file), but
    # NEITHER Capacitor core NOR the Share plugin declares that provider in
    # any manifest — without it, every file share throws
    # "Couldn't find meta-data for provider". The old code shared only the
    # filename as text, so the share sheet showed a hash name and no file.
    # The provider must be declared here (android/ is regenerated by
    # `cap add android` on every build) with roots covering external
    # storage (Download/FETCH + WhatsApp .Statuses) and the app cache
    # (staged SAF status copies).
    print("apply-plugin: patching AndroidManifest.xml (FileProvider for share)")
    text = manifest.read_text(encoding="utf-8")
    if "android.support.FILE_PROVIDER_PATHS" in text:
        print("  skip (already applied): FileProvider in AndroidManifest.xml")
    else:
        provider_xml = (
            '\n        <provider\n'
            '            android:name="androidx.core.content.FileProvider"\n'
            '            android:authorities="${applicationId}.fileprovider"\n'
            '            android:exported="false"\n'
            '            android:grantUriPermissions="true">\n'
            '            <meta-data\n'
            '                android:name="android.support.FILE_PROVIDER_PATHS"\n'
            '                android:resource="@xml/file_paths" />\n'
            '        </provider>\n'
        )
        anchor = "    </application>"
        if anchor not in text:
            fail("anchor not found in AndroidManifest.xml: </application>")
        text = text.replace(anchor, provider_xml + anchor, 1)
        manifest.write_text(text, encoding="utf-8")
        print("  patched: AndroidManifest.xml (+FileProvider .fileprovider)")

    # Share sheet (ACTION_SEND, text/plain): FETCH must appear in Android's
    # share menu next to Snaptube etc., so a video link shared from TikTok,
    # Instagram, Facebook or YouTube opens FETCH with the link. The plugin
    # (DownloaderPlugin) reads the shared URL from the intent. singleTask
    # launchMode (template default) delivers a share into onNewIntent when
    # the app is already running.
    print("apply-plugin: patching AndroidManifest.xml (share intent-filter)")
    text = manifest.read_text(encoding="utf-8")
    if "android.intent.action.SEND" in text:
        print("  skip (already applied): ACTION_SEND intent-filter")
    else:
        share_filter = (
            "\n            <intent-filter>\n"
            '                <action android:name="android.intent.action.SEND" />\n'
            '                <category android:name="android.intent.category.DEFAULT" />\n'
            '                <data android:mimeType="text/plain" />\n'
            "            </intent-filter>\n"
        )
        anchor = (
            '                <category android:name="android.intent.category.LAUNCHER" />\n'
            "            </intent-filter>"
        )
        if anchor not in text:
            fail("anchor not found in AndroidManifest.xml: LAUNCHER intent-filter")
        text = text.replace(anchor, anchor + share_filter, 1)
        manifest.write_text(text, encoding="utf-8")
        print("  patched: AndroidManifest.xml (+ACTION_SEND share intent-filter)")

    print("apply-plugin: writing res/xml/file_paths.xml")
    xml_dir = ANDROID_DIR / "app/src/main/res/xml"
    xml_dir.mkdir(parents=True, exist_ok=True)
    file_paths = xml_dir / "file_paths.xml"
    file_paths.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<paths>\n"
        '    <external-path name="external" path="." />\n'
        '    <cache-path name="cache" path="." />\n'
        '    <files-path name="files" path="." />\n'
        '    <external-files-path name="external_files" path="." />\n'
        '    <external-cache-path name="external_cache" path="." />\n'
        "</paths>\n",
        encoding="utf-8",
    )
    print(f"  wrote: {file_paths.relative_to(ROOT)}")

    print("apply-plugin: OK")


if __name__ == "__main__":
    main()
