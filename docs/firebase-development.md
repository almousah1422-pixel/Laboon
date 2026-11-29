# Firebase Development

أُنشئ مشروع Firebase منفصل باسم **Laboon Development** ومعرّف `laboon-development`، وسُجل تطبيق الويب وموقع Hosting الافتراضي `laboon-development.web.app`. ملف `config/development.json` يحتوي إعداد العميل العام لكنه ما زال مغلقًا (`enabled: false`). لا تزال أوامر البناء/النشر السحابي مغلقة عمدًا إلى أن تكتمل الخدمات والقواعد والاختبارات.

## ما تم إعداده

- Cloud Firestore Standard في المنطقة `europe-west1`، مثل منطقة قاعدة الإنتاج. القواعد الافتراضية تمنع كل قراءة وكتابة حتى نشر قواعد مراجعة.
- Firebase Authentication مفعّل، وموفرو البريد/كلمة المرور والمصادقة المجهولة وGoogle مفعّلون. بريد الدعم المعتمد لمشروع التطوير هو `almousa.h1422@gmail.com`، والاسم الظاهر للمشروع هو `Laboon Development`.
- تطبيق Web مسجل مع إعداد Hosting مستقل. لم تُنشر ملفات الموقع بعد.
- لم تُنشأ حاوية Storage ولم يُربط حساب فوترة. لا تفعّل Blaze أو أي خدمة مدفوعة قبل مراجعة أثر التكلفة وأخذ موافقة المالك.
- App Check غير مهيأ، وCloud Functions غير منشورة؛ نشر الوظائف يتطلب مراجعة الفوترة/Blaze أولًا.
- لم تُنسخ بيانات أو حسابات أو أكواد أو اشتراكات من Production.

المتبقي قبل إتاحة البناء والنشر:

1. تم إعداد Google sign-in في Firebase Development؛ يلزم ربطه بإعداد التطبيق واختباره بعد استكمال الحواجز الأمنية أدناه.
2. مراجعة الحاجة إلى Storage وCloud Functions وApp Check وتكلفة أي خدمة تتطلب Blaze؛ لا تربط Billing دون موافقة.
3. إعداد قواعد وفهارس Firestore خاصة بالتطوير ومراجعتها قبل نشرها، دون نسخ بيانات Production.
4. إعداد اعتماد محدود لـGitHub Actions ثم اختبار CI والنشر في بيئة Development.
5. تفعيل `development.enabled` و`accountsEnabled` و`config/workflow.json` فقط بعد اكتمال الخدمات والقواعد والاختبارات.

لا تنسخ Firestore أو Auth أو الأكواد أو الاشتراكات أو Storage من المشروع الرسمي. البيانات التجريبية اصطناعية فقط.
