import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID,randomBytes } from 'node:crypto';
import { initializeApp,deleteApp } from 'firebase/app';
import { getAuth,connectAuthEmulator,createUserWithEmailAndPassword,signInWithCredential,linkWithCredential,GoogleAuthProvider,OAuthProvider,updateProfile } from 'firebase/auth';
function client(){const app=initializeApp({apiKey:'local-test-only',projectId:'demo-laboon-local',authDomain:'demo-laboon-local.firebaseapp.com'},randomUUID());const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});return{app,auth};}
// Deliberately unsigned fixture tokens accepted ONLY by the official local Auth emulator.
function token(provider,email){const part=x=>Buffer.from(JSON.stringify(x)).toString('base64url');return`${part({alg:'none',typ:'JWT'})}.${part({iss:provider==='google'?'https://accounts.google.com':'https://appleid.apple.com',sub:randomUUID(),aud:'local-test-only',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,email,email_verified:true,name:'اسم محاكاة'})}.`;}
async function call(name,user,data){const result=await fetch(`http://127.0.0.1:5001/demo-laboon-local/europe-west1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${await user.getIdToken(true)}`},body:JSON.stringify({data})});return result.json();}
test('same email at another provider creates a separate UID; explicit linking preserves original UID',async()=>{
  // Match the explicitly configured cloud policy; emulator defaults merge trusted email providers.
  const configUrl='http://127.0.0.1:9099/emulator/v1/projects/demo-laboon-local/config';
  const previousResponse=await fetch(configUrl);assert.ok(previousResponse.ok);
  const previous=await previousResponse.json();
  const configured=await fetch(configUrl,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({signIn:{allowDuplicateEmails:true}})});assert.ok(configured.ok);
  const first=client(),second=client();
  try{
    const email=`provider-${randomUUID()}@example.test`;
    const {user}=await createUserWithEmailAndPassword(first.auth,email,`Test-only-${randomUUID()}`);
    const uid=user.uid;
    const google=GoogleAuthProvider.credential(token('google',email));
    const other=await signInWithCredential(second.auth,google);
    assert.notEqual(other.user.uid,uid,'Email match must not merge account identity');
    await assert.rejects(()=>linkWithCredential(user,google),error=>error.code==='auth/credential-already-in-use');
    const ownedGoogle=GoogleAuthProvider.credential(token('google',email));
    const linked=await linkWithCredential(user,ownedGoogle);
    assert.equal(linked.user.uid,uid);
    const sessionSecret=randomBytes(32).toString('hex');
    assert.ok((await call('startAccountSession',user,{secret:sessionSecret,operationId:randomUUID()})).result);
    const account=(await call('getAccount',user,{sessionSecret})).result;
    assert.equal(account.uid,uid);assert.ok(account.providers.includes('password'));assert.ok(account.providers.includes('google.com'));
  }finally{
    await Promise.all([deleteApp(first.app),deleteApp(second.app)]);
    const restored=await fetch(configUrl,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({signIn:previous.signIn})});assert.ok(restored.ok);
  }
});
test('Apple emulator sign-in preserves stored first-login name when provider later omits it',async()=>{
  const c=client();
  try{
    const provider=new OAuthProvider('apple.com');
    const {user}=await signInWithCredential(c.auth,provider.credential({idToken:token('apple',`relay-${randomUUID()}@example.test`)}));
    await updateProfile(user,{displayName:'اسم أبل الأول'});
    const sessionSecret=randomBytes(32).toString('hex');
    assert.ok((await call('startAccountSession',user,{secret:sessionSecret,operationId:randomUUID()})).result);
    await updateProfile(user,{displayName:''});
    const nextSecret=randomBytes(32).toString('hex');
    assert.ok((await call('startAccountSession',user,{secret:nextSecret,operationId:randomUUID()})).result);
    const account=(await call('getAccount',user,{sessionSecret:nextSecret})).result;
    assert.equal(account.displayName,'اسم أبل الأول');assert.ok(account.providers.includes('apple.com'));
  }finally{await deleteApp(c.app);}
});
