// Local test harness for environments where Firebase CLI cannot spawn child processes.
// Uses the official Auth emulator and actual callable HTTP handlers, not mocked services.
import { createRequire } from 'node:module';
import {parseArgs} from 'node:util';
import {readFileSync} from 'node:fs';
import {validateRegistry} from './game-registry.mjs';
const require=createRequire(import.meta.url);
Object.assign(process.env,{
  GCLOUD_PROJECT:'demo-laboon-local',GOOGLE_CLOUD_PROJECT:'demo-laboon-local',FUNCTIONS_EMULATOR:'true',
  FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',
  FIREBASE_CONFIG:JSON.stringify({projectId:'demo-laboon-local',storageBucket:'demo-laboon-local.appspot.com'}),
});
await fetch('http://127.0.0.1:8080/').catch(()=>{throw Error('Start the Firestore demo emulator on 127.0.0.1:8080 first.');});
const {values}=parseArgs({options:{'catalogue-fixture':{type:'string'}}});
// Explicit local QA dependency injection. Never changes compiled/deployable registry.
const fixture=values['catalogue-fixture']?validateRegistry(JSON.parse(readFileSync(values['catalogue-fixture'],'utf8')),()=>true):null;
const {AuthEmulator,SingleProjectMode}=require('../node_modules/firebase-tools/lib/emulator/auth/index.js');
const auth=new AuthEmulator({host:'127.0.0.1',port:9099,projectId:'demo-laboon-local',singleProjectMode:SingleProjectMode.ERROR});
await auth.start();
const policy=await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-laboon-local/config',{
  method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({signIn:{allowDuplicateEmails:true}})
});
if(!policy.ok)throw Error('Cannot apply local explicit-account-linking policy.');
const express=require('express');
const app=express();
app.use('/__addadha',express.raw({type:()=>true,limit:'5mb',verify:(req,_res,buffer)=>{req.rawBody=buffer;}}));
app.use(express.json({limit:'32kb'}));
const handlers={...require('../functions/lib/index.js')};
if(fixture){
  const {onCall,HttpsError}=require('firebase-functions/v2/https');
  const {createGameCatalogueService}=require('../functions/lib/game-catalogue-service.js');const service=createGameCatalogueService(fixture);
  const identity=request=>{if(!request.auth||request.auth.token.firebase?.sign_in_provider==='anonymous')throw new HttpsError('unauthenticated','سجل الدخول أولًا.');return request.auth.uid;};
  for(const name of ['listAdminGames','getAdminGame','updateAdminGame','getPlayableGame'])handlers[name]=onCall({enforceAppCheck:false},request=>service[name](identity(request),request.data?.sessionSecret,request.data||{}));
  for(const name of ['listPublicGames','getPublicGame'])handlers[name]=onCall({enforceAppCheck:false},request=>service[name](request.data||{}));
  console.log('TEST CATALOGUE FIXTURE ENABLED, DEMO LOCAL ONLY. Not a commercial registry.');
}
for(const [name,handler] of Object.entries(handlers)) app.all(`/demo-laboon-local/europe-west1/${name}`,handler);
app.all(/^\/__addadha(?:\/|$)/,handlers.seoRobots);
const server=app.listen(5001,'127.0.0.1',()=>console.log('Official Auth emulator :9099; local callable handlers :5001. DEMO ONLY. Storage not started.'));
async function stop(){server.close();await auth.stop();process.exit(0);}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
