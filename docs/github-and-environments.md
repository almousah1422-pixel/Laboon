# إعداد GitHub والبيئات — الحالة الحالية

تاريخ المراجعة والإعداد المحلي: 29 نوفمبر 2026.

## الحالة

- المشروع الرسمي الحالي هو Firebase `laboon-3f859`، ويستضيف الموقع على [laboon-3f859.web.app](https://laboon-3f859.web.app). إعدادات العميل الرسمية محفوظة في `config/production.json`.
- أنشئت نسخة محلية قبل التهيئة في `C:\Users\Welcome\Documents\Codex\backups\laboon-before-github-2026-11-29`.
- بدأ مسار المشروع دون مستودع Git؛ سيُنشأ الآن مستودع محلي مع `main` و`develop` وعلامة baseline محلية بعد مراجعة الملفات والاختبارات.
- لم يُنشأ مستودع GitHub بعد؛ لم تكن GitHub CLI مثبتة أو جلسة GitHub متاحة عند الإعداد. لذلك لم تُرفع أي ملفات إلى الإنترنت.
- مشروع Firebase للتطوير لم يُنشأ بعد. ملف `config/development.json` غير مهيأ عمدًا، و`config/workflow.json` مضبوط على `local-only`. بناء أو نشر Development أو Production عبر الأدوات المرفقة يفشل مغلقًا حتى تجهيز Development.
- لا توجد بيانات عملاء أو قواعد بيانات أو أكواد بيع ضمن المستودع. إعداد Web العام لا يتضمن مفتاح Admin.

## أسماء البيئات والهدف

| الاسم | مشروع Firebase | رابط Hosting | الحالة |
|---|---|---|---|
| Production | `laboon-3f859` | `laboon-3f859.web.app` | المشروع الحالي، لم يتغير بسبب هذا الإعداد |
| Development | غير منشأ بعد؛ اختر معرفًا فريدًا مثل `laboon-dev-<suffix>` | ينشأ عند تجهيز Hosting | مغلق حتى الفصل والتحقق |
| Local | `demo-laboon-local` | `localhost` عبر Emulator Suite | مستقل ويستخدم المحاكيات |

## إنشاء مشروع التطوير

يجب أن ينشئه مالك حساب Google من Firebase Console باسم Laboon Development ومعرّف جديد لا يساوي `laboon-3f859`. لا تفعّل Cloud Functions قبل مراجعة الفوترة: Functions الجيل الثاني تحتاج ربط Billing/Blaze، وقد تنشأ تكاليف استخدام. لم يُربط حساب فوترة أو تُنشأ خدمة مدفوعة ضمن هذه المرحلة.

بعد إنشاء المشروع، جهّز الخدمات على المشروع الجديد فقط:

1. أنشئ تطبيق Web جديدًا وانسخ Firebase Web config إلى `config/development.json`.
2. أنشئ Firestore في منطقة مستقلة ملائمة، وStorage bucket مستقلًا، وفعّل Authentication بموفري التجربة المطلوبين.
3. اضبط App Check وreCAPTCHA لهذا المشروع وحده.
4. أنشئ Firebase Hosting مستقلًا، ولا تربط به `laboon.games`.
5. إذا تقرر تمكين Functions، راجع خطة Blaze/التكلفة أولًا ثم فعّلها على مشروع التطوير. لا تستخدم بيانات أو حسابات Production.
6. اختبر حسابات وأكواد وغرف اصطناعية فقط.
7. بعد التحقق من أن معرف Development يختلف عن `laboon-3f859`، فعّل الإعداد في `config/development.json` واضبط workflow إلى `development-enabled`.

إعداد Production مرتبط مباشرة بالمشروع الرسمي الحالي كي لا يعود اسم `staging` القديم يوجه التطوير إلى قواعد العملاء. `.firebaserc` يحتوي alias اسمه `production` ولا يحتوي alias افتراضيًا أو alias للتطوير بعد.

## GitHub والمستودع الخاص

بعد تسجيل الدخول إلى حساب GitHub المالك:

1. أنشئ Private repository باسم `Laboon` بلا README أو `.gitignore` أو License إضافية، لأن المشروع يحوي هذه الملفات.
2. أضف الرابط كـ remote باسم `origin` ثم ادفع الفرعين المحليين `main` و`develop` والوسم `laboon-local-baseline-2026-11-29`.
3. فعّل حماية `main`: منع الدفع المباشر وforce-push والحذف، واشتراط Pull Request وفحوص CI قبل الدمج. لا تفعّل الدمج التلقائي.
4. أضف GitHub Environment باسم `development`، ومتغير `LABOON_DEVELOPMENT_READY=true` فقط بعد اكتمال مشروع Firebase التجريبي، وإعداد الاعتماد اللازم.
5. يفضّل إعداد Google Workload Identity Federation لـGitHub Actions. إذا تعذر ذلك، خزّن service account محدود الصلاحيات في GitHub Secret اسمه `FIREBASE_DEVELOPMENT_SERVICE_ACCOUNT`; لا تضع ملف JSON في المستودع.
6. لا تفعّل Environment النشر الرسمي إلا عند الحاجة. سير عمل Production يدوي على `main` ويطلب إدخال `DEPLOY laboon-3f859` كما يستخدم credential من Secret أو OIDC.

مجلد المشروع لم يكن يحتوي `.git`، ولم تكن GitHub CLI أو هوية commit عامة مضبوطة. ستُنشأ commits محلية بهوية أتمتة `Codex` فقط، لا بوصفها هوية المالك.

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

## خطوات المالك المطلوبة لإكمال الربط الخارجي

- تسجيل الدخول إلى GitHub في المتصفح لإنشاء المستودع الخاص وربطه.
- إنشاء Firebase Development منفصل. لا تربط حساب الفوترة أو تفعّل Blaze حتى توافق على أثر وتكلفة Functions.
- بعد اختيار معرف المشروع، إرسال المعرف فقط وإكمال إعداد المشروع من Console؛ لا ترسل كلمات مرور أو service account keys في المحادثة.

