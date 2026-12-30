import {diagnostic,isTransient,safeError} from '../diagnostics';
import {setSessionVerified} from '../transport/session-verification.mjs';
import {timed,recordMetric} from '../performance';
import {createSingleFlight} from '../transport/single-flight.mjs';
import { environment, getFirebase, getIdentityFirebase, type AuthCredential, type FirebaseError } from '../firebase';
import type { AccountProfile } from '../../shared-types';
type Services=Awaited<ReturnType<typeof getIdentityFirebase>>;
type FirebaseUser=NonNullable<Services['auth']['currentUser']>;
type Provider='google'|'apple';
type StoredSession={uid:string;secret:string;version:string;expiresAt:number};
export type AuthState={status:'loading'|'guest'|'authenticated'|'revoked'|'error';account:AccountProfile|null;message?:string;verificationPending?:boolean};
const key=`laboon:${environment.projectId}:session`;
export function authError(error: unknown): string {
  const code=typeof error==='object' && error && 'code' in error?String(error.code):'';
  const messages:Record<string,string>={
    'auth/invalid-credential':'بيانات الدخول غير صحيحة.','auth/wrong-password':'بيانات الدخول غير صحيحة.','auth/user-not-found':'بيانات الدخول غير صحيحة.',
    'auth/email-already-in-use':'البريد مستخدم. سجّل الدخول بالطريقة المرتبطة بحسابك.','auth/weak-password':'اختر كلمة مرور أقوى.',
    'auth/operation-not-allowed':'طريقة الدخول غير مفعلة حاليًا.','auth/unauthorized-domain':'نطاق الموقع يحتاج اعتمادًا في إعدادات تسجيل الدخول.',
    'auth/popup-closed-by-user':'أُغلقت نافذة الدخول قبل إكمال العملية.','auth/popup-blocked':'اسمح بنافذة تسجيل الدخول المنبثقة ثم حاول مجددًا.',
    'auth/account-exists-with-different-credential':'هذا البريد مرتبط بحساب قائم. أدخل كلمة مرور ذلك الحساب لربط Google به.',
    'auth/credential-already-in-use':'هذه الطريقة مرتبطة بحساب آخر. لن تُدمج الحسابات تلقائيًا.',
    'auth/provider-already-linked':'هذه الطريقة مرتبطة بالحساب بالفعل.','auth/requires-recent-login':'أعد التحقق من ملكية الحساب بتسجيل الدخول مجددًا.',
    'auth/too-many-requests':'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.','auth/network-request-failed':'تعذّر الاتصال. تحقق من الشبكة ثم حاول مجددًا.',
    'functions/unauthenticated':'الجلسة غير فعالة أو انتهت. سجّل الدخول مجددًا.','functions/permission-denied':'تعذّر اعتماد الحساب أو إثبات سلامة الطلب. راجع الدعم.',
    'functions/resource-exhausted':'طلبات كثيرة. انتظر دقيقة ثم حاول مجددًا.','functions/unavailable':'الخدمة غير متاحة الآن. حاول لاحقًا.',
    'functions/internal':'تعذّر إكمال الطلب الآن. حاول لاحقًا.','functions/deadline-exceeded':'استغرق رفع الصورة وقتًا طويلًا. تحقق من الاتصال وحاول مجددًا.',
    'storage/unauthorized':'لا تسمح صلاحيات Firebase Storage بهذا الرفع. راجع صلاحية المدير وإعدادات الخادم.','storage/bucket-not-found':'حاوية Firebase Storage غير موجودة أو غير مربوطة بالمشروع.',
  };
  if(code.startsWith('appCheck/'))return 'فشل التحقق الآمن App Check. تحقق من إعداد النطاق ومفتاح reCAPTCHA ثم أعد تحميل الصفحة.';
  if(messages[code])return messages[code];
  if(['functions/failed-precondition','functions/invalid-argument','functions/already-exists','functions/not-found'].includes(code)&&error instanceof Error)return error.message.replace(/\s*\[\d{3}\]\s*$/,'');
  if(error instanceof Error && code==='')return error.message;
  return 'تعذّر إكمال العملية. حاول مجددًا.';
}
function stored():StoredSession|null {
  try{const s=JSON.parse(localStorage.getItem(key)||'null');return s&&typeof s.uid==='string'&&/^[a-f0-9]{64}$/.test(s.secret)&&typeof s.version==='string'&&Number.isFinite(s.expiresAt)?s:null;}catch{return null;}
}
function secret(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');}
function validatePassword(value:string){if(value.length<12||value.length>128)throw Error('استخدم كلمة مرور من 12 إلى 128 حرفًا.');}
class AuthController {
  state:AuthState={status:'loading',account:null};
  private listeners=new Set<(state:AuthState)=>void>();
  private started=false;
  private mutating=false;
  private revision=0;
  private stopSignal:(()=>void)|undefined;
  private expiry:ReturnType<typeof setTimeout>|undefined;
  private recoveryTimer:ReturnType<typeof setTimeout>|undefined;
  private recoveryFailures=0;
  private recoveryInFlight=false;
  private readonlyReads=createSingleFlight();
  private linkingProof:{uid:string;at:number}|null=null;
  private pendingGoogle:{credential:AuthCredential;email:string}|null=null;
  subscribe=(listener:(state:AuthState)=>void)=>{this.listeners.add(listener);listener(this.state);return()=>{this.listeners.delete(listener);};};
  private publish(state:AuthState){setSessionVerified('session',state.status==='guest'||(state.status==='authenticated'&&!state.verificationPending));this.state=state;this.listeners.forEach(fn=>fn(state));}
  private stop(){this.revision++;this.stopSignal?.();this.stopSignal=undefined;if(this.expiry)clearTimeout(this.expiry);if(this.recoveryTimer)clearTimeout(this.recoveryTimer);this.recoveryTimer=undefined;}
  async start(){
    if(this.started)return;this.started=true;
    if(!environment.accountsEnabled){this.publish({status:'guest',account:null});return;}
    try{
      const {auth,authApi}=await getIdentityFirebase();
      authApi.onAuthStateChanged(auth,()=>{if(!this.mutating)void this.hydrate();});
      window.addEventListener('storage',event=>{if(event.key===key&&!this.mutating)void this.hydrate();});
      const wake=()=>{if(!document.hidden)void this.recover();};
      window.addEventListener('online',wake);window.addEventListener('pageshow',wake);document.addEventListener('visibilitychange',wake);document.addEventListener('resume',wake);
    }catch(error){this.publish({status:'error',account:null,message:authError(error)});}
  }
  private async call<T>(name:string,data:unknown):Promise<T>{const run=()=>timed('api.'+name,async()=>{const s=await getIdentityFirebase();await s.ensureAppCheck();return(await s.functionsApi.httpsCallable<unknown,T>(s.functions,name,/^(get|list)/.test(name)?{timeout:24000}:undefined)(data)).data;});return /^(get|list)/.test(name)?this.readonlyReads(name+':'+JSON.stringify(data),run):run();}
  async request<T>(name:string,data:Record<string,unknown>={}):Promise<T>{
    const session=stored();
    if(this.state.status!=='authenticated'||this.state.verificationPending||!session||session.uid!==this.state.account?.uid)throw Error('سجّل الدخول بجلسة فعالة أولًا.');
    return this.call<T>(name,{...data,sessionSecret:session.secret});
  }
  async openLocalAddadha(scope:'play'|'admin',signal:AbortSignal):Promise<void>{
    if(!environment.emulators||environment.projectId!=='demo-laboon-local')throw Error('تجربة عدّدها متاحة محليًا.');
    const session=stored();
    if(this.state.status!=='authenticated'||this.state.verificationPending||!session||session.uid!==this.state.account?.uid)throw Error('سجّل الدخول بجلسة فعالة أولًا.');
    const {auth}=await getIdentityFirebase();
    const user=auth.currentUser;
    if(!user||user.uid!==session.uid)throw Error('سجّل الدخول بجلسة فعالة أولًا.');
    const idToken=await user.getIdToken();
    const path=scope==='admin'?'/__addadha/admin/session':'/__addadha/session';
    const response=await fetch(path,{method:'POST',headers:{Authorization:`Bearer ${idToken}`,'X-Laboon-Session':session.secret},signal});
    const result=await response.json().catch(()=>null);
    if(!response.ok||result?.ok!==true)throw Error(result?.error||'تعذّر فتح عدّدها.');
  }
  async addadhaDevelopmentHeaders():Promise<Record<string,string>>{
    if(environment.projectId!=='laboon-dev-dmm-2026'||environment.emulators)throw Error('هذه ليست بيئة عدّدها التطويرية.');
    const session=stored();
    if(this.state.status!=='authenticated'||this.state.verificationPending||!session||session.uid!==this.state.account?.uid)throw Error('سجّل الدخول بجلسة فعالة أولًا.');
    const services=await getIdentityFirebase();
    const user=services.auth.currentUser;
    if(!user||user.uid!==session.uid)throw Error('سجّل الدخول بجلسة فعالة أولًا.');
    const [token,appCheck]=await Promise.all([user.getIdToken(),services.getAppCheckToken()]);
    if(!appCheck)throw Error('تعذّر اعتماد الطلب في لعبون.');
    return {Authorization:`Bearer ${token}`,'X-Laboon-Session':session.secret,'X-Firebase-AppCheck':appCheck.token};
  }
  async requestWithProgress<T>(name:string,data:Record<string,unknown>,onProgress:(percent:number)=>void):Promise<T>{
    const session=stored();
    if(this.state.status!=='authenticated'||this.state.verificationPending||!session||session.uid!==this.state.account?.uid)throw Error('سجّل الدخول بجلسة فعالة أولًا.');
    if(environment.emulators){onProgress(0);const value=await this.request<T>(name,data);onProgress(100);return value;}
    const services=await getFirebase(),user=services.auth.currentUser;
    if(!user||user.uid!==session.uid)throw Error('الجلسة غير فعالة. سجّل الدخول مجددًا.');
    if(!services.appCheck)throw Error('تعذر تهيئة التحقق الآمن من الطلب. أعد تحميل الصفحة ثم حاول مجددًا.');
    const [appCheckValue,idToken]=await Promise.all([services.getAppCheckToken(),user.getIdToken()]);
    if(!appCheckValue)throw Error('تعذر تهيئة التحقق الآمن من الطلب. أعد تحميل الصفحة ثم حاول مجددًا.');
    const appCheckToken=appCheckValue.token;
    const body=JSON.stringify({data:{...data,sessionSecret:session.secret}});
    const endpoint=`https://${environment.functionsRegion}-${environment.projectId}.cloudfunctions.net/${encodeURIComponent(name)}`;
    onProgress(0);
    return new Promise<T>((resolve,reject)=>{
      const xhr=new XMLHttpRequest();xhr.open('POST',endpoint);xhr.timeout=120_000;xhr.setRequestHeader('Content-Type','application/json');xhr.setRequestHeader('Authorization',`Bearer ${idToken}`);xhr.setRequestHeader('X-Firebase-AppCheck',appCheckToken);
      xhr.upload.onprogress=event=>{if(event.lengthComputable&&event.total>0)onProgress(Math.min(95,Math.floor(event.loaded/event.total*95)));};
      xhr.onerror=()=>reject(Object.assign(new Error('تعذر إرسال الصورة. تحقق من الاتصال وإعدادات App Check ثم أعد المحاولة.'),{code:'functions/unavailable'}));
      xhr.ontimeout=()=>reject(Object.assign(new Error('استغرق رفع الصورة وقتًا طويلًا. تحقق من الاتصال وحاول مجددًا.'),{code:'functions/deadline-exceeded'}));
      xhr.onload=()=>{let response:{result?:T;error?:{status?:string;message?:string}};try{response=JSON.parse(xhr.responseText) as typeof response;}catch{reject(Object.assign(new Error('استجاب الخادم ببيانات غير مفهومة. أعد المحاولة.'),{code:'functions/internal'}));return;}if(xhr.status<200||xhr.status>=300||response.error){const status=response.error?.status?.toLowerCase().replaceAll('_','-')||'internal';reject(Object.assign(new Error(response.error?.message||'تعذر إكمال رفع الصورة.'),{code:`functions/${status}`}));return;}if(!Object.hasOwn(response,'result')){reject(Object.assign(new Error('لم يصل تأكيد حفظ الصورة من الخادم.'),{code:'functions/internal'}));return;}onProgress(100);resolve(response.result as T);};
      xhr.send(body);
    });
  }
  private armExpiry(session:StoredSession,version:number){
    this.expiry=setTimeout(()=>{if(version===this.revision){this.stop();diagnostic('session-revoked',{operation:'session'});this.publish({status:'revoked',account:null,message:'انتهت مدة الجلسة. سجّل الدخول مجددًا.'});}},Math.max(0,session.expiresAt-Date.now()));
  }
  private retryVerification(error:unknown){
    const session=stored(),account=this.state.account;
    this.stop();
    if(!session||session.expiresAt<=Date.now()){this.publish({status:'revoked',account:null,message:'انتهت مدة الجلسة. سجّل الدخول مجددًا.'});return;}
    const version=this.revision;
    diagnostic('session-pending',{operation:'session',...safeError(error)});
    this.publish({status:account?'authenticated':'error',account,verificationPending:true,message:'جارٍ استعادة التحقق من الجلسة…'});
    this.armExpiry(session,version);
    const delay=Math.round(Math.min(30000,1000*2**Math.min(this.recoveryFailures++,5))*(.8+.4*Math.random()));
    this.recoveryTimer=setTimeout(()=>{this.recoveryTimer=undefined;void this.recover();},delay);
  }
  private async recover(){
    if(this.mutating||this.recoveryInFlight||!this.state.verificationPending)return;
    if(!navigator.onLine){this.retryVerification({code:'unavailable'});return;}
    this.recoveryInFlight=true;try{await this.hydrate();}finally{this.recoveryInFlight=false;}
  }
  private async hydrate(){
    this.stop();const version=this.revision,pending=this.state.verificationPending;
    try{
      const identity=await getIdentityFirebase(),user=identity.auth.currentUser,session=stored();
      if(version!==this.revision)return;
      if(!user||!session||session.uid!==user.uid){this.publish({status:'guest',account:null});return;}
      if(session.expiresAt<=Date.now()){this.publish({status:'revoked',account:null,message:'انتهت مدة الجلسة. سجّل الدخول مجددًا.'});return;}
      if(this.state.account&&this.state.account.uid!==user.uid)this.publish({status:'loading',account:null});
      this.armExpiry(session,version);
      this.recoveryTimer=setTimeout(()=>{if(version===this.revision)this.retryVerification({code:'deadline-exceeded'});},10000);
      const [services,account]=await Promise.all([getFirebase(),this.call<AccountProfile>('getAccount',{sessionSecret:session.secret})]);
      if(version!==this.revision)return;
      this.publish({status:'authenticated',account,verificationPending:pending||undefined});
      this.stopSignal=services.firestoreApi.onSnapshot(services.firestoreApi.doc(services.db,'sessionSignals',user.uid),{includeMetadataChanges:true},snapshot=>{
        if(version!==this.revision||snapshot.metadata.fromCache)return;
        const signal=snapshot.data();
        if(signal&&(signal.revoked||signal.version!==session.version)){
          this.stop();diagnostic('session-revoked',{operation:'session'});
          this.publish({status:'revoked',account:null,message:signal.reason==='account-disabled'?'تم إيقاف وصول حسابك إلى المنصة. تواصل مع الدعم.':'انتهت جلستك لأن الحساب سُجّل دخوله من مكان آخر، أو أُغلقت الجلسة.'});return;
        }
        if(this.recoveryTimer)clearTimeout(this.recoveryTimer);this.recoveryTimer=undefined;this.recoveryFailures=0;
        this.publish({status:'authenticated',account});diagnostic('session-live',{operation:'session'});
      },error=>{if(version===this.revision)this.retryVerification(error);});
    }catch(error){
      if(version!==this.revision)return;
      if(isTransient(error))this.retryVerification(error);
      else{this.stop();diagnostic('session-revoked',{operation:'session',...safeError(error)});this.publish({status:'revoked',account:null,message:authError(error)});}
    }
  }
  private async login(action:(s:Services)=>Promise<FirebaseUser>){
    if(!environment.accountsEnabled)throw Error('خدمة الحسابات غير متاحة حاليًا.');
    if(this.mutating)throw Error('انتظر اكتمال العملية الحالية.');
    const loginStarted=performance.now();let loginSucceeded=false;
    this.mutating=true;this.stop();this.publish({status:'loading',account:null});
    try{
      const s=await getIdentityFirebase();await s.ensureAppCheck();const user=await action(s);
      const sessionSecret=secret();const operationId=crypto.randomUUID();
      const result=await this.call<{version:string;expiresAt:number}>('startAccountSession',{secret:sessionSecret,operationId});
      localStorage.setItem(key,JSON.stringify({uid:user.uid,secret:sessionSecret,...result} satisfies StoredSession));
      await this.hydrate();
      if(this.state.status!=='authenticated')throw Error(this.state.message||'تعذّر اعتماد الجلسة.');
      loginSucceeded=true;
    }catch(error){this.publish({status:'guest',account:null,message:error instanceof GoogleAccountCollision?undefined:authError(error)});throw error;}
    finally{this.mutating=false;recordMetric("auth.login",performance.now()-loginStarted,loginSucceeded);}
  }
  loginEmail(email:string,password:string){return this.login(async s=>(await s.authApi.signInWithEmailAndPassword(s.auth,email.trim(),password)).user);}
  async register(email:string,password:string,name:string){
    validatePassword(password);if(name.trim().length<2||name.trim().length>80)throw Error('استخدم اسمًا من حرفين إلى 80 حرفًا.');
    return this.login(async s=>{
      const {user}=await s.authApi.createUserWithEmailAndPassword(s.auth,email.trim(),password);
      await s.authApi.updateProfile(user,{displayName:name.trim()});
      return user;
    });
  }
  private async provider(provider:Provider){
    if(!environment.providers?.[provider])throw Error('طريقة الدخول غير متاحة حاليًا.');
    const {authApi}=await getFirebase();
    if(provider==='google'){const p=new authApi.GoogleAuthProvider();p.addScope('email');p.addScope('profile');p.setCustomParameters({prompt:'select_account'});return p;}
    const p=new authApi.OAuthProvider('apple.com');p.addScope('email');p.addScope('name');p.setCustomParameters({locale:'ar'});return p;
  }
  async loginProvider(provider:Provider){
    const p=await this.provider(provider);
    try{return await this.login(async s=>{
      const result=await s.authApi.signInWithPopup(s.auth,p);
      const profile=s.authApi.getAdditionalUserInfo(result)?.profile;
      const name=profile?.name;
      const candidate=typeof name==='string'?name:typeof name==='object'&&name?[('firstName' in name?name.firstName:''),('lastName' in name?name.lastName:'')].filter(value=>typeof value==='string').join(' '):'';
      if(!result.user.displayName&&candidate.trim())await s.authApi.updateProfile(result.user,{displayName:candidate.trim().slice(0,80)});
      return result.user;
    });}catch(error){
      const code=(error as {code?:string})?.code;
      if(provider==='google'&&code==='auth/account-exists-with-different-credential'){
        const s=await getFirebase();
        const credential=s.authApi.GoogleAuthProvider.credentialFromError(error as FirebaseError);
        const email=(error as {customData?:{email?:string}})?.customData?.email;
        if(credential&&email){this.pendingGoogle={credential,email};throw new GoogleAccountCollision(email);}
      }
      throw error;
    }
  }
  get pendingGoogleEmail(){return this.pendingGoogle?.email||null;}
  async completeGoogleAccountLink(password:string){
    const pending=this.pendingGoogle;if(!pending)throw Error('انتهت خطوة ربط Google. ابدأ تسجيل الدخول من جديد.');
    try{return await this.login(async s=>{
      const user=(await s.authApi.signInWithEmailAndPassword(s.auth,pending.email,password)).user;
      try{await s.authApi.linkWithCredential(user,pending.credential);}
      catch(error){await s.authApi.signOut(s.auth);throw error;}
      this.pendingGoogle=null;
      return user;
    });}catch(error){if((error as {code?:string})?.code==='auth/credential-already-in-use')this.pendingGoogle=null;throw error;}
  }
  async resetPassword(email:string){
    if(!environment.accountsEnabled)throw Error('خدمة الحسابات غير متاحة حاليًا.');
    const s=await getFirebase();
    try{await s.authApi.sendPasswordResetEmail(s.auth,email.trim());}catch(error){if((error as {code?:string}).code!=='auth/user-not-found')throw error;}
  }
  async refreshAccount(){const s=await getFirebase();await s.auth.currentUser?.reload();await s.auth.currentUser?.getIdToken(true);await this.hydrate();}
  private async reauthenticate(password?:string){
    const s=await getFirebase();const user=s.auth.currentUser;if(!user)throw Error('سجّل الدخول أولًا.');
    if(user.providerData.some(p=>p.providerId==='password')){
      if(!password||!user.email)throw Error('أدخل كلمة مرور حسابك الحالي لإثبات الملكية.');
      await s.authApi.reauthenticateWithCredential(user,s.authApi.EmailAuthProvider.credential(user.email,password));
    }else{
      const existing=user.providerData.find(p=>p.providerId==='google.com'||p.providerId==='apple.com');
      if(!existing)throw Error('لا توجد طريقة تحقق مدعومة لهذا الحساب.');
      await s.authApi.reauthenticateWithPopup(user,await this.provider(existing.providerId==='google.com'?'google':'apple'));
    }
    return user;
  }
  async verifyLinkOwnership(currentPassword?:string){
    const user=await this.reauthenticate(currentPassword);
    const session=stored();if(!session)throw Error('الجلسة غير فعالة.');await this.call('getAccount',{sessionSecret:session.secret});
    this.linkingProof={uid:user.uid,at:Date.now()};
  }
  private async verifiedUser(){
    const s=await getFirebase();const user=s.auth.currentUser;
    if(!user||!this.linkingProof||this.linkingProof.uid!==user.uid||Date.now()-this.linkingProof.at>300000)throw Error('أعد التحقق من ملكية الحساب قبل الربط.');
    return user;
  }
  async linkProvider(provider:Provider){
    const s=await getFirebase();const user=await this.verifiedUser();const uid=user.uid;
    await s.authApi.linkWithPopup(user,await this.provider(provider));
    this.linkingProof=null;
    if(s.auth.currentUser?.uid!==uid)throw Error('تعذّر تأكيد معرف الحساب.');await this.refreshAccount();
  }
  async linkPassword(password:string){
    validatePassword(password);const s=await getFirebase();const user=await this.verifiedUser();
    if(!user.email)throw Error('يحتاج الحساب إلى بريد مثبت قبل ربط كلمة مرور.');
    await s.authApi.linkWithCredential(user,s.authApi.EmailAuthProvider.credential(user.email,password));this.linkingProof=null;await this.refreshAccount();
  }
  async logout(){
    this.mutating=true;this.stop();let failure:unknown;
    const s=await getFirebase();const session=stored();
    try{if(session)await this.call('endAccountSession',{sessionSecret:session.secret});}catch(error){failure=error;}
    finally{localStorage.removeItem(key);await s.authApi.signOut(s.auth);this.publish({status:'guest',account:null,message:failure?'تم الخروج من المتصفح. لم يُؤكّد إغلاق الجلسة على الخادم بسبب تعذّر الطلب.':undefined});this.mutating=false;}
  }
}
export class GoogleAccountCollision extends Error {
  constructor(readonly email:string){super('GoogleAccountCollision');this.name='GoogleAccountCollision';}
}
export const authController=new AuthController();

