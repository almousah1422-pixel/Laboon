import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const raw=readFileSync(new URL('../functions/src/seo-render.ts',import.meta.url),'utf8').replace(/^import type .*;\r?\n/,'');
const {seoModel,renderSeoHtml}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(raw)).toString('base64'));
const entry={title:'لعبون | Laboon',description:'ألعاب جماعية عربية',slug:'/',canonical:'',image:null,imageAlt:'شعار لعبون',keywords:'',indexable:true};
const settings={siteName:'لعبون',englishName:'Laboon',title:entry.title,description:entry.description,canonical:'https://laboon.games/',ogImage:'https://laboon.games/og.jpg',favicon:null,language:'ar',seoEnabled:true,allowIndexing:true,pages:{home:entry,about:{...entry,slug:'/about'}},games:{},googleVerification:''};
const games=[{id:'secret-hitler',name:'هتلر السري',description:'لعبة جماعية',visible:true}];
test('public HTML has configured SEO before JavaScript runs, with one escaped JSON-LD graph',()=>{
 const shell='<html><head><title>old</title><meta name="robots" content="noindex,nofollow"/><script type="application/ld+json">{}</script></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>';
 const html=renderSeoHtml(shell,settings,'/',[],games,true);
 assert.match(html,/<title>لعبون \| Laboon<\/title>/);assert.match(html,/name="robots" content="noindex,nofollow"/);assert.match(html,/rel="canonical" href="https:\/\/laboon.games\/"/);assert.match(html,/name="twitter:image"/);assert.match(html,/property="og:image:alt"/);assert.equal((html.match(/application\/ld\+json/g)||[]).length,1);assert.ok(html.endsWith(shell.slice(shell.indexOf('<body>'))));
 const unsafe={...settings,siteName:'</script><script>bad',pages:{home:{...entry,title:'<script>bad</script>',description:'</script><script>bad'}}};
 const escaped=renderSeoHtml(shell,unsafe,'/',[],games,false);assert.ok(!escaped.includes('<script>bad'));assert.ok(escaped.includes('\\u003c/script>'));
});
test('disable removes saved head data and indexing even when allowIndexing stays on',()=>{
 const disabled=seoModel({...settings,seoEnabled:false},'/',[],games,false);assert.equal(disabled.indexable,false);assert.equal(disabled.canonical,null);assert.equal(disabled.image,null);assert.deepEqual(disabled.graph,[]);
 const html=renderSeoHtml('<head></head>',{...settings,seoEnabled:false},'/',[],games,false);assert.ok(!html.includes('rel="canonical"'));assert.ok(!html.includes('application/ld+json'));assert.ok(!html.includes('twitter:image'));
});
test('private, unknown, hidden and unpublished routes cannot enter the sitemap model',()=>{
 for(const path of ['/admin','/account','/auth','/my-games','/sessions/abc','/play/secret-hitler','/games/secret-hitler/rooms/abc','/unknown'])assert.equal(seoModel(settings,path,[],games,false).indexable,false,path);
 assert.equal(seoModel(settings,'/',['hero'],games,false).indexable,false);
 assert.equal(seoModel(settings,'/games/secret-hitler',[],[{...games[0],visible:false}],false).indexable,false);
 assert.equal(seoModel(settings,'/',[],games,true).indexable,false);
 assert.equal(seoModel(settings,'/',[],games,false).indexable,true);
});
test('foreign and private canonicals are excluded for pages and games',()=>{
 for(const canonical of ['https://other.example/game','https://laboon.games/account']){
  const modified={...settings,games:{'secret-hitler':{...entry,slug:'/games/secret-hitler',canonical}}};
  const model=seoModel(modified,'/games/secret-hitler',[],games,false);assert.equal(model.canonical,null);assert.equal(model.indexable,false);
 }
});
