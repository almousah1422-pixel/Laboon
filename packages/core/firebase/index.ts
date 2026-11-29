import type { EnvironmentConfig } from '../../shared-types';
export type AuthCredential = import('firebase/auth').AuthCredential;
export type FirebaseError = import('firebase/app').FirebaseError;
declare const __LABOON_CONFIG__: EnvironmentConfig;
export const environment = Object.freeze(__LABOON_CONFIG__);
async function createServices(appName?:string) {
  const config = environment;
  if (config.environment === 'local' && (!config.emulators || config.projectId !== 'demo-laboon-local')) throw Error('إعداد محلي غير آمن');
  const [{ initializeApp, getApps }, authApi, firestoreApi, functionsApi, { getStorage, connectStorageEmulator }] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore'), import('firebase/functions'), import('firebase/storage')
  ]);
  const {getAuth,connectAuthEmulator}=authApi;
  const {getFirestore,connectFirestoreEmulator}=firestoreApi;
  const {getFunctions,connectFunctionsEmulator}=functionsApi;
  const name=appName||'[DEFAULT]';
  const app = getApps().find(existing=>existing.name===name) || (appName?initializeApp(config.firebase,appName):initializeApp(config.firebase));
  let appCheck:import('firebase/app-check').AppCheck|undefined;
  if (!config.emulators && config.appCheckSiteKey) {
    const {initializeAppCheck,ReCaptchaEnterpriseProvider}=await import('firebase/app-check');
    appCheck=initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(config.appCheckSiteKey),isTokenAutoRefreshEnabled:true});
  }
  const auth = getAuth(app);
  auth.languageCode='ar';
  const db = getFirestore(app);
  const functions = getFunctions(app, config.functionsRegion);
  const storage = getStorage(app);
  if (config.emulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectFunctionsEmulator(functions, '127.0.0.1', config.localFunctionsPort??5001);
    connectStorageEmulator(storage, '127.0.0.1', 9199);
  }
  const getAppCheckToken=async()=>appCheck?(await import('firebase/app-check')).getToken(appCheck):null;
  return { auth, db, functions, storage, authApi, firestoreApi, functionsApi, appCheck, getAppCheckToken };
}
// Lazy initialization: viewing the foundation pages sends no Firebase requests.
export const getFirebase = (() => {
  let services: ReturnType<typeof createServices> | undefined;
  return () => services ??= createServices();
})();
export const getGuestFirebase = (() => {
  let services: ReturnType<typeof createServices> | undefined;
  return () => services ??= createServices('secret-hitler-guest');
})();
