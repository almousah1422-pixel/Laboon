# إعداد GitHub وبيئات لعبون

تاريخ المراجعة: 1 ديسمبر 2026. هذا القسم الحالة الحالية؛ السجل التالي تاريخي.

## الحالة الحالية المعتمدة

- التطوير الجديد laboon-dev-dmm-2026 منشور على https://laboon-dev-dmm-2026.web.app. المالك رقّى المشروع إلى Blaze وأذن بالاستكمال؛ لم تتغير وسيلة الدفع بواسطة هذا العمل.
- Firestore Standard الافتراضية في الدمام me-central2 بقواعد المنصة وفهارسها وبيانات اصطناعية فقط.
- Storage الافتراضي laboon-dev-dmm-2026.firebasestorage.app في الدوحة me-central1. رُفض إنشاء الحاوية في الدمام؛ لا توجد حاوية إضافية هناك.
- وظائف Gen2 Node 22 وعددها 59 ACTIVE في الدوحة. رفض Cloud Run في الدمام بسبب LOCATION_POLICY_VIOLATED. المالك اعتمد الدوحة عند تعذر الدمام. Scheduler لتطهير الغرف كل خمس دقائق، وسياسة Artifact Registry تحذف الصور بعد 30 يومًا.
- Authentication للبريد وGoogle مفعّل. النطاقات localhost ونطاقا التطوير مسموحة. سياسة Console تمنع الدمج التلقائي بالبريد بين المزودين. الواجهة الحالية لا تعرض أدوات ربط مزوّد إضافي؛ دوال الربط داخلية، واختبار الربط السحابي غير منفذ. اختبار الربط المحلي بالمحاكي ناجح.
- App Check مسجل عبر reCAPTCHA Enterprise وتحققت طلبات متصفح app=VALID في سجلات الوظائف. appCheckEnforcement:true منشور على وظائف التطوير الـ59؛ الرموز المفقودة وغير الصالحة أعادت 401. تأكد عمل الإدارة وإدارة الألعاب، وإصدار هوية ضيف عبر App Check VALID.
- config/development.json يشير للمشروع الجديد مع deploymentReady:true وaccountsEnabled:true. إعداد التطوير السابق محفوظ في config/development-legacy.json وalias development-legacy، وخدماته لم تتغير.
- حساب المالك almousa.h1422@gmail.com دخل عبر Google وأُسندت إليه إدارة super-admin الدائمة. نُقلت علامة bootstrap إلى UID الخاص به وعُطّل مدير bootstrap الاصطناعي وأُلغيت رموز تحديثه وأُفرغت صلاحياته، مع سجل تدقيق واحد للنقل. مدير اختبار الواجهة الآخر معطّل أيضًا. تأكد فتح حساب الإدارة الرئيسي ولوحة الإدارة وإدارة الحسابات من جلسة المالك الفعلية دون أخطاء متصفح. في نمط فصل المزودين قد يغيب البريد العام وemailVerified العام من Firebase Auth؛ تطابق هوية Google يُفحص ببيانات المزود ومعرّفه ولا يُعدل البريد العام لدمج الهويات.
- الإنتاج الحالي laboon-3f859 وإعداده ووضع development-only لم تتغير. الإنتاج المرشح الجديد laboon-prod-dmm-2026 أُنشئ بعد إبلاغ المالك بنتائج التطوير؛ الدومين وDNS لم يتغيرا. المرشح غير منشور، وحارس production الحالي باقٍ.
- نقطة الرجوع tag laboon-firebase-audit-2026-12-01 عند 164c13e. الفرع setup/dammam-development-2026-12-01 مشتق من develop. حُفظت تغييرات التجهيز في commit a081713. لا دفع ولا PR؛ فشلت أداة Git Credential Manager محليًا عند محاولة الرفع، رغم نجاح قراءة المستودع. اعتماد OIDC البعيد للمشروع الجديد لم يُعدّ.

## البناء والنشر

npm run dev وnpm run build يستخدمان demo-laboon-local والمحاكيات. build:development يبني للتطوير الجديد. النشر عبر scripts/deploy.mjs ومعرّف --project صريح، دون تجاوز الحارس. يولد الحارس firebase.deploy.generated.json لتوجيه SEO لمنطقة البيئة دون تعديل firebase.json المرجعي؛ الملف المولد مستثنى من Git.

وظائف المنصة واللعبة تستعمل LABOON_FUNCTIONS_REGION دون تغيير محرك اللعب، والقيمة الاحتياطية القديمة europe-west1. LABOON_ENFORCE_APP_CHECK افتراضيًا true وقيمته المنشورة true في التطوير الجديد.

## التحقق والمتبقي

نجح npm test بعدد 57 اختبارًا، وفحص TypeScript والبناء المحلي وبناء التطوير. نجحت 12 مجموعة تحقق سحابية تشمل البريد والجلسات والصلاحيات والألعاب والأكواد والاشتراكات والرفع ومنع القراءة المباشرة للبيانات الخاصة وغرفة مضيف وأربعة ضيوف وتزامنها وبدء اللعبة وحماية الأدوار وheartbeat وسجل التدقيق. نجح فحص واجهة الدخول والإدارة والألعاب والأكواد على الكمبيوتر وعرض الجوال دون تجاوز أفقي.

بعد تصحيح اختباري سجل الألعاب وحد الطلبات ونجاح إعادتهما 14/14، أعيدت المحاكيات كاملة: 83 اختبارًا، نجح 80 وفشل 3. ثبت أن الفشل في تجهيز سياسة Auth الافتراضية للمحاكي، وفي توقعات اختبارات المحتوى العامة التي تجاهلت تطبيع إعداد الزر وإخفاء الإدخالات المخفية. صُححت الاختبارات لتتحقق من السياسة المعتمدة وحفظ الإدخالات للمدير دون نشرها للعامة؛ لا تغيير في منطق التشغيل. نجحت إعادة المجموعتين المتأثرتين 13/13، بما فيها حالات الفشل الثلاث. لم يُعد التشغيل الشامل بعد هذا الإصلاح؛ أنهى runner الاختبارات بالرمز 0، ثم أعاد غلاف Firebase CLI الرمز 2 بسبب صلاحية كتابة cache فحص التحديث المحلي عند الإغلاق. Java 21 محمول في مجلد العمل دون تغيير النظام.

دخول Google للمالك وإسناد الإدارة الدائمة والتحقق من واجهتها وفرض App Check اكتملت. لا توجد واجهة لربط مزوّد إضافي حاليًا؛ الاختبار السحابي لذلك غير منفذ. لا يوجد تنبيه ميزانية مؤكد؛ التنبيه لا يوقف الإنفاق تلقائيًا. لا تفعّل نشر GitHub الآلي قبل فصل الاعتماد ومراجعة حماية الفروع وEnvironment.

## الإنتاج المرشح الجديد

المشروع laboon-prod-dmm-2026 برقم 170416464230 على Spark دون ربط فوترة بواسطة هذا العمل. تطبيق Web مستقل بمعرف 1:170416464230:web:62c4f8e23a42752260a8a7، وموقع Hosting افتراضي موجود لكنه غير منشور. Firestore Standard في me-central2 تحقق فعليًا، وفارغ، والقراءة غير الموثقة ترفض 403. Authentication فارغ؛ البريد وكلمة المرور وGoogle مفعّلان، وسياسة allowDuplicateEmails:true تمنع الدمج التلقائي. النطاقان الافتراضيان فقط مسموحان، دون localhost أو الدومين الرسمي.

App Check مسجل بمفتاح reCAPTCHA Enterprise مستقل ومحصور بنطاقي المشروع. TTL ساعة وحد التقييم 0.5. لم يُختبر تشغيله من موقع إنتاج منشور بعد. Storage وFunctions وScheduler غير مهيأة، ولا توجد بيانات أو حساب مدير إنتاج. يلزم ترقية المشروع نفسه إلى Blaze، ثم اختبار أهلية الدمام لكل خدمة فيه؛ functionsRegion:me-central2 في المرشح قيمة مخططة وليست موردًا منشورًا. بديل الدوحة يُستخدم عند تعذر الدمام وفق موافقة المالك.

config/production-next.json مرشح غير نشط: enabled:false وdeploymentReady:false وaccountsEnabled:false. لا تستعمله للإنتاج قبل اكتمال الموارد والاختبارات. إعداد config/production.json والـalias production ما زالا للمشروع الرسمي الحالي دون تغيير؛ production-next منفصل. لا نشر أو تحويل DNS في هذه المرحلة.

نجحت الاختبارات الأساسية 58/58 بعد إضافة تحقق عزل المرشح ومنع نشره قبل الجاهزية. تغييرات App Check في التطوير نُشرت عبر الحارس، ونجحت فحوصه والبناء وTypeScript. لم تُفعّل فوترة للإنتاج، ولا جرى نشر إنتاج أو تغيير DNS.

## سجل الإعداد السابق

المحتوى التالي سجل للحالة السابقة حتى 30 نوفمبر 2026. أي إشارة فيه إلى development.json أو جاهزية التطوير تخص المشروع السابق laboon-development؛ الحالة الحالية المعتمدة أعلاه.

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
