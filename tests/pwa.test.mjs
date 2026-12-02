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
 for(const purpose of ['any','maskable'])for(const size of [192,512]){const icon=m.icons.find(i=>i.sizes===`${size}x${size}`&&i.purpose===purpose);assert.ok(icon);assert.ok(icon.src.startsWith('/pwa/'));const png=PNG.sync.read(readFileSync('apps/web/public'+icon.src));assert.equal(png.width,size);assert.equal(png.height,size);for(let p=3;p<png.data.length;p+=4)assert.equal(png.data[p],255);}
 const apple=PNG.sync.read(readFileSync('apps/web/public/pwa/apple-touch-icon.png'));assert.equal(apple.width,180);assert.equal(apple.height,180);
});
test('maskable artwork is entirely within the 40-percent safe circle',()=>{
 for(const size of [192,512]){const png=PNG.sync.read(readFileSync(`apps/web/public/pwa/maskable-${size}.png`));for(let y=0;y<size;y++)for(let x=0;x<size;x++){const p=(y*size+x)*4;if(png.data[p]!==243||png.data[p+1]!==237||png.data[p+2]!==225)assert.ok(Math.hypot(x+.5-size/2,y+.5-size/2)<=size*.4);}}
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
 const config=deploymentConfig(loadConfig('development'));assert.ok(config.hosting.headers.some(h=>h.headers.some(v=>v.key==='Cache-Control'&&v.value==='no-store')));
 const prod=deploymentConfig(loadConfig('production'));assert.equal(prod.hosting.public,'apps/coming-soon/dist');assert.ok(!JSON.stringify(prod).includes('Service-Worker-Allowed'));
 assert.match(read('src/layouts/SiteLayout.tsx'),/loadingLogoUrl\(content\?content.loadingLogo:cached.loadingLogo/);
});
