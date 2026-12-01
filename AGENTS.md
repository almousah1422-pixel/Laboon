# تعليمات Codex لمشروع لعبون

## سير العمل الإلزامي

- المصدر الحالي للبيئات هو `docs/github-and-environments.md` وملفات `config/`. التقارير المؤرخة القديمة سجل تاريخي وليست تعليمات تشغيل حالية.
- بعد إنشاء مستودع GitHub والبيئة التطويرية، نفّذ كل طلب تطوير على `develop` أو فرع منه. لا تعدّل `main` مباشرة؛ قدّم التغيير للمراجعة عبر Pull Request.
- التطوير الجديد المنشور `laboon-dev-dmm-2026`: Firestore في الدمام `me-central2`؛ Storage وFunctions وScheduler في الدوحة `me-central1` بعد رفض الإنشاء في الدمام وموافقة المالك على البديل. المالك رقّى المشروع إلى Blaze وأذن بالاستكمال. accountsEnabled وdeploymentReady مفعّلان. App Check مفروض على وظائف التطوير بعد نجاح طلبات المتصفح والمدير والضيف؛ الرموز المفقودة وغير الصالحة مرفوضة. دخول Google وإدارة المالك تحققا فعليًا. حساب المالك `almousa.h1422@gmail.com` دخل عبر Google وأصبح super-admin؛ نُقلت إليه علامة bootstrap وعُطّل مدير الاختبار وأُلغيت جلساته. إعداد التطوير القديم محفوظ؛ لا تغيّر خدماته.
- الإنتاج الجديد المستقل `laboon-prod-dmm-2026` منشور على web.app بعد ترقية المالك إلى Blaze: Firestore في الدمام؛ Storage وFunctions وScheduler في الدوحة بعد رفض الدمام فعليًا. App Check مفروض على Callable، ومدير الإنتاج almousa.h1422@gmail.com مهيأ. النشر المعتمد لهذا المشروع فقط عبر deploy:production-next وconfig/production-next.json، وبوابة isolated-production-setup تطابق معرّف المرشح وترفض المشروع الحالي والتطوير.
- لا تستخدم `laboon-3f859` في أوامر التطوير أو الاختبار أو نشر `develop`. هذا هو مشروع Production الحي.
- لا تنسخ حسابات أو أكواد أو اشتراكات أو إعدادات Firestore أو صور/ملفات العملاء من Production إلى Development. اختبر ببيانات اصطناعية فقط.
- لا تحذف أو تعيد تهيئة أو ترحّل بيانات Production. أي تغيير بيانات أو قواعد أو وظائف مؤثر يحتاج مراجعة وموافقة مستقلة.
- إذن المالك في هذه المهمة يشمل إنشاء ونشر الإنتاج الجديد المستقل للاختبار على web.app بعد نتائج التطوير. نشر Production الحالي لا يزال محظورًا. لا تدمج main أو تحوّل الدومين الرسمي دون المراجعة والموافقة المطلوبة؛ نشر main ليس تلقائيًا.
- لا تربط `laboon.games` أو DNS/Cloudflare أو Search Console، ولا تفعّل الفهرسة دون طلب صريح.
- لا تتجاوز `scripts/environment.mjs` أو `scripts/deploy.mjs`، ولا تستخدم Firebase CLI دون `--project` صريح. أبق Production معطّلًا إذا كانت إعدادات البيئة غير مكتملة.

## الأسرار والملفات

- لا تضف إلى GitHub كلمات مرور أو service-account keys أو access tokens أو بيانات عملاء أو exports أو دفعات أكواد حقيقية.
- ملفات `.env*` و`.firebase/` و`node_modules/` و`functions/lib/` و`dist/` و`tmp/` و`.local/` ونسخ الأصول المولّدة مستثناة من Git.
- بيانات Firebase Web وApp Check المضمنة في تطبيق المتصفح إعدادات عميل عامة، وليست بيانات Admin. لا تستنتج منها صلاحيات أو أسرار.
- استخدم GitHub Secrets فقط إذا تعذر إعداد OIDC، ويفضل اعتماد Workload Identity Federation بلا مفاتيح دائمة.

## التحقق

- ابدأ بـ `npm test` و`npm run typecheck` و`npm run build` المحلي. اختبارات المحاكيات تستخدم `demo-laboon-local` فقط.
- لا تدّع نجاح اختبار Firebase سحابي أو تسجيل الدخول أو Storage أو وظيفة لم تُختبر فعليًا.
- راجع `git diff` و`git status` بحثًا عن ملفات/بيانات غير مرتبطة قبل commit أو PR.
