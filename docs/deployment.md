# البناء والنشر — الحالة المعتمدة حاليًا

المصدر الوحيد لحالة البيئات وأوامرها هو [دليل GitHub والبيئات](github-and-environments.md). لا تستخدم خطوات Staging القديمة الواردة في التقارير التاريخية.

## الأوامر المحلية

- `npm run dev` و`npm run build`: يعملان على `demo-laboon-local` عبر المحاكيات أو بناء محلي آمن.
- `npm test` و`npm run typecheck` و`npm run build`: فحوص محلية لا تتصل بمشروع Firebase الحي.
- `dev:development` و`build:development` و`deploy:development`: تستهدف `laboon-development` فقط بعد تهيئته.
- `deploy:production`: يتطلب الإعداد والاعتماد الصريح، ومحجوب حاليًا في وضع `development-only`.

`config/workflow.json` مضبوط على `development-only`: يسمح ببيئة التطوير ويحجب Production. المشروع `laboon-3f859` هو Production الحالي ولا تستخدم بياناته للاختبار. تحقق من `git diff` قبل النشر؛ أمر `npm run deploy:development` ينشر إلى المشروع التجريبي المحدد فقط.

آخر نشر Development شمل الموقع والقواعد والفهارس والوظائف إلى `laboon-development`، وتحقق رابط Hosting برد HTTP 200. لم يحدث أي نشر إلى `laboon-3f859`. قبل أي نشر مستقبلي، شغّل الفحوص وراجع الهدف صراحةً. النشر البرمجي لا يعكس تغييرات البيانات تلقائيًا، والرجوع عن Hosting لا يعكس نشر Functions أو Security Rules أو تغييرات Firestore.
