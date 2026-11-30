# إعداد GitHub والبيئات — الحالة الحالية

تاريخ المراجعة: 30 نوفمبر 2026.

## الحالة

- المشروع الرسمي الحالي هو Firebase `laboon-3f859`، ويستضيف الموقع على [laboon-3f859.web.app](https://laboon-3f859.web.app). إعدادات العميل الرسمية محفوظة في `config/production.json`.
- أنشئت نسخة محلية قبل التهيئة في `C:\Users\Welcome\Documents\Codex\backups\laboon-before-github-2026-11-29`.
- أُنشئ مستودع Git محلي مع الفرعين `main` و`develop` وعلامة `laboon-local-baseline-2026-11-29`.
- رُبط المستودع الخاص `almousah1422-pixel/Laboon` بالـ remote `origin`، والفرعان `main` و`develop` يتتبعان نظيريهما على GitHub. يجب ضبط حماية الفروع وإعدادات GitHub Actions يدويًا/من الواجهة قبل تفعيل النشر الآلي.
- أُنشئ مشروع Firebase Development باسم Laboon Development ومعرف `laboon-development`، وسُجل تطبيق Web وموقع Hosting الافتراضي. Firestore في `europe-west1`، وStorage في `us-east1`، ومزودو Authentication تشمل Email/Password وAnonymous وGoogle. نُشرت قواعد Firestore وStorage والفهارس إلى مشروع Development فقط.
- فُعّل Firebase App Check لموقع Development عبر reCAPTCHA Enterprise، ومفتاح الموقع العام مضبوط في `config/development.json`. تم تسجيل التطبيق في App Check. لا يحتوي المستودع على مفتاح Admin.
- `config/development.json` مفعّل على المشروع المستقل. `config/workflow.json` مضبوط على `development-only`: يسمح بأوامر التطوير والنشر إلى Development، ويرفض Production. لم تُعدّ اعتمادات GitHub Actions أو OIDC بعد، لذلك النشر الآلي عبر GitHub ما زال معطلاً.
- لا توجد بيانات عملاء أو قواعد بيانات أو أكواد بيع ضمن المستودع. إعداد Web العام لا يتضمن مفتاح Admin.

## أسماء البيئات والهدف

| الاسم | مشروع Firebase | رابط Hosting | الحالة |
|---|---|---|---|
| Production | `laboon-3f859` | `laboon-3f859.web.app` | المشروع الحالي، لم يتغير بسبب هذا الإعداد |
| Development | `laboon-development` | [laboon-development.web.app](https://laboon-development.web.app) | Hosting وFunctions وقواعد Firestore/Storage منشورة؛ واجهة الحسابات مفعّلة لاختبار OAuth |
| Local | `demo-laboon-local` | `localhost` عبر Emulator Suite | مستقل ويستخدم المحاكيات |

## إنشاء مشروع التطوير

تم إنشاء المشروع باسم Laboon Development ومعرّف لا يساوي `laboon-3f859`. رُبط حساب الفوترة وفعّلت Blaze بموافقة المالك. Functions الجيل الثاني وreCAPTCHA Enterprise تحاسبان حسب الاستخدام بعد الحصص المجانية؛ راجع لوحات Billing وApp Check دوريًا. لم ينجح إنشاء تنبيه الميزانية، لذلك لا يوجد تنبيه مؤكد.

بعد إنشاء المشروع، جهّز الخدمات على المشروع الجديد فقط:

1. تم تسجيل Web app وHosting مستقل في `laboon-development`، وحُفظت إعدادات العميل في `config/development.json`.
2. تم إنشاء Firestore في `europe-west1` ونشر قواعد Firestore والفهارس إليه، وStorage في `us-east1` ونشر قواعده المغلقة.
3. App Check مسجل على Web app بمفتاح reCAPTCHA Enterprise، وGoogle sign-in مفعّل على Firebase باستخدام بريد الدعم `almousa.h1422@gmail.com`.
4. لا تربط `laboon.games` ببيئة التطوير.
5. لا تستخدم بيانات أو حسابات Production. اختبارات التطوير يجب أن تستخدم بيانات اصطناعية فقط.
6. لاختبارات البيئة استخدم حسابات وأكواد وغرف اصطناعية فقط.
7. `development-only` يسمح بنشر Development فقط؛ يمنع نشر Production حتى تغيير منفصل وموافقة صريحة.

إعداد Production ما زال مرتبطًا بالمشروع الرسمي `laboon-3f859`. `.firebaserc` يحتوي alias منفصلًا لـ`production` و`development`، وHosting target `web` مربوط بموقعي الويب الصحيحين في كلا المشروعين. لا يوجد alias افتراضي يوجّه الأوامر إلى قواعد العملاء.

تم نشر Hosting وFunctions وقواعد Firestore وStorage والفهارس إلى Development فقط، ويعيد [رابط التطوير](https://laboon-development.web.app) HTTP 200. تعمل الوظائف في `europe-west1`، وتزيل Artifact Registry صور الوظائف الأقدم من 30 يومًا. لم يتم أي نشر إلى `laboon-3f859`.

فُعّلت واجهة الحسابات في Development (`accountsEnabled: true`) بعد تهيئة App Check وGoogle. يتعامل مسار الربط مع تعارض البريد بطلب كلمة مرور الحساب القائم لإلحاق Google بمعرف الحساب نفسه؛ يجب اختبار هذا التدفق عمليًا عند استخدام النسخة. القواعد نُشرت بعد نجاح الترجمة لدى Firebase؛ لم تعمل اختبارات Emulator للقواعد بسبب غياب Java. كما لم ينجح إنشاء تنبيه الميزانية، لذا يلزم مراقبة Billing يدويًا حتى ينجح إعداده.

## GitHub والمستودع الخاص

بعد تسجيل الدخول إلى حساب GitHub المالك:

1. أنشئ Private repository باسم `Laboon` بلا README أو `.gitignore` أو License إضافية، لأن المشروع يحوي هذه الملفات.
2. أضف الرابط كـ remote باسم `origin` ثم ادفع الفرعين المحليين `main` و`develop` والوسم `laboon-local-baseline-2026-11-29`.
3. فعّل حماية `main`: منع الدفع المباشر وforce-push والحذف، واشتراط Pull Request وفحوص CI قبل الدمج. لا تفعّل الدمج التلقائي.
4. أضف GitHub Environment باسم `development`، ومتغير `LABOON_DEVELOPMENT_READY=true` فقط بعد اكتمال مشروع Firebase التجريبي، وإعداد الاعتماد اللازم.
5. يفضّل إعداد Google Workload Identity Federation لـGitHub Actions. إذا تعذر ذلك، خزّن service account محدود الصلاحيات في GitHub Secret اسمه `FIREBASE_DEVELOPMENT_SERVICE_ACCOUNT`; لا تضع ملف JSON في المستودع.
6. لا تفعّل Environment النشر الرسمي إلا عند الحاجة. سير عمل Production يدوي على `main` ويطلب إدخال `DEPLOY laboon-3f859` كما يستخدم credential من Secret أو OIDC.

مجلد المشروع لم يكن يحتوي `.git`، ولم تكن GitHub CLI أو هوية commit عامة مضبوطة. استُخدمت هوية commit محلية `Codex`، لا بوصفها هوية المالك.

## سير التطوير بعد إكمال الدخول

1. طلب التطوير يبدأ على `develop` أو فرع منه.
2. يعمل CI: `npm ci`، الاختبارات، فحص TypeScript والبناء المحلي.
3. بعد تجهيز مشروع Development والاعتمادات، يدفع `develop` تلقائيًا إلى Firebase Development فقط.
4. جرّب رابط Development، واستخدم بيانات اختبار. لا تغيّر Production أو بياناتها أثناء الاختبار.
5. إذا اعتمدت التطوير، افتح Pull Request إلى `main` وراجعه. لا يتم الدمج أو النشر الرسمي دون طلب صريح منك.
6. نشر Production يدوي من GitHub Actions على `main` بعد إدخال نص الاعتماد، أو عبر أمر النشر المحلي التفاعلي. الرجوع البرمجي لا يعيد تغييرات Firestore أو قواعد البيانات تلقائيًا.

## GitHub Actions والتكلفة

ملفات workflows تشغّل CI على `main` و`develop` وطلبات الدمج. نشر Development متوقف حتى متغير الجاهزية وإعداد المشروع والاعتماد. نشر Production لا يعمل عند push أو merge، بل فقط عبر `workflow_dispatch` على `main` مع عبارة اعتماد صحيحة.

GitHub Actions وFirebase قد يقدمان حصصًا مجانية، لكن حدود GitHub تعتمد الخطة والاستخدام. Firebase Hosting/Firestore/Auth/Storage/Functions وApp Check تخضع لخطة المشروع وحجم الاستخدام؛ Functions تتطلب إعداد فوترة. لم يُفحص حساب الفوترة أو تقدير الاستهلاك، ولا ينبغي اعتبار أي سعر ثابتًا من ملفات الكود.

## خطوات المالك لإكمال النشر الآلي والتحقق من الحسابات

- مراجعة حماية فرعي `main` و`develop` في GitHub قبل تفعيل النشر الآلي.
- اختبار تسجيل الدخول بالبريد وGoogle، ثم اختبار إلحاق Google بحساب بريد/كلمة مرور قائم عبر تأكيد كلمة المرور عند تعارض البريد.
- إعداد تنبيه ميزانية من وحدة Google Cloud Billing؛ المحاولة السابقة لم تنجح.
- إعداد GitHub Environment واعتماد OIDC محدود الصلاحيات قبل تفعيل النشر التلقائي. النشر اليدوي إلى Development متاح حاليًا.
- إعداد GitHub Environment واعتماد OIDC محدود الصلاحيات؛ لا ترسل كلمات مرور أو مفاتيح service account في المحادثة.
