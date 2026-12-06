# بناء نسخة Android APK لتطبيق «أنا.. نسخة أجمل»

يحتوي هذا المجلد على مشروع Android Studio كامل (Kotlin + Gradle) يعمل دون إنترنت مع حفظ IndexedDB.

## خطوات بناء ملف APK
1. في المجلد الرئيسي للمشروع، ابنِ واجهة الويب وانسخها إلى أصول Android:
   ```bash
   npm install
   npm run build
   mkdir -p android-app/app/src/main/assets/www
   cp -r dist/* android-app/app/src/main/assets/www/
   ```
   *(ملاحظة: الحزمة المرفقة تحتوي بالفعل على ملفات البناء الأخيرة داخل `assets/www/` الجاهزة للبناء فوراً).*
2. افتحي مجلد `android-app/` في **Android Studio**.
3. اختاري من القائمة: **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
4. ستجدين ملف `app-debug.apk` جاهزاً للتثبيت على أي هاتف Android.

## البناء السحابي التلقائي (بدون تثبيت Android Studio)
ارفعي المشروع الكامل إلى GitHub، ثم افتحي تبويب **Actions** وشغّلي مسار **Build Android APK** لتحميل ملف `app-debug.apk` مباشرة.
