# البناء والنشر — الحالة المعتمدة حاليًا

المصدر الوحيد لحالة البيئات وأوامرها هو [دليل GitHub والبيئات](github-and-environments.md). لا تستخدم خطوات Staging القديمة الواردة في التقارير التاريخية.

## الأوامر المحلية

- `npm run dev` و`npm run build`: يعملان على `demo-laboon-local` عبر المحاكيات أو بناء محلي آمن.
- `npm test` و`npm run typecheck` و`npm run build`: فحوص محلية لا تتصل بمشروع Firebase الحي.
- `dev:development` و`build:development` و`deploy:development`: متوقفة حتى تجهيز مشروع Development مستقل وتفعيله صراحة.
- `deploy:production`: يتطلب الإعداد والاعتماد الصريح، ولا يعمل أثناء وضع `local-only`.

`config/workflow.json` مضبوط على `local-only`؛ لا تشغّل أوامر النشر السحابي الآن. المشروع `laboon-3f859` هو Production الحالي. لا تستخدم بياناته للاختبار. لا يُنشر Hosting أو Functions أو Firestore أو Storage ضمن مهمة إعداد GitHub.

قبل أي نشر مستقبلي، يلزم `npm ci` والفحوص المطلوبة ومراجعة الموارد المستهدفة. النشر البرمجي لا يعكس تغييرات البيانات تلقائيًا، والرجوع عن Hosting لا يعكس نشر Functions أو Security Rules أو تغييرات Firestore.
