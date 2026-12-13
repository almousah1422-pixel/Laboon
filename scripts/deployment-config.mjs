import {readFileSync} from 'node:fs';
export function validateDeploymentSelection(mode,selected){
  if(!['development','production'].includes(mode))throw Error('بيئة نشر غير صالحة');
  if(selected===undefined)return;
  if(mode==='production'&&selected!=='hosting')throw Error('الإنتاج يسمح بصفحة ترقبوا على Hosting فقط؛ الإطلاق الكامل يحتاج موافقة مستقلة وتغييرًا مراجعًا.');
  const services=new Set(['hosting','firestore','storage','functions']);
  const source=readFileSync(new URL('../functions/src/index.ts',import.meta.url),'utf8');
  const names=new Set([...source.matchAll(/export const ([A-Za-z][A-Za-z0-9_]*)\s*=/g)].map(x=>x[1]));
  if(!selected||selected.split(',').some(value=>!services.has(value)&&!(mode==='development'&&/^functions:[A-Za-z][A-Za-z0-9_]*$/.test(value)&&names.has(value.slice(10)))))throw Error('نطاق نشر غير صالح');
}
export function pairedSeoDeployment(mode,selected){
  validateDeploymentSelection(mode,selected);
  if(mode!=='development'||!selected)return selected;
  const services=new Set(selected.split(','));
  // The HTTP service carries the matching Vite shell; deploy it with its assets.
  if(services.has('hosting')&&!services.has('functions'))services.add('functions:seoRobots');
  if(services.has('functions:seoRobots')||services.has('functions'))services.add('hosting');
  return [...services].join(',');
}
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
  if(config.environment==='development'){
    // Includes old compatibility entry URLs and game files. New navigations
    // always consult Hosting; sensitive data is never handled by the worker.
    value.hosting.headers??=[];
    const cache=(source,value)=>value && ({source,headers:[{key:'Cache-Control',value}]});
    value.hosting.headers.push(
      cache('/optimized/**','public, max-age=31536000, immutable'),
      cache('/assets/**','public, max-age=31536000, immutable'),
      cache('/al-taghia/assets/**','public, max-age=31536000, immutable'),
      cache('/fonts/**','public, max-age=3600, must-revalidate'),
      cache('/fonts/optimized/**','public, max-age=31536000, immutable'),
      cache('/pwa/**','public, max-age=3600, must-revalidate'),
      cache('/brand/**','public, max-age=3600, must-revalidate'),
      cache('/icons/**','public, max-age=3600, must-revalidate'),
      cache('/al-taghia/portraits.png','public, max-age=3600, must-revalidate'),
      cache('**/*.html','no-cache, max-age=0, must-revalidate'),
      cache('/manifest.webmanifest','no-cache, max-age=0, must-revalidate'),
      cache('/sw.js','no-cache, max-age=0, must-revalidate')
    );
    value.hosting.headers.push({source:'/sw.js',headers:[{key:'Service-Worker-Allowed',value:'/'}]});
  }
  return value;
}
