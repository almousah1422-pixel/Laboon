# البيئات المعتمدة — 2026-12-01

المستودع: https://github.com/almousah1422-pixel/Laboon

develop: التطبيق الكامل على laboon-dev-dmm-2026. main: المصدر الكامل بإعداد laboon-prod-dmm-2026، مع نشر صفحة ترقبوا المستقلة فقط من apps/coming-soon. لا يوجد مسار نشر إنتاج كامل معتمد حاليًا.

Firestore في الدمام me-central2. Storage وFunctions وScheduler في الدوحة me-central1 بسبب رفض الدمام وموافقة المالك على البديل. Hosting خدمة عالمية.

الأوامر: npm run build:development، npm run build:production للتحقق من المصدر الكامل فقط، npm run build:coming-soon، npm run deploy:development، npm run deploy:production (Hosting ترقبوا فقط).

إعدادات المشاريع القديمة في config/archive توثيق تاريخي، ولا توجد aliases تشغيلية لها. الإنتاج القديم محفوظ دون تعديل. حذف التطوير القديم متوقف على استيفاء الشروط وتأكيد المالك النهائي.

التطوير اللاحق على develop، والدمج في main بعد اختبار المالك وموافقته. الإطلاق الكامل وDNS والفهرسة ونقل البيانات تحتاج طلبًا مستقلًا. النسخ الاحتياطية وبيانات العملاء تبقى محلية وخارج Git.
