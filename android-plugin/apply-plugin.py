#!/usr/bin/env python3
"""Apply FETCH's native Downloader plugin to a freshly generated Capacitor android/ tree.
`npx cap add android` regenerates android/ from scratch on every CI build, so
hand edits inside android/ would be wiped. This script re-applies them after
`cap add android` (and after `cap sync`) and before `./gradlew assembleDebug`.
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
        print("  removed: MainActivity.java")

    print("apply-plugin: patching build.gradle (root)")
    root_gradle = ANDROID_DIR / "build.gradle"
    insert_once(
        root_gradle,
        "        classpath 'com.google.gms:google-services:4.5.0'",
        f"\n        classpath 'org.jetbrains.kotlin:kotlin-gradle-plugin:{KOTLIN_VERSION}'",
        "kotlin-gradle-plugin",
    )

    print("apply-plugin: patching app/build.gradle")
    app_gradle = ANDROID_DIR / "app/build.gradle"
    # The Capacitor template may already apply Kotlin (as the legacy
    # 'kotlin-android' plugin id). Applying it a second time fails the
    # Gradle build with "Cannot add extension with name 'kotlin', as
    # there is an extension already registered with that name", so only
    # add it when no Kotlin plugin is applied yet.
    app_text = app_gradle.read_text(encoding="utf-8")
    if "kotlin.android" in app_text or "kotlin-android" in app_text:
        print("  skip (already applied): kotlin plugin in app/build.gradle")
    else:
        insert_once(
            app_gradle,
            "apply plugin: 'com.android.application'",
            "\napply plugin: 'org.jetbrains.kotlin.android'",
            "kotlin.android",
        )
    insert_once(
        app_gradle,
        "    implementation project(':capacitor-android')",
        "\n    implementation 'org.jetbrains.kotlin:kotlin-stdlib'",
        "kotlin-stdlib",
    )
    insert_once(
        app_gradle,
        "    implementation 'org.jetbrains.kotlin:kotlin-stdlib'",
        f"\n    implementation 'com.yausername.youtubedl-android:library:{YTDLP_VERSION}'",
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

    print("apply-plugin: patching AndroidManifest.xml")
    manifest = ANDROID_DIR / "app/src/main/AndroidManifest.xml"
    insert_once(
        manifest,
        'android:allowBackup="true"',
        ' android:extractNativeLibs="true"',
        "extractNativeLibs",
    )

    print("apply-plugin: OK")


if __name__ == "__main__":
    main()
