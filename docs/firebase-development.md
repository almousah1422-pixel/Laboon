# Firebase Development

مشروع Development المنفصل لم يُنشأ بعد. `config/development.json` مغلق عمدًا (`enabled: false`, ولا يوجد `projectId` أو `firebase` config)، لذلك تفشل أوامر `dev:development` و`build:development` و`deploy:development` قبل الاتصال بالسحابة.

المطلوب بعد إنشاء المشروع الجديد:

1. تأكيد أن Project ID يختلف عن Production (`laboon-3f859`).
2. إعداد Authentication وFirestore وStorage وApp Check وHosting في المشروع الجديد وحده.
3. مراجعة ضرورة Blaze لتشغيل Cloud Functions وتقدير التكلفة قبل ربط Billing.
4. تحديث `config/development.json` بالتهيئة العامة للمشروع، دون أي بيانات مستخدمين.
5. تفعيل `development.enabled` و`accountsEnabled` فقط بعد نشر الخدمات والقواعد والاختبار.
6. تغيير `config/workflow.json` إلى `development-enabled` بعد تحقق العزل.

لا تنسخ Firestore أو Auth أو الأكواد أو الاشتراكات أو Storage من المشروع الرسمي. البيانات التجريبية اصطناعية فقط.

