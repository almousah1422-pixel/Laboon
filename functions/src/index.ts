import {publicCoverPreload} from './public-cover-preload';
import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https';
import { defineString, defineBoolean } from 'firebase-functions/params';
import { startSession, readAccount, endSession } from './session-service';
import { getMyAccess as readAccess, setAdminRole as writeAdminRole } from './permission-service';
import {previewActivationCode as previewCode,redeemActivationCode as redeemCode,listMySubscriptions as readSubscriptions} from './subscription-service';
import * as sessions from './game-session-service';
import {catalogue,publicView} from './game-catalogue-service';
import * as accounts from './admin-account-service';
import * as site from './site-content-service';
import * as siteImages from './site-image-service';
import * as gameCovers from './game-cover-service';
import * as codes from './code-administration-service';
import * as seo from './seo-service';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {join} from 'node:path';
import {catalogueBootstrap} from './catalogue-bootstrap';
import {publicHomeShell} from './public-home-shell';
import {seoModel,renderSeoHtml} from './seo-render';
import {gameRegistry} from './generated/game-registry.js';
import {onRequest} from 'firebase-functions/v2/https';
import * as alTaghia from './al-taghia/service';
const region=defineString('LABOON_FUNCTIONS_REGION',{default:'europe-west1'});
const local=process.env.FUNCTIONS_EMULATOR==='true' && process.env.GCLOUD_PROJECT==='demo-laboon-local' && process.env.FIRESTORE_EMULATOR_HOST==='127.0.0.1:8080' && process.env.FIREBASE_AUTH_EMULATOR_HOST==='127.0.0.1:9099';
const enforceAppCheck=defineBoolean('LABOON_ENFORCE_APP_CHECK',{default:true});
const options={region,enforceAppCheck:local?false:enforceAppCheck,maxInstances:5};
function identity(request: CallableRequest) {
  if (!request.auth || request.auth.token.firebase?.sign_in_provider==='anonymous') throw new HttpsError('unauthenticated','سجّل الدخول أولًا.');
  return request.auth.uid;
}
export const foundationStatus=onCall(options,()=>({platform:'لعبون',productionReady:false}));
export const startAccountSession=onCall(options,request=>{
  const uid=identity(request);
  return startSession(uid,request.auth!.token.auth_time,request.data || {});
});
export const getAccount=onCall(options,request=>readAccount(identity(request),request.data?.sessionSecret));
export const endAccountSession=onCall(options,request=>endSession(identity(request),request.data?.sessionSecret));
export const getMyAccess=onCall(options,request=>readAccess(identity(request),request.data?.sessionSecret));
export const setAdminRole=onCall(options,request=>writeAdminRole(identity(request),request.data?.sessionSecret,request.data));
export const previewActivationCode=onCall(options,request=>previewCode(identity(request),request.data?.sessionSecret,request.data||{}));
export const redeemActivationCode=onCall(options,request=>redeemCode(identity(request),request.data?.sessionSecret,request.data||{}));
export const listMySubscriptions=onCall(options,request=>readSubscriptions(identity(request),request.data?.sessionSecret,request.data||{}));
export const createGameSession=onCall(options,request=>sessions.createGameSession(identity(request),request.data?.sessionSecret,request.data||{}));
export const getGameSession=onCall(options,request=>sessions.getGameSession(identity(request),request.data?.sessionSecret,request.data||{}));
export const listMyGameSessions=onCall(options,request=>sessions.listMyGameSessions(identity(request),request.data?.sessionSecret,request.data||{}));
export const joinGameRoom=onCall(options,request=>sessions.joinGameRoom(identity(request),request.data?.sessionSecret,request.data||{}));
export const startGameRoom=onCall(options,request=>sessions.startGameRoom(identity(request),request.data?.sessionSecret,request.data||{}));
export const assignGameSessionTeam=onCall(options,request=>sessions.assignGameSessionTeam(identity(request),request.data?.sessionSecret,request.data||{}));
export const finishGameSession=onCall(options,request=>sessions.finishGameSession(identity(request),request.data?.sessionSecret,request.data||{}));
export const leaveGameRoom=onCall(options,request=>sessions.leaveGameRoom(identity(request),request.data?.sessionSecret,request.data||{}));
export const listAdminGames=onCall(options,request=>catalogue.listAdminGames(identity(request),request.data?.sessionSecret));
export const getAdminGame=onCall(options,request=>catalogue.getAdminGame(identity(request),request.data?.sessionSecret,request.data||{}));
export const updateAdminGame=onCall(options,request=>catalogue.updateAdminGame(identity(request),request.data?.sessionSecret,request.data||{}));
export const listPublicGames=onCall(options,request=>catalogue.listPublicGames(request.data||{}));
export const getPublicGame=onCall(options,request=>catalogue.getPublicGame(request.data||{}));
export const getPlayableGame=onCall(options,request=>catalogue.getPlayableGame(identity(request),request.data?.sessionSecret,request.data||{}));
export const listAdminAccounts=onCall(options,request=>accounts.listAdminAccounts(identity(request),request.data?.sessionSecret,request.data||{}));
export const getAdminAccount=onCall(options,request=>accounts.getAdminAccount(identity(request),request.data?.sessionSecret,request.data||{}));
export const updateAdminAccount=onCall(options,request=>accounts.updateAdminAccount(identity(request),request.data?.sessionSecret,request.data||{}));
export const adjustAccountSubscription=onCall(options,request=>accounts.adjustAccountSubscription(identity(request),request.data?.sessionSecret,request.data||{}));
export const listAccountRecords=onCall(options,request=>accounts.listAccountRecords(identity(request),request.data?.sessionSecret,request.data||{}));
export const getPublicSiteContent=onCall(options,()=>site.getPublicSiteContent());
export const getAdminSiteContent=onCall(options,request=>site.getAdminSiteContent(identity(request),request.data?.sessionSecret));
export const updateSiteContent=onCall(options,request=>site.updateSiteContent(identity(request),request.data?.sessionSecret,request.data||{}));
export const uploadSiteImage=onCall(options,request=>siteImages.uploadSiteImage(identity(request),request.data?.sessionSecret,request.data||{}));
export const deleteSiteImage=onCall(options,request=>siteImages.deleteSiteImage(identity(request),request.data?.sessionSecret,request.data||{}));
export const uploadGameCover=onCall(options,request=>gameCovers.uploadGameCover(identity(request),request.data?.sessionSecret,request.data||{}));
export const deleteGameCover=onCall(options,request=>gameCovers.deleteGameCover(identity(request),request.data?.sessionSecret,request.data||{}));
export const createCodeBatch=onCall(options,request=>codes.createCodeBatch(identity(request),request.data?.sessionSecret,request.data||{}));
export const listCodeGames=onCall(options,request=>codes.listCodeGames(identity(request),request.data?.sessionSecret));
export const listCodeBatches=onCall(options,request=>codes.listCodeBatches(identity(request),request.data?.sessionSecret,request.data||{}));
export const getCodeBatch=onCall(options,request=>codes.getCodeBatch(identity(request),request.data?.sessionSecret,request.data||{}));
export const readCodeBatchValues=onCall(options,request=>codes.readCodeBatchValues(identity(request),request.data?.sessionSecret,request.data||{}));
export const changeActivationCode=onCall(options,request=>codes.changeActivationCode(identity(request),request.data?.sessionSecret,request.data||{}));
export const exportCodeBatch=onCall(options,request=>codes.exportCodeBatch(identity(request),request.data?.sessionSecret,request.data||{}));
export const getPublicSeoSettings=onCall(options,()=>seo.getPublicSeoSettings());
export const getAdminSeoSettings=onCall(options,request=>seo.getAdminSeoSettings(identity(request),request.data?.sessionSecret));
export const updateSeoSettings=onCall(options,request=>seo.updateSeoSettings(identity(request),request.data?.sessionSecret,request.data||{}));
const preventSeoIndexing=()=>process.env.LABOON_PREVENT_INDEXING!=='false'||process.env.GCLOUD_PROJECT==='laboon-dev-dmm-2026';
async function seoContext(path?:string){
 const {getFirestore}=await import('firebase-admin/firestore');const db=getFirestore();
 const [doc,siteDoc]=await db.getAll(db.doc('seoSettings/main'),db.doc('siteContent/main'));
 const settings=doc.exists?seo.validateSeoSettings(doc.data()!.settings):seo.defaultSeoSettings;
 const publicContent=site.publicSiteDocument(siteDoc.data()).content;
 const selected=path?gameRegistry.filter(g=>path==='/games/'+g.id||settings.games[g.id]?.slug===path||((path==='/'||settings.pages.home.slug===path)&&publicContent.featuredGameIds.includes(g.id))):gameRegistry;
 const cataloguePage=await catalogueBootstrap(process.env.GCLOUD_PROJECT,path,publicContent.hiddenSections,settings.pages.home.slug,settings.pages.games.slug,()=>catalogue.listPublicGames({}));
 // Reuse the first page for featured SEO; fetch only featured items outside it.
 const firstPage=new Map(cataloguePage?.items.map(game=>[game.id,game])||[]);
 const missing=selected.filter(g=>!firstPage.has(g.id));
 const docs=missing.length?await db.getAll(...missing.map(g=>db.doc('games/'+g.id))):[];
 const extra=new Map(missing.map((g,i)=>[g.id,docs[i].data()]));
 const visible=selected.flatMap(g=>{const item=firstPage.get(g.id),data=extra.get(g.id);return item?[item]:data?.visible===true?[publicView(g,data)]:[];});
 return {settings,content:publicContent,cataloguePage,publicGames:Object.fromEntries(visible.map(game=>[game.id,game])),hidden:siteDoc.data()?.content?.hiddenSections||[],games:selected.map(g=>{const game=visible.find(item=>item.id===g.id);return{id:g.id,name:game?.name||g.defaultName,description:game?.description||'',imageUrl:game?.imageUrl||null,visible:!!game};})};
}
let shellPromise:Promise<string>|undefined;
let homeCssPromise:Promise<string>|undefined;
export const seoRobots=onRequest({region},async(req,res)=>{
 if(req.path==='/__addadha'||req.path.startsWith('/__addadha/')){
  const {handleAddadha}=await import('./addadha-http.js');
  await handleAddadha(req,res,local);return;
 }
 try{
  const {settings,content,publicGames,cataloguePage,hidden,games}=await seoContext(req.path);const prevent=preventSeoIndexing();
  res.set('Cache-Control','no-store');
  if(req.path==='/robots.txt'){
   const enabled=settings.seoEnabled&&settings.allowIndexing&&!prevent&&!!settings.canonical;
   res.type('text/plain').status(200).send('User-agent: *\n'+(enabled?'Allow: /\nSitemap: '+new URL('/sitemap.xml',settings.canonical).href+'\n':'Disallow: /\n'));return;
  }
  const shell=await (shellPromise??=readFile(join(__dirname,'../seo-shell.html'),'utf8').catch(error=>{shellPromise=undefined;throw error;}));
  // Embed only the same sanitized public projection as the callable. Escaping '<'
  // prevents closing the JSON script from administrator-authored text.
  const bootstrap=JSON.stringify({generatedAt:Date.now(),content,seo:seo.publicSeoProjection(settings),games:publicGames,...(cataloguePage?{catalogue:cataloguePage}:{})}).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
  let publicShell=shell.replace('</head>',()=>'<script type="application/json" id="laboon-public-bootstrap">'+bootstrap+'</script></head>');
  // Start the first visible public cover with the document, before hydration.
  // Catalogue projection and allowlisted copies only; never account/play routes.
  if(process.env.GCLOUD_PROJECT==='laboon-dev-dmm-2026'&&!content.hiddenSections.includes('games')){
   const listing=req.path==='/games'||req.path===settings.pages.games.slug;
   const cover=listing?cataloguePage?.items[0]:Object.values(publicGames).find(game=>req.path==='/games/'+game.id||req.path===settings.games[game.id]?.slug);
   if(cover){const {publicCoverMedia}=require('../public-home/home.cjs') as {publicCoverMedia:Parameters<typeof publicCoverPreload>[2]};
    const preload=publicCoverPreload(process.env.GCLOUD_PROJECT,cover.coverImageUrl||cover.imageUrl,publicCoverMedia);
    if(preload)publicShell=publicShell.replace('</head>',()=>preload+'</head>');}
  }
  // Only development's public root is rendered; private routes remain the SPA.
  if(process.env.GCLOUD_PROJECT==='laboon-dev-dmm-2026'&&req.path==='/'){
   const {renderPublicHome}=require('../public-home/home.cjs') as {renderPublicHome:(value:typeof content)=>{markup:string;style:string}};
   const home=renderPublicHome(content);
   const css=await (homeCssPromise??=readFile(join(__dirname,'../public-home/home.css'),'utf8').catch(error=>{homeCssPromise=undefined;throw error;}));
   publicShell=publicHomeShell(publicShell,home,css);
  }
  const model=seoModel(settings,req.path,hidden,games,prevent);
  const html=renderSeoHtml(publicShell,settings,req.path,hidden,games,prevent);
  res.set('X-Robots-Tag',model.indexable?'index, follow':'noindex, nofollow').type('html').status(200);
  if(process.env.GCLOUD_PROJECT==='laboon-dev-dmm-2026'&&req.path==='/'){
   res.vary('Accept-Encoding');
   if(req.header('Accept-Encoding')&&req.acceptsEncodings('gzip')){res.set('Content-Encoding','gzip').send(gzipSync(html));return;}
  }
  res.send(html);
 }catch{res.set('X-Robots-Tag','noindex, nofollow').status(503).send('SEO page temporarily unavailable');}
});
export const seoSitemap=onRequest({region},async(req,res)=>{
 if(req.path!=='/sitemap.xml'){res.status(404).send('Not found');return;}
 const {settings,hidden,games}=await seoContext();const prevent=preventSeoIndexing();
 const paths=[...Object.values(settings.pages).map(e=>e.slug),...games.map(g=>settings.games[g.id]?.slug||'/games/'+g.id)];
 const locs=paths.map(path=>seoModel(settings,path,hidden,games,prevent)).filter(m=>m.indexable&&m.canonical).map(m=>m.canonical!);
 const xml='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+[...new Set(locs)].map(loc=>'<url><loc>'+loc.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</loc></url>').join('')+'</urlset>';
 res.set('Content-Type','application/xml; charset=utf-8').set('Cache-Control','no-store').status(200).send(xml);
});
export const alTaghiaCreateRoom=alTaghia.alTaghiaCreateRoom;
export const alTaghiaIssueGuestIdentity=alTaghia.alTaghiaIssueGuestIdentity;
export const alTaghiaEnterRoom=alTaghia.alTaghiaEnterRoom;
export const alTaghiaHostPhonePass=alTaghia.alTaghiaHostPhonePass;
export const alTaghiaScreenPass=alTaghia.alTaghiaScreenPass;
export const alTaghiaPreviewPass=alTaghia.alTaghiaPreviewPass;
export const alTaghiaReadPreview=alTaghia.alTaghiaReadPreview;
export const alTaghiaHeartbeat=alTaghia.alTaghiaHeartbeat;
export const alTaghiaReadRoom=alTaghia.alTaghiaReadRoom;
export const alTaghiaReadPersonal=alTaghia.alTaghiaReadPersonal;
export const alTaghiaAct=alTaghia.alTaghiaAct;
export const alTaghiaPurgeRooms=alTaghia.alTaghiaPurgeRooms;
