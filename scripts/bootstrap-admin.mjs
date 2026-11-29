import {parseArgs} from 'node:util';
import {loadConfig} from './environment.mjs';
const {values}=parseArgs({options:{environment:{type:'string'},project:{type:'string'},uid:{type:'string'}}});
if(!['local','development'].includes(values.environment))throw Error('في الإصدار الحالي تهيئة المدير متاحة للمحلي أو بيئة التطوير فقط.');
const config=loadConfig(values.environment);
if(values.project!==config.projectId||!values.uid)throw Error('حدد --project المطابق للبيئة و--uid صراحةً.');
if(values.environment==='local')Object.assign(process.env,{GCLOUD_PROJECT:config.projectId,FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099',FIREBASE_CONFIG:JSON.stringify({projectId:config.projectId})});
else{
  if(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('امسح إعدادات المحاكيات قبل تشغيل تهيئة بيئة التطوير.');
  Object.assign(process.env,{GCLOUD_PROJECT:config.projectId,FIREBASE_CONFIG:JSON.stringify({projectId:config.projectId})});
}
console.log(`البيئة: ${values.environment}، المشروع: ${config.projectId}، UID: ${values.uid}`);
const {bootstrapSuperAdmin}=await import('../functions/lib/permission-service.js');
console.log(await bootstrapSuperAdmin(values.uid));
