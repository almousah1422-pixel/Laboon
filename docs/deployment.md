# البناء والنشر

راجع [دليل البيئات الحالي](github-and-environments.md) وAGENTS.md قبل النشر.

- npm run build وnpm run dev: محاكيات demo-laboon-local فقط.
- npm run build:development: التطبيق الكامل بإعداد laboon-dev-dmm-2026.
- npm run deploy:development: التطبيق الكامل والقواعد والفهارس والوظائف للتطوير الجديد؛ يمكن تضييق النطاق عبر --only=hosting عند عدم تغيير الخلفية.
- npm run build:production: التحقق من كامل المصدر بإعداد الإنتاج الجديد؛ لا ينشر شيئًا.
- npm run deploy:production: صفحة ترقبوا المستقلة على Hosting في laboon-prod-dmm-2026 فقط. نشر الخلفية أو التطبيق الكامل مرفوض.

لا توجد أوامر تشغيلية للمشاريع القديمة. لا تغيّر DNS أو تنقل بيانات بين المشاريع. main ينشر صفحة ترقبوا، وdevelop ينشر التطوير الكامل عبر OIDC المقيد بالمستودع والفرع. الإطلاق الكامل يحتاج موافقة مستقلة وتغييرًا مراجعًا.
