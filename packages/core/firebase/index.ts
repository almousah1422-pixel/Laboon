import type {EnvironmentConfig} from '../../shared-types';
export type AuthCredential=import('firebase/auth').AuthCredential;
export type FirebaseError=import('firebase/app').FirebaseError;
declare const __LABOON_CONFIG__:EnvironmentConfig;
export const environment=Object.freeze(__LABOON_CONFIG__);
async function createIdentityServices(appName?:string){
 const config=environment;if(config.environment==='local'&&(!config.emulators||config.projectId!=='demo-laboon-local'))throw Error('إعداد محلي غير آمن');
 const [{initializeApp,getApps},authApi,functionsApi]=await Promise.all([import('firebase/app'),import('firebase/auth'),import('firebase/functions')]);
 const name=appName||'[DEFAULT]',app=getApps().find(a=>a.name===name)||(appName?initializeApp(config.firebase,appName):initializeApp(config.firebase));
 let appCheck:import('firebase/app-check').AppCheck|undefined;
 let appCheckReady:Promise<import('firebase/app-check').AppCheck|null>|undefined;
 const ensureAppCheck=()=>appCheckReady??= (async()=>{if(config.emulators||!config.appCheckSiteKey)return null;const {initializeAppCheck,ReCaptchaEnterpriseProvider}=await import('firebase/app-check');appCheck=initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(config.appCheckSiteKey),isTokenAutoRefreshEnabled:true});return appCheck;})();
 const auth=authApi.getAuth(app);auth.languageCode='ar';const functions=functionsApi.getFunctions(app,config.functionsRegion);
 if(config.emulators){authApi.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});functionsApi.connectFunctionsEmulator(functions,'127.0.0.1',config.localFunctionsPort??5001);}
 const getAppCheckToken=async()=>{await ensureAppCheck();return appCheck?(await import('firebase/app-check')).getToken(appCheck):null;};
 return {app,auth,functions,authApi,functionsApi,get appCheck(){return appCheck;},ensureAppCheck,getAppCheckToken};
}
// Public visitors need identity, but do not need Firestore/Storage room clients.
export const getIdentityFirebase=(()=>{let services:ReturnType<typeof createIdentityServices>|undefined;return()=>services??=createIdentityServices();})();
async function createServices(appName?:string){
 const identity=appName?await createIdentityServices(appName):await getIdentityFirebase();
 const [firestoreApi]=await Promise.all([import('firebase/firestore'),identity.ensureAppCheck()]);
 const db=firestoreApi.getFirestore(identity.app);
 if(environment.emulators){firestoreApi.connectFirestoreEmulator(db,'127.0.0.1',8080);}
 return {...identity,db,firestoreApi};
}
export const getFirebase=(()=>{let services:ReturnType<typeof createServices>|undefined;return()=>services??=createServices();})();
export const getGuestFirebase=(()=>{let services:ReturnType<typeof createServices>|undefined;return()=>services??=createServices('al-taghia-guest');})();
