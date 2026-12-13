import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import {deploymentConfig} from '../scripts/deployment-config.mjs';
import {loadConfig} from '../scripts/environment.mjs';
const require=createRequire(import.meta.url),{PNG}=require('pngjs');
const read=path=>readFileSync('apps/web/'+path,'utf8');
const worker=read('public/sw.js');
function harness({fail=false,keys=[]}={}){
 const handlers={},writes=[],deleted=[],network=[];const stored=new Map();let claimed=0,skipped=0;
 const cache={put:async(key,response)=>{writes.push(key);stored.set(key,response);},match:async key=>stored.get(key)};
 runInNewContext(worker,{URL,Response,self:{location:{origin:'https://dev.test'},addEventListener:(type,cb)=>handlers[type]=cb,skipWaiting:()=>skipped++,clients:{claim:()=>claimed++}},caches:{open:async()=>cache,keys:async()=>keys,delete:async key=>{deleted.push(key);}},fetch:async(req,options)=>{network.push({req,options});if(fail&&req!=='/offline.html')throw Error('offline');return new Response('offline fixture',{headers:{'Content-Type':'text/html'}});}});
 return {handlers,writes,deleted,network,get claimed(){return claimed;},get skipped(){return skipped;},async lifecycle(name){let promise;handlers[name]({waitUntil:p=>promise=p});await promise;},async navigate(url,method='GET',mode='navigate'){let promise;handlers.fetch({request:{url,method,mode},respondWith:p=>promise=p});return promise?await promise:null;}};
}
test('manifest uses Arabic identity, standalone home and portable same-origin URLs',()=>{
 const m=JSON.parse(read('public/manifest.webmanifest'));assert.equal(m.name,'لعبون');assert.equal(m.short_name,'لعبون');assert.equal(m.lang,'ar');assert.equal(m.dir,'rtl');assert.equal(m.display,'standalone');assert.equal(m.start_url,'/');assert.equal(m.scope,'/');assert.equal(m.id,'/');
 for(const purpose of ['any','maskable'])for(const size of [192,512]){const icon=m.icons.find(i=>i.sizes===`${size}x${size}`&&i.purpose===purpose);assert.ok(icon);assert.ok(icon.src.startsWith('/pwa/'));assert.match(icon.src,/\?v=20261203-lime5$/);const png=PNG.sync.read(readFileSync('apps/web/public'+new URL(icon.src,'https://local.test').pathname));assert.equal(png.width,size);assert.equal(png.height,size);if(purpose==='maskable')for(let p=3;p<png.data.length;p+=4)assert.equal(png.data[p],255);}
 const apple=PNG.sync.read(readFileSync('apps/web/public/pwa/apple-touch-icon.png'));assert.equal(apple.width,180);assert.equal(apple.height,180);
});
test('all icon variants use lime artwork on opaque petrol without light margins',()=>{
 for(const name of ['icon-192','icon-512','apple-touch-icon','maskable-192','maskable-512']){const png=PNG.sync.read(readFileSync(`apps/web/public/pwa/${name}.png`));let limeCount=0;for(let p=0;p<png.data.length;p+=4){assert.ok(png.data[p+2]<=106,'No ivory/white pixels');assert.equal(png.data[p+3],255);if(png.data[p]>150)limeCount++;}assert.ok(limeCount>png.width*png.height*.5);assert.deepEqual([...png.data.subarray(0,4)],[18,59,58,255]);}
});
test('official reverse die retains three uncut petrol diamonds and a light petrol margin',()=>{
 for(const name of ['icon-192','icon-512','apple-touch-icon','maskable-192','maskable-512']){
  const png=PNG.sync.read(readFileSync(`apps/web/public/pwa/${name}.png`)),size=png.width,seen=new Set();let diamonds=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const p=(y*size+x)*4;const i=y*size+x;if(png.data[p]<100&&!seen.has(i)){const component=[],todo=[i];let border=false;seen.add(i);while(todo.length){const j=todo.pop(),jx=j%size,jy=Math.floor(j/size);component.push(j);if(jx===0||jy===0||jx===size-1||jy===size-1)border=true;for(const [nx,ny] of [[jx-1,jy],[jx+1,jy],[jx,jy-1],[jx,jy+1]]){if(nx<0||ny<0||nx>=size||ny>=size)continue;const k=ny*size+nx;if(!seen.has(k)&&png.data[k*4]<100){seen.add(k);todo.push(k);}}}if(!border){diamonds++;assert.ok(component.length>size*size*.01);for(const j of component)assert.ok(Math.hypot(j%size+.5-size/2,Math.floor(j/size)+.5-size/2)<=size*.4);}}}
  assert.equal(diamonds,3,name);
  const margin=Math.round(size*.10);for(let y=0;y<size;y++)for(let x=0;x<size;x++){if(x<margin||y<margin||x>=size-margin||y>=size-margin)assert.deepEqual([...png.data.subarray((y*size+x)*4,(y*size+x)*4+4)],[18,59,58,255]);}
 }
});
test('installation caches only generic offline page and never takes over active clients',async()=>{
 const h=harness();await h.lifecycle('install');await h.lifecycle('activate');assert.deepEqual(h.writes,['/offline.html']);assert.equal(h.skipped,0);assert.equal(h.claimed,0);
});
test('sensitive requests, Firebase helpers, assets and cross-origin navigations bypass worker',async()=>{
 const h=harness();for(const [url,method,mode] of [['https://firestore.googleapis.com/data','GET','cors'],['https://dev.test/api/code','POST','cors'],['https://dev.test/assets/game.js','GET','cors'],['https://dev.test/__/auth/handler','GET','navigate'],['https://securetoken.googleapis.com/token','POST','cors'],['https://other.test/','GET','navigate']])assert.equal(await h.navigate(url,method,mode),null);
 assert.equal(h.network.length,0);assert.deepEqual(h.writes,[]);
});
test('online private navigations use network without caching responses',async()=>{
 const h=harness();for(const path of ['/','/account','/activate','/play/game','/games/game/rooms/join?room=EXAMPLE']){assert.equal((await h.navigate('https://dev.test'+path)).status,200);assert.equal(h.network.at(-1).options.cache,'no-store');}assert.deepEqual(h.writes,[]);
});
test('offline navigation returns only explanatory fallback, not a cached account or game',async()=>{
 const h=harness({fail:true});await h.lifecycle('install');const response=await h.navigate('https://dev.test/account');assert.equal(await response.text(),'offline fixture');assert.deepEqual(h.writes,['/offline.html']);
 const empty=harness({fail:true});assert.equal((await empty.navigate('https://dev.test/play/game')).status,503);
});
test('activation removes only obsolete Laboon offline caches',async()=>{
 const h=harness({keys:['laboon-pwa-offline-old','unrelated-auth-cache','laboon-pwa-offline-__LABOON_PWA_REVISION__']});await h.lifecycle('activate');assert.deepEqual(h.deleted,['laboon-pwa-offline-old']);
});
test('install metadata keeps zoom and loading settings intact; production config stays unchanged',()=>{
 const html=read('index.html');assert.match(html,/rel="manifest"/);assert.match(html,/rel="apple-touch-icon"/);assert.match(html,/apple-mobile-web-app-title" content="لعبون"/);assert.match(html,/viewport-fit=cover/);assert.doesNotMatch(html,/user-scalable|maximum-scale/);
 const config=deploymentConfig(loadConfig('development'));assert.ok(config.hosting.headers.some(h=>h.source==='/assets/**'&&h.headers.some(v=>v.key==='Cache-Control'&&v.value.includes('immutable'))));assert.ok(config.hosting.headers.some(h=>h.source==='/sw.js'&&h.headers.some(v=>v.key==='Cache-Control'&&v.value.includes('no-cache'))));assert.ok(!config.hosting.headers.some(h=>h.source==='**'&&h.headers.some(v=>v.key==='Cache-Control')));
 const prod=deploymentConfig(loadConfig('production'));assert.equal(prod.hosting.public,'apps/coming-soon/dist');assert.ok(!JSON.stringify(prod).includes('Service-Worker-Allowed'));
 assert.match(read('src/layouts/SiteLayout.tsx'),/loadingLogoUrl\(content\?content.loadingLogo:cached.loadingLogo/);
});
