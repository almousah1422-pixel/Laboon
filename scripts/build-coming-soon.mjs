import {cpSync,mkdirSync,readFileSync} from 'node:fs';
import {loadConfig} from './environment.mjs';
loadConfig('production');
const html=readFileSync(new URL('../apps/coming-soon/index.html',import.meta.url),'utf8');
if(/<(script|a|button|iframe)\b/i.test(html))throw Error('صفحة ترقبوا يجب أن تحتوي الشعار والكلمة فقط');
const destination=new URL('../apps/coming-soon/dist/',import.meta.url);mkdirSync(destination,{recursive:true});
for(const path of ['index.html','robots.txt','assets'])cpSync(new URL('../apps/coming-soon/'+path,import.meta.url),new URL(path,destination),{recursive:true});
console.log('Built coming-soon only: laboon-prod-dmm-2026');
