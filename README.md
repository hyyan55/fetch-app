# FETCH (فيتش) — استوديو تحميل وإدارة الوسائط

تطبيق ويب عربي متكامل (RTL) لتحميل وإدارة الفيديوهات والصوتيات بدون علامة مائية من أشهر المنصات، مع دعم قوائم التشغيل، وحالات واتس آب، ومحول الفيديو إلى MP3، ومشغل وسائط مدمج يعمل في الخلفية، ومصمم ليكون جاهزاً للتغليف عبر **Capacitor** كـ تطبيق أندرويد أصلي.

---

## التشغيل محلياً (Setup & Run)

1. تثبيت الحزم:
   ```bash
   npm install
   ```
2. تشغيل خادم التطوير:
   ```bash
   npm run dev
   ```
3. بناء نسخة الإنتاج:
   ```bash
   npm run build
   ```

---

## هيكل طبقة الاستخراج (`Extractor`) وطريقة التبديل إلى المحرك الأصلي

تعتمد واجهة التطبيق بالكامل على الواجهة المجردة `Extractor` المعرفة في:
- `src/engine/extractor.ts` (`analyse(url)` و `download(request, onProgress, signal)`)

وتوجد نسختان جاهزتان:
1. `DemoExtractor` (`src/engine/demoExtractor.ts`): محرك محاكاة متكامل لمعاينة الويب يدعم الروابط الفردية وقوائم التشغيل وحالات إنستغرام والروابط المباشرة.
2. `NativeExtractor` (`src/engine/nativeExtractor.ts`): واجهة جاهزة للربط مع إضافة Capacitor الأصلية على أندرويد (`yt-dlp` + `FFmpegKit` + `MediaStore`).

### كيف تبدّل بينهما؟
افتح الملف `src/engine/index.ts` وغيّر سطراً واحداً فقط:
```ts
// للمعاينة على الويب:
export const extractor: Extractor = new DemoExtractor();

// للتشغيل الفعلي على أندرويد عبر Capacitor:
// export const extractor: Extractor = new NativeExtractor();
```

---

## التغليف باستخدام Capacitor لأندرويد (Capacitor Android Wrapper)

1. تثبيت Capacitor في المشروع:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap init FETCH com.fetch.app --web-dir dist
   ```
2. بناء واجهة الويب ومزامنتها مع مشروع أندرويد:
   ```bash
   npm run build
   npx cap add android
   npx cap sync android
   ```
3. تنفيذ الإضافة الأصلية في Kotlin (`FetchNativeExtractor`) لتمرير طلبات `analyse` و `download` إلى مكتبة `youtubedl-android`، ثم تفعيل `NativeExtractor` في `src/engine/index.ts`.
