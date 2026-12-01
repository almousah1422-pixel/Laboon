# اعتماد GitHub Actions دون مفاتيح

تعتمد workflows على OIDC من GitHub، دون JSON service-account keys أو GitHub Secrets. بيانات provider وservice_account المضمنة في YAML معرفات عامة. معرّفا المستودع والمالك مقيدان داخل شرط Google IAM؛ تغيير الاسم لا يسمح لمستودع آخر بانتحال الهوية.

| الفرع | المشروع | حساب النشر | نطاق النشر |
|---|---|---|---|
| develop | laboon-dev-dmm-2026 | laboon-github-deploy | التطبيق الكامل والخدمات المستخدمة |
| main | laboon-prod-dmm-2026 | laboon-github-hosting | Hosting لصفحة ترقبوا فقط |

يجب أن يطابق assertion.ref الفرع المحدد لكل provider. يستخدم كل مشروع pool باسم laboon-github وprovider باسم github. المعرفان العدديان للمشروعين 877470340233 و170416464230، ومعرف المستودع 1476649250 ومعرف مالكه 362694958.

حساب الإنتاج يملك Firebase Hosting Admin وService Usage Consumer فقط. حساب التطوير يملك أدوار نشر Hosting وFunctions وRun وScheduler والقواعد والفهارس، وFirebase Viewer وArtifact Registry Reader وService Usage Consumer. صلاحية Service Account User مقيدة على حساب Compute الافتراضي وحساب App Engine الافتراضي الموجودين في مشروع التطوير؛ Firebase CLI يفحص actAs على الأخير حتى عند تشغيل وظائف Gen2 بحساب Compute.

لا تعتمد workflows على إعدادات أو حسابات المشاريع القديمة، ولا تنقل بيانات بينها. لا تغيّر شروط IAM أو توسع الصلاحيات لمعالجة فشل مجهول؛ اقرأ الخطأ وحدد الإذن المطلوب أولًا. الإطلاق الكامل للإنتاج يحتاج موافقة المالك وتغييرًا مراجعًا للحواجز؛ لا يكفي تشغيل workflow يدويًا.

للتأكد من النشر التلقائي، راقب تشغيل CI ومهمة النشر المرتبطة بعد حدث push على الفرع نفسه. التشغيل اليدوي workflow_dispatch وسيلة تحقق واستعادة متاحة، ولا يغيّر قيود الفرع أو نطاق إنتاج صفحة الانتظار.
