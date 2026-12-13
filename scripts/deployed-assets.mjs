import {existsSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';import {join,dirname} from 'node:path';
const asset=/^\/(?:al-taghia\/)?assets\/[^/]+-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/;
export async function captureDeployedAssets(config,request=fetch){
 if(config.environment!=='development'||config.projectId!=='laboon-dev-dmm-2026')throw Error('Asset preservation is development-only.');
 const origin='https://laboon-dev-dmm-2026.web.app',queue=['/','/al-taghia/index.html'],seen=new Set(),files=new Map();let total=0;
 while(queue.length){const file=queue.shift();if(seen.has(file))continue;seen.add(file);if(seen.size>80)throw Error('Unexpected deployed asset graph.');
 const response=await request(origin+file,{credentials:'omit'});if(!response.ok)throw Error('Cannot preserve the current development assets.');const bytes=Buffer.from(await response.arrayBuffer());total+=bytes.length;if(total>12_000_000)throw Error('Unexpected deployed asset size.');
 if(asset.test(file))files.set(file.slice(1),bytes);
 if(/\.(js|css|html)$/.test(file)||file==='/'){const prefix=file.startsWith('/al-taghia/')?'/al-taghia/':'/';
 for(const match of bytes.toString().matchAll(/["'`(]((?:(?:\/(?:al-taghia\/)?)?assets\/|\.\/)?[^"'`()\s/]+-[A-Za-z0-9_-]{8,}\.(?:js|css|webp|png|woff2))["'`)]/g)){
  let url=match[1];if(url.startsWith('assets/'))url=prefix+url;else if(!url.startsWith('/'))url=new URL(url,origin+file).pathname;
  if(asset.test(url)&&!seen.has(url))queue.push(url);
 }} }
 if(!files.size)throw Error('No current development asset graph found.');
 return root=>{const dist=join(root,'apps/web/dist');for(const [file,data] of files){const target=join(dist,file);if(!existsSync(target)){mkdirSync(dirname(target),{recursive:true});writeFileSync(target,data);}}
 const manifest=join(root,'.local/asset-retention-development.json');let history=[];try{history=JSON.parse(readFileSync(manifest,'utf8'));}catch{}mkdirSync(dirname(manifest),{recursive:true});writeFileSync(manifest,JSON.stringify([history[0]||[],[...files.keys()],...history.slice(1)].slice(0,3)));return files.size;};
}
