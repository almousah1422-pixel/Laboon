# الاختبارات

المتطلبات: Node.js 24.12+ وJava 21+ للمحاكيات. `npm run check` يشغل الوحدة وفحص الأنواع وبناء الواجهة. بناء Functions ينتج lib من المصدر؛ ملفات lib لا تشحن في ZIP.

بعد `npm run emulators`، شغّل أوامر test:accounts وtest:permissions وtest:subscriptions وtest:sessions وtest:games وtest:admin. للاختبار المجمع الذي تحقق في هذه النسخة:

```sh
node --test --experimental-test-isolation=none tests/*.test.mjs tests/emulator/accounts.test.mjs tests/emulator/providers.test.mjs tests/emulator/permissions.test.mjs tests/emulator/subscriptions.test.mjs tests/emulator/game-sessions.test.mjs tests/emulator/game-catalogue.test.mjs tests/emulator/admin-accounts.test.mjs tests/emulator/site-content.test.mjs tests/emulator/admin-codes.test.mjs tests/emulator/firestore.test.mjs
```

نجح 124 اختبارًا: 40 وحدة و84 تكامل. تستخدم الحسابات رموز Auth المحلية، ومنها رموز OAuth تركيبية للمحاكي فقط. لا تثبت هذه الرموز نجاح Google الحقيقي أو App Check على السحابة. تنشئ اختبارات التكامل بيانات مؤقتة داخل demo؛ لا تشغلها ضد قاعدة تحتفظ ببيانات مهمة. بعض الاختبارات تعيد ضبط تهيئة المدير المحلية وبيانات الكتالوج أو المحتوى التجريبية.

تغطي اختبارات الإدارة: الفصل بين عرض الحساب وتعديله، إبطال الجلسة عند الإيقاف، حماية الإداريين، البحث بالعربية والبريد وUID، نسخ الاشتراكات والإلغاء، خصوصية السجلات؛ وصلاحيات محرر الموقع والروابط والحقول وترتيب الأقسام والتزامن؛ والأكواد الفريدة والدفعات الذرية والتصدير والتسليم والإيقاف. يُقرأ ملف Excel الناتج باستخدام ExcelJS للتحقق من العربية وRTL وأن النص البادئ بعلامة = لا يُنفذ كصيغة.

`npm run test:rules` يبدأ Firestore وStorage بنفسه. لا تشغله مع نسخة ثانية على المنافذ نفسها. في بيئة التنفيذ الحالية تعذر بدء Storage بسبب رفض عملية Java الفرعية؛ لم تُحسب نتيجته ضمن الاختبارات الناجحة.

عند منع spawn، شغّل Firestore jar مباشرة مع `-Duser.language=en -Duser.country=US` ثم `npm run local:services`. هذا البديل يشغل Auth الرسمي ومعالجات callable على localhost فقط، ولا يشغل Storage. تعليمات Firestore في accounts-and-sessions.md.

نجح TypeScript وبناء Vite. تحذير حجم حزمة Firestore موجود (نحو 580 كيلوبايت قبل gzip)؛ يحمل SDK بشكل ديناميكي. لا يعد البناء اختبارًا سحابيًا. اختُبر محرر الموقع وإنشاء دفعة وتصديرها من المتصفح. اختبارات الاستجابة السابقة موثقة في responsive-results.json؛ يلزم استكمال مصفوفة متصفحات واختبار قارئ شاشة قبل الإطلاق التجاري.



تحديث حفظ بيانات اللعب: أضيفت 4 اختبارات وحدة للسجل والسياسات و4 تكامل للتنظيف في admin-codes.test.mjs. النتيجة المجمعة 124 ناجحًا دون فشل. تثبت الاختبارات الحذف الذري في مسارات اللعبة عند الإكمال والإغلاق وتسوية الانتهاء وحماية المحاسبة، ولا تثبت تنفيذ Firestore TTL السحابي. تحقق مدقق Firebase CLI من بنية إعدادَي TTL دون إرسال نشر إلى السحابة.

