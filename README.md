# لعبون — المنصة وبيئات التطوير

لعبون منصة عربية RTL مبنية بـ React وTypeScript وVite وFirebase. يتضمن سجل الألعاب الحالي لعبة «هتلر السري» فقط. تفاصيل البنية والملفات في [قائمة الملفات](docs/files.md).

## البيئات

- **Production:** مشروع Firebase الحالي `laboon-3f859` ورابطه [laboon-3f859.web.app](https://laboon-3f859.web.app).
- **Development:** لم يُنشأ مشروع Firebase مستقل لها بعد. إعدادها مغلق افتراضيًا، ولا يمكن لأوامر التطوير أو النشر السحابي استخدامها حتى تُجهّز بياناتها المنفصلة.
- **Local:** يستخدم محاكيات Firebase ومشروعًا وهميًا `demo-laboon-local`.

إعداد البيئات وآلية GitHub موجودة في [دليل GitHub والبيئات](docs/github-and-environments.md). الالتزام المستقبلي للعمل على `develop` فقط موضح في [AGENTS.md](AGENTS.md). لا يُنشر `main` أو Production تلقائيًا.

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
- `config`: إعدادات local وdevelopment وproduction. إعداد التطوير لا يحتوي على Firebase config حتى إنشاء مشروع مستقل.
- `scripts`: التشغيل والبناء وحواجز البيئات والنشر.

## أوامر البناء

```sh
npm run build             # بناء محلي للمحاكيات
npm run build:development # متاح بعد تجهيز مشروع التطوير المستقل
npm run build:production  # مقيد بموافقة صريحة وإعداد سير العمل
```

لا تضع مفاتيح خدمة أو كلمات مرور أو بيانات عملاء في المستودع. إعداد Firebase Web الظاهر في المتصفح ليس بديلًا عن مفاتيح Admin؛ مفاتيح Admin تبقى خارج GitHub. راجع [دليل البيئات](docs/github-and-environments.md) قبل أي اتصال سحابي.
