# تعليمات Codex لمشروع لعبون

## سير العمل الإلزامي

- المصدر الحالي للبيئات هو `docs/github-and-environments.md` وملفات `config/`. التقارير المؤرخة القديمة سجل تاريخي وليست تعليمات تشغيل حالية.
- بعد إنشاء مستودع GitHub والبيئة التطويرية، نفّذ كل طلب تطوير على `develop` أو فرع منه. لا تعدّل `main` مباشرة؛ قدّم التغيير للمراجعة عبر Pull Request.
- بيئة Firebase Development المستقلة `laboon-development` مهيأة، وقد نُشرت إليها واجهة الموقع والقواعد والفهارس والوظائف. `config/workflow.json` مضبوط على `development-only`: يسمح بالتطوير والنشر إلى Dev، ويرفض Production. تبقى واجهة الحسابات مغلقة إلى أن يجتاز تسجيل Google وربط الحسابات اختبارًا عمليًا.
- لا تستخدم `laboon-3f859` في أوامر التطوير أو الاختبار أو نشر `develop`. هذا هو مشروع Production الحي.
- لا تنسخ حسابات أو أكواد أو اشتراكات أو إعدادات Firestore أو صور/ملفات العملاء من Production إلى Development. اختبر ببيانات اصطناعية فقط.
- لا تحذف أو تعيد تهيئة أو ترحّل بيانات Production. أي تغيير بيانات أو قواعد أو وظائف مؤثر يحتاج مراجعة وموافقة مستقلة.
- لا تنشر إلى Production إلا بعد أن يجرب المالك التطوير، ويوافق على Pull Request، ويطلب النشر الرسمي صراحة. نشر `main` ليس تلقائيًا.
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
