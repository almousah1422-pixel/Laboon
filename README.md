# لعبون — المنصة وبيئات التطوير

لعبون منصة عربية RTL مبنية بـ React وTypeScript وVite وFirebase. يتضمن سجل الألعاب الحالي لعبة «هتلر السري» فقط. تفاصيل البنية والملفات في [قائمة الملفات](docs/files.md).

## البيئات

- **Production:** المشروع الجديد `laboon-prod-dmm-2026` يعرض [صفحة ترقبوا فقط](https://laboon-prod-dmm-2026.web.app)، مع الاحتفاظ بمصدر المنصة الكامل للإطلاق المعتمد مستقبلًا.
- **Development:** التطبيق الكامل على المشروع المستقل `laboon-dev-dmm-2026` ورابطه [موقع التطوير](https://laboon-dev-dmm-2026.web.app).
- **Local:** يستخدم محاكيات Firebase ومشروعًا وهميًا `demo-laboon-local`.

إعداد البيئات وآلية GitHub موجودة في [دليل GitHub والبيئات](docs/github-and-environments.md). الالتزام المستقبلي للعمل على `develop` فقط موضح في [AGENTS.md](AGENTS.md). النشر من `main` مقتصر على صفحة ترقبوا؛ الإطلاق الكامل يحتاج موافقة مستقلة. Firestore الجديد في الدمام، وStorage وFunctions في الدوحة.

## التشغيل المحلي

المتطلبات: Node.js 24.12+، وJava 21+ لمحاكيات Firebase.

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run try:local
```

لا يحتاج هذا التشغيل إلى الاتصال بمشروع Firebase الرسمي؛ فهو مقيّد بالمحاكيات المحلية.

## البنية

- `apps/web/src`: صفحات الموقع ولوحة الإدارة والتوجيه.
- `packages/core`: ربط Auth وFirestore وFunctions وخدمات الحسابات والاشتراكات والألعاب والمحتوى وSEO.
- `packages/design-system`: المكونات والهوية ومتغيرات التصميم.
- `packages/games`: مصدر الألعاب المدمجة. السجل المركزي في `packages/core/game-registry/manifest.json`.
- `functions/src`: منطق الخادم والتحقق والمعاملات.
- `config`: إعدادات local وdevelopment وproduction المعتمدة؛ الإعدادات القديمة في archive للتوثيق فقط.
- `scripts`: التشغيل والبناء وحواجز البيئات والنشر.

## أوامر البناء

```sh
npm run build             # بناء محلي للمحاكيات
npm run build:development # المنصة الكاملة للتطوير الجديد
npm run build:production  # فحص كامل المصدر بإعداد الإنتاج الجديد، دون نشر
npm run build:coming-soon # صفحة الانتظار المستقلة
```

لا تضع مفاتيح خدمة أو كلمات مرور أو بيانات عملاء في المستودع. إعداد Firebase Web الظاهر في المتصفح ليس بديلًا عن مفاتيح Admin؛ مفاتيح Admin تبقى خارج GitHub. راجع [دليل البيئات](docs/github-and-environments.md) قبل أي اتصال سحابي.
