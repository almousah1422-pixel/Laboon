import {readFileSync} from 'node:fs';
export function assertDeploymentReady(config){
  if(config.deploymentReady===false)throw Error('النشر مؤجل: تجهيز خدمات البيئة والتحقق من جاهزيتها غير مكتملين.');
}
export function deploymentConfig(config){
  const value=JSON.parse(readFileSync(new URL('../firebase.json',import.meta.url),'utf8'));
  if(config.environment !== 'production')value.hosting=JSON.parse(readFileSync(new URL('../config/hosting-full.json',import.meta.url),'utf8'));
  for(const rewrite of value.hosting?.rewrites||[]){
    if(rewrite.function && typeof rewrite.function==='object')rewrite.function.region=config.functionsRegion;
  }
  if(config.preventIndexing){
    value.hosting.headers??=[];
    value.hosting.headers.push({source:'**',headers:[{key:'X-Robots-Tag',value:'noindex, nofollow'}]});
  }
  return value;
}
