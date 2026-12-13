import {test,describe,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
Object.assign(process.env,{GCLOUD_PROJECT:'demo-laboon-local',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099'});
const {initializeApp}=await import('firebase-admin/app');const {getFirestore}=await import('firebase-admin/firestore');const db=getFirestore(initializeApp({projectId:'demo-laboon-local'},`site-${randomUUID()}`));
async function call(name,user,data={}){return(await fetch(`http://127.0.0.1:5001/demo-laboon-local/europe-west1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',...(user?{Authorization:`Bearer ${user.idToken}`}:{})},body:JSON.stringify({data:{...data,...(user?{sessionSecret:user.secret}:{})}})})).json();}
async function user(){const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=local-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:`site-${randomUUID()}@example.test`,password:`Fixture-${randomUUID()}`,returnSecureToken:true})});const value=await response.json();value.secret=randomBytes(32).toString('hex');assert.ok((await call('startAccountSession',value,{secret:value.secret,operationId:randomUUID()})).result);return value;}
describe('site content callable integration',()=>{
 let manager,player,initial;
 beforeEach(async()=>{await db.doc('siteContent/main').delete();manager=await user();player=await user();await db.doc(`adminRoles/${manager.localId}`).set({role:'admin',active:true,permissions:['site.manage'],gameIds:[],revision:1});initial=(await call('getAdminSiteContent',manager)).result;assert.ok(initial);});
 const update=(patch={},extra={})=>({content:{...initial.content,...patch},expectedRevision:0,operationId:randomUUID(),...extra});
 test('mixed banner button visibility survives admin saves without losing labels or destinations',async()=>{
  const banners=[{title:'زر ظاهر',text:'',imageUrl:'https://example.test/banner-a.png',href:'/games',buttonText:'اعرف المزيد',buttonVisible:true},{title:'زر مخفي',text:'',imageUrl:'https://example.test/banner-b.png',href:'https://example.test/offer',buttonText:'تفاصيل العرض',buttonVisible:false}];
  const saved=(await call('updateSiteContent',manager,update({banners}))).result;
  assert.deepEqual((await call('getPublicSiteContent')).result.content.banners,banners);
  const toggled=banners.map(b=>({...b,buttonVisible:!b.buttonVisible}));
  const changed=(await call('updateSiteContent',manager,{content:{...saved.content,banners:toggled},expectedRevision:saved.revision,operationId:randomUUID()})).result;
  assert.ok(changed);
  assert.deepEqual((await call('getAdminSiteContent',manager)).result.content.banners,toggled);
  assert.deepEqual((await call('getPublicSiteContent')).result.content.banners,toggled);
 });
 test('public defaults have no administrative metadata; player reads never initialize writes',async()=>{const response=(await call('getPublicSiteContent')).result;assert.equal(response.content.name,'لعبون');assert.equal(response.content.purchaseSteps.length,6);assert.equal(response.content.purchaseInfoVisible,true);assert.equal(response.content.bannerCornerStyle,'rounded');assert.equal(response.content.privacyLastUpdated,'22 نوفمبر 2026');assert.match(response.content.privacyHtml,/سياسة الخصوصية/);assert.deepEqual(Object.keys(response),['content']);assert.equal((await db.doc('siteContent/main').get()).exists,false);assert.equal((await call('getAdminSiteContent',player)).error.status,'PERMISSION_DENIED');assert.equal((await call('updateSiteContent',player,update())).error.status,'PERMISSION_DENIED');});
 test('Arabic content, section order, banners, banner corners, privacy date and links persist',async()=>{const input=update({name:'لعبون اختبار',sections:[...initial.content.sections].reverse(),bannerCornerStyle:'square',privacyLastUpdated:'١ ديسمبر ٢٠٢٦',banners:[{title:'بنر محلي',text:'نص عربي',imageUrl:'https://example.test/image.png',href:'https://example.test/offer',buttonText:'اعرف المزيد',buttonVisible:true}],supportLinks:[{label:'الدعم',url:'https://example.test/support'}],faq:[{question:'كيف أفعّل؟',answer:'من صفحة التفعيل.'}]});const saved=await call('updateSiteContent',manager,input);assert.equal(saved.result.revision,1);assert.deepEqual((await call('getPublicSiteContent')).result.content,input.content);const data=(await db.doc('siteContent/main').get()).data();assert.equal(data.updatedBy,manager.localId);assert.equal((await db.doc(`adminRoles/${manager.localId}`).get()).data().permissions[0],'site.manage');const rounded=await call('updateSiteContent',manager,{content:{...saved.result.content,bannerCornerStyle:'rounded'},expectedRevision:1,operationId:randomUUID()});assert.equal(rounded.result.content.bannerCornerStyle,'rounded');});
 test('unsafe URLs, schema overrides and invalid visibility fail',async()=>{for(const patch of [{logoUrl:'javascript:alert(1)'},{heroImageUrl:'javascript:alert(1)'},{heroImageVisible:'yes'},{purchaseInfoVisible:'yes'},{bannerCornerStyle:'pill'},{privacyLastUpdated:3},{storeUrl:'https://u:p@example.test'},{projectId:'untrusted'},{sections:['games','games','purchase','faq','banners']},{featuredGameIds:['unregistered']},{banners:Array(7).fill({title:'x',text:'',imageUrl:null,href:null})},{heroTitle:3},{hiddenSections:['unknown']},{hiddenSections:['hero','hero']},{banners:[{title:'',text:'',imageUrl:null,href:null,hidden:'yes'}]}])assert.equal((await call('updateSiteContent',manager,update(patch))).error?.status,'INVALID_ARGUMENT',JSON.stringify(patch));});
 test('welcome image settings persist for the public site and can be hidden',async()=>{const patch={heroImageUrl:'https://example.test/hero.webp',heroImageVisible:false};const saved=await call('updateSiteContent',manager,update(patch));assert.ok(saved.result,JSON.stringify(saved));assert.equal(saved.result.content.heroImageUrl,patch.heroImageUrl);assert.equal(saved.result.content.heroImageVisible,false);assert.equal((await call('getPublicSiteContent')).result.content.heroImageVisible,false);});
 test('all display texts are optional and hiding/reordering retains entry content',async()=>{
  const patch=Object.fromEntries(['name','tagline','heroEyebrow','heroTitle','heroDescription','heroButton','aboutTitle','aboutText','purchaseText','footerText'].map(key=>[key,'']));
  Object.assign(patch,{sections:[...initial.content.sections].reverse(),hiddenSections:['hero','games','about','footer'],banners:[{title:'',text:'نص مخفي محفوظ',imageUrl:null,href:null,hidden:true}],faq:[{question:'',answer:'',hidden:true}],supportLinks:[{label:'',url:'https://example.test/support',hidden:true}]});
  const saved=await call('updateSiteContent',manager,update(patch));assert.ok(saved.result,JSON.stringify(saved));const publicContent=(await call('getPublicSiteContent')).result.content;
  assert.deepEqual(publicContent,{...saved.result.content,aboutTitle:'',aboutText:'',heroImageVisible:false,heroImageUrl:null,banners:[],faq:[],supportLinks:[]});
  const administrative=(await call('getAdminSiteContent',manager)).result.content;
  assert.deepEqual(administrative,saved.result.content,'Hidden entries remain available to the administrator');
  assert.equal(administrative.banners[0].text,'نص مخفي محفوظ');
  const shown=await call('updateSiteContent',manager,{content:{...saved.result.content,hiddenSections:[],banners:saved.result.content.banners.map(b=>({...b,hidden:false}))},expectedRevision:1,operationId:randomUUID()});assert.equal(shown.result.content.banners[0].text,'نص مخفي محفوظ');
 });
 test('legacy content gains welcome ordering and default visibility without being overwritten',async()=>{
  const legacy={...initial.content,sections:initial.content.sections.filter(s=>s!=='hero'&&s!=='about')};delete legacy.hiddenSections;delete legacy.heroImageUrl;delete legacy.heroImageVisible;await db.doc('siteContent/main').set({content:legacy,revision:4});
  const value=(await call('getAdminSiteContent',manager)).result;assert.deepEqual(value.content.sections,['hero','about',...legacy.sections]);assert.deepEqual(value.content.hiddenSections,[]);assert.equal(value.content.heroImageUrl,null);assert.equal(value.content.heroImageVisible,true);assert.equal(value.revision,4);assert.equal((await db.doc('siteContent/main').get()).data().content.hiddenSections,undefined);
 });
 test('idempotency and concurrency prevent duplicate audits and lost content',async()=>{const input=update({heroTitle:'عنوان واحد'});const first=await call('updateSiteContent',manager,input);assert.deepEqual(await call('updateSiteContent',manager,input),first);assert.equal((await call('updateSiteContent',manager,{...input,content:{...input.content,heroTitle:'آخر'}})).error.status,'ALREADY_EXISTS');const audit=await db.collection('auditLogs').where('actorUid','==',manager.localId).get();assert.equal(audit.docs.filter(doc=>doc.data().action==='site.content.updated').length,1);const results=await Promise.all(['أ','ب'].map(heroTitle=>call('updateSiteContent',manager,update({heroTitle},{expectedRevision:1}))));assert.equal(results.filter(r=>r.result).length,1);assert.equal(results.filter(r=>r.error?.status==='FAILED_PRECONDITION').length,1);});
 test('placeholder social links publish without a destination and can later become real links',async()=>{
  const first=await call('updateSiteContent',manager,update({supportLinks:[{label:'واتساب',url:null},{label:'إنستقرام',url:null},{label:'تيك توك',url:null}]}));assert.ok(first.result,JSON.stringify(first));assert.deepEqual((await call('getPublicSiteContent')).result.content.supportLinks,first.result.content.supportLinks);
  const next=await call('updateSiteContent',manager,{content:{...first.result.content,supportLinks:[{label:'واتساب',url:'https://wa.me/966500000000'}]},expectedRevision:1,operationId:randomUUID()});assert.equal(next.result.content.supportLinks[0].url,'https://wa.me/966500000000');
  assert.equal((await call('updateSiteContent',manager,{content:{...next.result.content,supportLinks:[{label:'واتساب',url:'javascript:alert(1)'}]},expectedRevision:2,operationId:randomUUID()})).error.status,'INVALID_ARGUMENT');
 });
 test('six-section saved layouts retain order and add the about section after welcome',async()=>{
  const legacy={...initial.content,sections:['games','hero','faq','purchase','featured','banners']};await db.doc('siteContent/main').set({content:legacy,revision:2});const value=(await call('getPublicSiteContent')).result.content;assert.deepEqual(value.sections,['games','hero','about','faq','purchase','featured','banners']);
 });
 test('retiring a featured game leaves the site accessible and keeps administrative content editable',async()=>{await db.doc('siteContent/main').set({content:{...initial.content,featuredGameIds:['retired-game']},revision:1});const publicSite=(await call('getPublicSiteContent')).result;assert.equal(publicSite.content.name,'لعبون');assert.deepEqual(publicSite.content.featuredGameIds,[]);const adminSite=(await call('getAdminSiteContent',manager)).result;assert.deepEqual(adminSite.content.featuredGameIds,['retired-game']);assert.ok((await call('updateSiteContent',manager,update({featuredGameIds:[]},{expectedRevision:1}))).result);});
 test('revoking permission or the application session blocks save immediately',async()=>{const input=update();await db.doc(`adminRoles/${manager.localId}`).update({active:false});assert.equal((await call('updateSiteContent',manager,input)).error.status,'PERMISSION_DENIED');await db.doc(`adminRoles/${manager.localId}`).update({active:true});await db.doc(`accountSessions/${manager.localId}`).update({revoked:true});assert.equal((await call('getAdminSiteContent',manager)).error.status,'UNAUTHENTICATED');});
 test('sand and all six original site/loading logos round-trip independently without altering other content',async()=>{
  const variants=['primary-color','horizontal-color','compactdie-color','primary-monoteal','primary-reverse','horizontal-monoivory'];let current=initial;
  for(const variant of variants){const content={...current.content,theme:{...current.content.theme,background:'#D9C39A'},logoUrl:'/brand/2026/logos/logo-'+variant+'.svg',loadingLogo:{mode:'official',variant,url:null}};const response=await call('updateSiteContent',manager,{content,expectedRevision:current.revision,operationId:randomUUID()});assert.ok(response.result,JSON.stringify(response));current=response.result;assert.deepEqual((await call('getPublicSiteContent')).result.content,content);assert.deepEqual((await call('getAdminSiteContent',manager)).result.content,content);}
  const custom={mode:'custom',variant:null,url:'https://example.test/custom-loading.png'};current=(await call('updateSiteContent',manager,{content:{...current.content,loadingLogo:custom},expectedRevision:current.revision,operationId:randomUUID()})).result;assert.deepEqual(current.content.loadingLogo,custom);
  const legacyInput={...current.content};delete legacyInput.loadingLogo;current=(await call('updateSiteContent',manager,{content:legacyInput,expectedRevision:current.revision,operationId:randomUUID()})).result;assert.deepEqual(current.content.loadingLogo,custom,'A save from an older client preserves the newer independent loading setting');
  current=(await call('updateSiteContent',manager,{content:{...current.content,loadingLogo:{mode:'auto',variant:null,url:null}},expectedRevision:current.revision,operationId:randomUUID()})).result;assert.equal(current.content.loadingLogo.mode,'auto');
 });
 test('malformed loading settings remain rejected through the authenticated save endpoint',async()=>{for(const loadingLogo of [{mode:'official',variant:'invented',url:null},{mode:'custom',variant:null,url:'javascript:alert(1)'},{mode:'auto',variant:null,url:null,unexpected:true}])assert.equal((await call('updateSiteContent',manager,update({loadingLogo}))).error?.status,'INVALID_ARGUMENT');});

 test('independent header colors and six logos persist through authenticated save and reload',async()=>{
  const colors=['#123B3A','#F3EDE1','#F27A5E','#D9F36A','#D9C39A'],variants=['primary-color','horizontal-color','compactdie-color','primary-monoteal','primary-reverse','horizontal-monoivory'];let current=initial;
  for(const background of colors)for(const header of [null,...colors]){
   const editor=await user();await db.doc('adminRoles/'+editor.localId).set({role:'admin',active:true,permissions:['site.manage'],gameIds:[],revision:1});
   for(const variant of variants){
   const theme={...current.content.theme,background,roles:{...current.content.theme.roles,headerBackground:header?{mode:'manual',color:header}:{mode:'auto',color:null}}};
   const logoUrl='/brand/2026/logos/logo-'+variant+'.svg';
   const saved=await call('updateSiteContent',editor,{content:{...current.content,theme,logoUrl},expectedRevision:current.revision,operationId:randomUUID()});assert.ok(saved.result,JSON.stringify(saved));current=saved.result;
   const publicRead=(await call('getPublicSiteContent')).result.content;assert.deepEqual(publicRead.theme,theme);assert.equal(publicRead.logoUrl,logoUrl);
  }}
  assert.deepEqual((await call('getAdminSiteContent',manager)).result,current);
 });

 test('all original loading symbols and auto round-trip without altering independent header or logo settings',async()=>{
  let current=initial;
  for(const background of ['#123B3A','#F3EDE1','#F27A5E','#D9F36A','#D9C39A']){
   const editor=await user();await db.doc('adminRoles/'+editor.localId).set({role:'admin',active:true,permissions:['site.manage'],gameIds:[],revision:1});
   for(const id of ['color','reverse','monoteal','monoivory','monoblack',null]){
    const loadingLogo=id?{mode:'custom',variant:null,url:'https://laboon-dev-dmm-2026.web.app/brand/2026/logos/logo-compactdie-'+id+'.svg'}:{mode:'auto',variant:null,url:null};
    const content={...current.content,theme:{...current.content.theme,background,roles:{...current.content.theme.roles,headerBackground:{mode:'manual',color:'#D9F36A'}}},logoUrl:'/brand/2026/logos/logo-primary-reverse.svg',loadingLogo};
    const saved=await call('updateSiteContent',editor,{content,expectedRevision:current.revision,operationId:randomUUID()});assert.ok(saved.result,JSON.stringify(saved));current=saved.result;
    assert.deepEqual((await call('getPublicSiteContent')).result.content,content);assert.deepEqual((await call('getAdminSiteContent',editor)).result.content,content);
   }
  }
 });

});
