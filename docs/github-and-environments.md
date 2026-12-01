# إعداد GitHub وبيئات لعبون

الحالة المعتمدة في 1 ديسمبر 2026: بيئتا التطوير والإنتاج الجديدتان منشورتان على عنواني Firebase مستقلين. المحتوى بعد سجل الإعداد السابق تاريخي.

## البيئات والمواقع

| البيئة | المشروع | الإعداد | النشر |
| --- | --- | --- | --- |
| التطوير الجديد | laboon-dev-dmm-2026 | config/development.json | https://laboon-dev-dmm-2026.web.app |
| الإنتاج الجديد المستقل | laboon-prod-dmm-2026 | config/production-next.json | https://laboon-prod-dmm-2026.web.app |
| الإنتاج الحالي المحفوظ | laboon-3f859 | config/production.json | لم يتغير بسبب هذا العمل |
| التطوير السابق المحفوظ | laboon-development | config/development-legacy.json | لم تتغير خدماته |

المالك رقّى المشروعين الجديدين إلى Blaze. Firestore Standard في الدمام me-central2 في كليهما. Storage وFunctions Gen2 Node 22 وScheduler في الدوحة me-central1 بعد رفض الوصول الفعلي للدمام لكل مشروع. عدد وظائف كل مشروع جديد 59 ACTIVE، وجدولة تطهير الغرف كل خمس دقائق. حذف صور Artifact Registry الأقدم من 30 يومًا مفعّل في كلا المشروعين.

حاوية الإنتاج laboon-prod-dmm-2026.firebasestorage.app أُنشئت في الدوحة بقواعد مغلقة. محاولة GCS للدمام رُفضت بصلاحية locations/me-central2، وCloud Run رُفض بسبب LOCATION_POLICY_VIOLATED. لم تُنشأ موارد بعيدة في أوروبا للبيئتين الجديدتين.

## الحماية والحسابات

App Check عبر reCAPTCHA Enterprise مستقل لكل بيئة. الإعداد المنشور LABOON_ENFORCE_APP_CHECK=true؛ يُفرض على Callable endpoints. SEO HTTP وجدولة Google تستخدمان مساريهما المخصصين. الرموز المفقودة وغير الصالحة رفضت 401، وطلبات المتصفح والمدير والضيف تحققت VALID.

Google والبريد وكلمة المرور مفعّلة؛ allowDuplicateEmails:true يمنع الدمج التلقائي بين المزودين. نطاقا الإنتاج الافتراضيان فقط مصرحان، دون localhost أو الدومين الرسمي. دوال الربط الداخلية موجودة، لكن الواجهة الحالية لا تعرض أدواتها، لذلك لا يُدعى اختبار الربط الصريح السحابي. اختبار فصل الهويات والربط المحلي في المحاكي ناجح.

almousa.h1422@gmail.com مدير super-admin في كل مشروع جديد بمعرّفي حساب مختلفين. مدير الإنتاج هُيئ مباشرة بالـbootstrap المحروس بعد دخوله عبر Google؛ لم تُنقل صلاحيات أو حسابات من التطوير. في نمط فصل المزودين يُفحص بريد Google من بيانات المزود ومعرّفه، وقد يغيب البريد العام في Auth. الواجهة تستعمل بريد المزود بصورة صحيحة.

صلاحية iam.serviceAccounts.signBlob الوحيدة أُسندت لحساب التشغيل على نفسه لتوقيع هوية ضيوف اللعبة. لإكمال مشغل الاختبار السحابي مُنح مالك المشروع الصلاحية نفسها مؤقتًا على حساب تشغيل الإنتاج، ثم أُزيلت؛ تحقق بقاء binding الخدمة على نفسها فقط. لا مفتاح حساب خدمة خاص في المصدر.

ستة حسابات اختبار في الإنتاج الجديد عُطلت وألغيت رموز تحديثها بعد الفحص؛ صلاحيات مدير الاختبار أُفرغت. غلاف البكسل التجريبي أُزيل من عرض اللعبة بإعادة رابط الغلاف السابق بصورة مشروطة دون حذف بيانات أو ملفات. سجلات الاختبار ودفعة واحدة مفعلة وملفات الرفع الاصطناعية بقيت في المشروع الجديد فقط. مدير المالك نشط.

## البناء والنشر المعتمد

npm run build يبني demo-laboon-local؛ build:development يبني التطوير؛ build:production-next يبني الإنتاج الجديد. لا تستعمل production لنشر المشروع الجديد.

config/workflow.json مضبوط على isolated-production-setup مع productionCandidateProjectId:laboon-prod-dmm-2026. loadConfig يرفض production الحالي، ويتحقق أن production-next يطابق المعرف المعتمد ويختلف عن الإنتاج الحالي والتطوير. enabled وdeploymentReady وaccountsEnabled في المرشح true بعد تجهيز الخدمات. الحارس يرفض الإعداد غير المكتمل، ويطلب العبارة الصريحة DEPLOY laboon-prod-dmm-2026 للنشر غير التفاعلي عبر LABOON_PRODUCTION_APPROVAL. إذن إنشاء ونشر المشروع المستقل ثابت في طلب المالك؛ لا يشمل الدومين.

النشر عبر scripts/deploy.mjs فقط: deploy:development أو deploy:production-next. يولد firebase.deploy.generated.json لتوجيه SEO إلى منطقة البيئة، ويضيف X-Robots-Tag:noindex, nofollow للإنتاج الجديد بسبب preventIndexing:true. لا تعدل firebase.json المرجعي أو إعدادات الإنتاج القديم لتجهيز المرشح. حماية الفهرسة تبقى حتى قرار إطلاق منفصل.

تهيئة الإنتاج لم تغير config/production.json أو firebase.json المرجعي أو مصدر قواعد Firestore/Storage. alias production باق للمشروع المحفوظ؛ production-next منفصل. ملفات الاعتماد والجلسات و.env والأصول المولدة و.local خارج Git.

## التحقق والقيود

نجحت 59/59 من الاختبارات الأساسية، وTypeScript والبناء المحلي وبناء الإنتاج عبر الحارس. فُحصت 21 قطعة JS وHTML: لا معرّف تطوير أو إنتاج قديم، ومعرف الإنتاج الجديد موجود في التطبيق واللعبة المضمنة.

نجحت 12 مجموعة تحقق سحابية في كل بيئة: البريد والجلسات والصلاحيات، إدارة الألعاب، الأكواد والتفعيل وإعادة المحاولة والاشتراكات، الرفع واستمرار الصور، منع القراءة المباشرة الخاصة، مضيف وأربعة ضيوف وتزامن غرفة وبدء اللعب وحماية الأدوار وheartbeat والتدقيق. مشغل الإنتاج استخدم رمز App Check اختباريًا صادرًا من Admin SDK ومتحققًا؛ اختبارات المتصفح الفعلية اختبرت reCAPTCHA Enterprise ودخول Google والإدارة والضيف بصورة مستقلة. ظهر منع الانضمام لضيف متصفح جديد بعد بدء المباراة كما يقتضي المنطق.

واجهة الإنتاج ولوحة الإدارة والأكواد وحساب المدير تحققت. عرض الجوال 390×844 والقائمة عملا دون تجاوز أفقي؛ أُعيد العرض الافتراضي. لم تظهر أخطاء متصفح، وسجلات تشغيل Cloud Run بعد بدء الاختبار النهائي لم تسجل ERROR. طلبات 429 أثناء إنشاء الوظائف كانت لحصة عمليات النشر، وتعافت إعادة المحاولة وانتهى النشر بنجاح و59 ACTIVE.

في المحاكيات نجح 80 من 83 قبل تصحيح ثلاثة توقعات/إعدادات اختبار قديمة، ثم نجحت المجموعتان المتأثرتان 13/13؛ نجحت أيضًا إعادة اختباري السجل والحد 14/14. لم يُعد التشغيل الشامل بعد آخر إصلاح، فلا يُدعى نجاح شامل جديد. انتهى runner المجموعتين بالرمز 0 ثم أخفق فحص تحديث CLI المحلي عند الإغلاق في ذلك التشغيل؛ النشر اللاحق نجح بالرمز 0. Java 21 محمول في مجلد العمل.

التغييرات محفوظة على فرع setup/dammam-development-2026-12-01 المشتق من develop، ونقطة الرجوع laboon-firebase-audit-2026-12-01 عند 164c13e. لم يُرفع الفرع أو يُفتح PR بسبب عطل Git Credential Manager المحلي. اعتماد OIDC وحماية GitHub البعيدة لم يُعدّا للمشروعين الجديدين، فلا تفعّل نشرًا آليًا قبل ذلك.

## الدومين والرجوع

لم يُربط laboon.games بالإنتاج الجديد، ولم يتغير Cloudflare أو DNS أو Search Console. خدمات المشروعين السابقين محفوظة. عنوان الإنتاج القديم الافتراضي وإعداده يظلان خطة الرجوع؛ الرجوع البرمجي وحده لا يعكس بيانات Firebase.

قراءة DNS العامة في 1 ديسمبر أظهرت grant.ns.cloudflare.com وines.ns.cloudflare.com، ولم تُرجع A أو AAAA أو CNAME للجذر في ذلك الاستعلام، ولا CNAME لـwww. هذه قراءة عامة ولا تستبدل مراجعة سجلات حساب Cloudflare قبل أي تعديل. سجلات Firebase المطلوبة، بما فيها تحقق الملكية، يجب أخذها من معالج الدومين بعد الإذن ببدء الربط؛ لا تعتمد قيم IP أو TXT تخمينية. يلزم طلب صريح من المالك قبل تسجيل/تحويل الدومين أو تعديل DNS، ثم توثيق القيم السابقة واختبار TLS والرجوع.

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
