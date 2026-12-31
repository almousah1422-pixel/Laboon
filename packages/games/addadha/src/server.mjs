import {individualRoutes} from './individual-routes.mjs';
import {availableCategories,publicationInfo,categoryOriginId,questionSnapshot,markShownQuestion} from './content-identity.mjs';
import {migrateClassifications,classificationCatalog,saveClassification,deleteClassification,moveClassifiedCategories,placeCategory} from './classifications.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomUUID,timingSafeEqual,createHash} from 'node:crypto';
import QRCode from 'qrcode';
import {gameBase} from '../public/paths.js';
import {apply,createMatch,publicMatch,current,expire,validateQuestion,cardDefaults,norm,clone} from './engine.mjs';
import {parseWorkbook,workbook} from './excel.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function createRuntime({store, resolvePrincipal, lifecycle, cloud=false}){
 const db=store.db,clients=new Map(),previews=store.previews??new Map();let queue=Promise.resolve();
 migrateClassifications(db);
 const token=()=>randomBytes(32).toString('base64url');const safe=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
 const admin=u=>{if(u?.role!=='admin')throw Error('صلاحية المدير مطلوبة')};const auth=u=>{if(!u)throw Error('سجّل الدخول من لعبون بحساب يملك صلاحية اللعبة')};
 function canEdit(u,c){return c.kind!=='tiebreak'&&u&&(u.role==='admin'&&c.type==='official'||c.type==='private'&&c.owner===u.owner)}
 const send=(res,status,body,type='application/json; charset=utf-8')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(typeof body==='string'||Buffer.isBuffer(body)?body:JSON.stringify(body))};
 async function body(req,raw=false,limit=5*1024*1024){let bytes=0,parts=[];for await(const b of req){bytes+=b.length;if(bytes>limit)throw Error('حجم الطلب يتجاوز الحد');parts.push(b)}const b=Buffer.concat(parts);return raw?b:JSON.parse(b.toString()||'{}')}
 function projection(m,judge){return judge?{...publicMatch(m),privateQuestion:current(m),privateHint:m.privateHint||'',ledger:m.ledger,canUndo:!!m.undo.length}:publicMatch(m)}
 function publish(m){for(const c of clients.get(m.id)||[]){c.res.write(`data: ${JSON.stringify(projection(m,c.judge))}\n\n`)}}
 function closeTeam(id){for(const c of clients.get(id)||[]){c.res.write('event: closed\ndata: {}\n\n');c.res.end()}clients.delete(id)}
 function mark(m){markShownQuestion(db,m.owner,current(m),m.shownAt)}
 function monitorHost(req,res,scope,url,owner){
  const verify=async()=>{
   try{if((await resolvePrincipal(req,scope,url.pathname))?.owner!==owner)res.end();}
   catch{res.end();}
   if(!res.destroyed&&!res.writableEnded)timer=setTimeout(verify,30_000);
  };
  let timer=setTimeout(verify,30_000);
  res.once('close',()=>clearTimeout(timer));
 }
 const individuals=individualRoutes({db,store,send,body,gameBase,lifecycle,monitorHost,cloud,enqueue:fn=>{queue=queue.then(fn,fn).catch(console.error)}});
 function handle(req,res,url,origin,scope){
  const run=async()=>{const rollback=req.method==='POST'?clone(db):null;try{
   const p=decodeURIComponent(url.pathname);
   const u=p.startsWith('/api/')||p==='/admin'?await resolvePrincipal(req,scope,p):null;
   const signalOrigin=cloud?(origin.startsWith('http://127.0.0.1:')?' http://127.0.0.1:8080':' https://firestore.googleapis.com'):'';
   res.setHeader('Content-Security-Policy',`default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; media-src 'self'; connect-src 'self'${signalOrigin}; object-src 'none'; base-uri 'none'; frame-ancestors 'self'`);
   res.setHeader('X-Robots-Tag','noindex, nofollow');
   if(req.method!=='GET'&&req.headers.origin!==origin)return send(res,403,{error:'مصدر الطلب غير مسموح'});
   if(cloud&&p.endsWith('/events'))return send(res,404,{error:'المسار غير موجود'});
   if(await individuals.route(req,res,p,url,u,origin))return;
   if(p==='/api/health')return send(res,200,{ok:true,storage:store.mode,serverTime:Date.now()});
   if(p==='/api/me')return send(res,200,{user:u});
   const individualContentLock=individuals.playing(req,u)||Object.values(db.rooms).some(m=>m.mode==='individual'&&m.owner===u?.owner&&m.phase!=='finished');if(individualContentLock&&/^\/api\/(?:classification|category|question|publish|review|community|excel|card)(?:\/|$)/.test(p))throw Error('إدارة المحتوى متوقفة أثناء مباراة الأفراد لحماية الإجابات المخفية');
   if(p==='/api/catalog'){
    auth(u);const individual=url.searchParams.get('mode')==='individual';const safeCatalog=individual||individualContentLock,summary=url.searchParams.get('summary')==='true';
    const cats=db.categories.filter(c=>c.kind!=='tiebreak'&&(c.type==='official'||c.type==='community'||c.owner===u.owner));
    const readable=new Set(cats.filter(c=>u.role==='admin'||c.type==='private'&&c.owner===u.owner).map(c=>c.id));
    const counts=new Map();for(const q of db.questions){const tally=counts.get(q.categoryId)||{count:0,total:0};tally.total++;if(q.status==='visible')tally.count++;counts.set(q.categoryId,tally)}
    const playableCategories=availableCategories(db,u.owner,individual?2:3);
    return send(res,200,{categories:cats.map(c=>({...c,...publicationInfo(c,db),count:0,total:0,...counts.get(c.id)})),questions:safeCatalog||summary?[]:db.questions.filter(q=>readable.has(q.categoryId)),playableCategories,classifications:classificationCatalog(db,playableCategories,u.role==='admin'&&!safeCatalog&&!summary),cards:safeCatalog?[]:db.cards,requests:safeCatalog||summary?[]:db.requests.filter(r=>u.role==='admin'||r.owner===u.owner),contentLocked:safeCatalog&&!individual});
   }
   if(req.method==='POST'&&['/api/classification','/api/classification/delete','/api/classification/move'].includes(p)){
    admin(u);const b=await body(req);
    let result;
    if(p==='/api/classification')result=saveClassification(db,b);
    else if(p==='/api/classification/move')result={moved:moveClassifiedCategories(db,b.categoryIds,b.classificationId)};
    else {if(b.confirm!==true)throw Error('أكد حذف التصنيف');deleteClassification(db,b.id);result={ok:true}}
    await store.save();return send(res,200,result);
   }
   if(p==='/api/rooms'&&req.method==='GET'){auth(u);return send(res,200,{room:Object.values(db.rooms).find(m=>m.owner===u.owner)?.id||null,mode:Object.values(db.rooms).find(m=>m.owner===u.owner)?.mode||'teams'})}
   if(p==='/api/rooms'&&req.method==='POST'){
    auth(u);if(Object.values(db.rooms).some(m=>m.owner===u.owner))throw Error('لديك غرفة نشطة؛ استأنفها أو أغلقها أولًا');const b=await body(req);const m=createMatch({...b,owner:u.owner},db);m.viewKey=token();db.rooms[m.id]=m;mark(m);await store.save();return send(res,201,{id:m.id,...projection(m,true)});
   }
   const match=p.match(/^\/api\/rooms\/([\w-]+)(?:\/(\w+))?$/);
   if(match){const [,id,op]=match,m=Object.hasOwn(db.rooms,id)?db.rooms[id]:null;if(m?.mode==='individual')throw Error('استخدم واجهة تحدي الأفراد لهذه الغرفة');if(!m)return send(res,404,{error:'انتهت الغرفة أو أُغلقت'});const judge=u?.owner===m.owner,viewer=safe(url.searchParams.get('key'),m.viewKey);if(!judge&&!viewer)throw Error('رابط الغرفة غير صالح');
    if(op==='events'&&req.method==='GET'){
     res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});res.write(`data: ${JSON.stringify(projection(m,judge&&!viewer))}\n\n`);const c={res,judge:judge&&!viewer};if(!clients.has(id))clients.set(id,new Set());clients.get(id).add(c);if(c.judge)monitorHost(req,res,scope,url,m.owner);res.on('close',()=>clients.get(id)?.delete(c));return;
    }
    if(req.method==='GET'&&!op)return send(res,200,projection(m,judge&&!viewer));
    if(!judge||viewer)throw Error('الشاشة المشتركة للعرض فقط');
    if(op==='share'){const link=`${origin}${gameBase}/display?room=${m.id}&key=${m.viewKey}`;return send(res,200,{url:link,qr:await QRCode.toDataURL(link,{margin:2,width:320,color:{dark:'#192D43',light:'#E8DCC4'}})})}
    if(op==='action'&&req.method==='POST'){
     const b=await body(req);
     if(typeof b.id!=='string'||b.id.length>100)throw Error('معرف إجراء مطلوب');
     if(m.platformMatch&&u.activeMatch!==m.platformMatch.sessionId)throw Error('انتهت جلسة المباراة في لعبون.');
     const working=clone(m),oldQuestion=current(m).id;
     if(!apply(working,b,db))return send(res,200,projection(m,true));
     if(b.type==='start'&&!m.platformMatch)working.platformMatch=await lifecycle.start(req,m.owner,m.id);
     db.rooms[id]=working;
     if(oldQuestion!==current(working).id){
      mark(working);
      await store.save();
     }
     publish(working);return send(res,200,projection(working,true));
    }
    if(op==='close'&&req.method==='POST'){
     const b=await body(req);
     if(b.confirm!==true)throw Error('تأكيد الإغلاق مطلوب');
     await lifecycle.finish(req,m.owner,m.platformMatch?.sessionId,m.phase==='finished'?'complete':'close');
     delete db.rooms[id];closeTeam(id);
     return send(res,200,{closed:true});
    }
   }
   if(p==='/api/assets'&&req.method==='POST'){auth(u);const image=await body(req,true);if(image.length>2*1024*1024)throw Error('الحد الأقصى للصورة 2 ميغابايت');const png=image.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),jpg=image[0]===255&&image[1]===216&&image[2]===255;if(!png&&!jpg)throw Error('صور PNG وJPEG فقط');const name='upload-'+createHash('sha256').update(image).digest('hex')+(png?'.png':'.jpg');if(store.writeAsset)await store.writeAsset(name,image);else await fs.writeFile(path.join(store.uploads,name),image);return send(res,200,{image:'/assets/'+name})}
   if(p==='/api/category'&&req.method==='POST'){
    auth(u);const b=await body(req),old=b.id&&db.categories.find(c=>c.id===b.id);if(old&&!canEdit(u,old))throw Error('لا تملك صلاحية تعديل الفئة');if(!b.name?.trim()||b.name.length>70)throw Error('اسم الفئة مطلوب وأقصاه 70 حرفًا');if(b.kind&&b.kind!=='normal')throw Error('لم يعد هناك بنك مستقل للأسئلة الفاصلة');if(b.image&&!/^\/assets\/[\w-]+\.(svg|png|jpg)$/.test(b.image))throw Error('استخدم رمزًا محليًا أو صورة مرفوعة');
    const c={id:old?.id||randomUUID(),name:b.name.trim(),description:String(b.description||'').slice(0,300),image:b.image||'/assets/category-1.svg',type:old?.type||(u.role==='admin'?'official':'private'),owner:old?.owner||u.owner,status:['visible','hidden'].includes(b.status)?b.status:'visible',kind:'normal',demo:old?.demo||false};
    if(c.type==='official'){if(old){c.classificationId=old.classificationId;c.order=old.order}placeCategory(db,c,b.classificationId??old?.classificationId,b.order)}
    c.originId=old?categoryOriginId(old,db):c.id;if(old)Object.assign(old,c);else db.categories.push(c);await store.save();return send(res,200,c);
   }
   if(p==='/api/category/delete'&&req.method==='POST'){const b=await body(req),c=db.categories.find(c=>c.id===b.id);if(!c||!canEdit(u,c)||!b.confirm)throw Error('الحذف يحتاج صلاحية وتأكيدًا');db.categories=db.categories.filter(x=>x.id!==c.id);db.questions=db.questions.filter(q=>q.categoryId!==c.id);await store.save();return send(res,200,{ok:true})}
   if(p==='/api/question'&&req.method==='POST'){
    const b=await body(req),c=db.categories.find(c=>c.id===b.categoryId);if(!c||!canEdit(u,c))throw Error('لا تملك صلاحية تعديل هذه الفئة');const old=b.id&&db.questions.find(q=>q.id===b.id);if(old&&old.categoryId!==c.id)throw Error('لا يمكن نقل السؤال بين الفئات');const q={id:old?.id||randomUUID(),categoryId:c.id,text:String(b.text||'').trim(),difficulty:b.difficulty||'متوسط',status:b.status||'visible',answers:(b.answers||[]).map(a=>({text:String(a.text||'').trim(),points:a.points,aliases:Array.isArray(a.aliases)?a.aliases.map(String):[],hint:String(a.hint||'')})),source:String(b.source||'').slice(0,500),demo:old?.demo||false};const errors=validateQuestion(q);if(errors.length)throw Error(errors.join('، '));q.answers.sort((a,b)=>b.points-a.points);if(db.questions.some(x=>x.id!==q.id&&x.categoryId===c.id&&norm(x.text)===norm(q.text)))throw Error('السؤال مكرر');if(old)Object.assign(old,q);else db.questions.push(q);await store.save();return send(res,200,q);
   }
   if(p==='/api/question/delete'&&req.method==='POST'){const b=await body(req),q=db.questions.find(q=>q.id===b.id),c=db.categories.find(c=>c.id===q?.categoryId);if(!c||!canEdit(u,c)||!b.confirm)throw Error('الحذف يحتاج صلاحية وتأكيدًا');db.questions=db.questions.filter(q=>q.id!==b.id);await store.save();return send(res,200,{ok:true})}
   if(p==='/api/publish'&&req.method==='POST'){
    auth(u);const b=await body(req),c=db.categories.find(c=>c.id===b.id);if(c?.type!=='private'||c.owner!==u.owner)throw Error('طلب النشر للفئات الخاصة بك فقط');const questions=db.questions.filter(q=>q.categoryId===c.id&&q.status==='visible');if(questions.length<3)throw Error('يلزم ثلاثة أسئلة متاحة');if(db.requests.some(r=>r.categoryId===c.id&&r.status==='pending'))throw Error('يوجد طلب قيد المراجعة');const r={id:randomUUID(),owner:u.owner,categoryId:c.id,category:clone(c),questions:clone(questions),status:'pending',createdAt:Date.now()};db.requests.push(r);await store.save();return send(res,200,r);
   }
   if(p==='/api/review'&&req.method==='POST'){
    admin(u);const b=await body(req),r=db.requests.find(r=>r.id===b.id&&r.status==='pending');if(!r)throw Error('الطلب غير متاح');if(b.approve){const id=`community-${r.categoryId}`;db.categories=db.categories.filter(c=>c.id!==id);db.questions=db.questions.filter(q=>q.categoryId!==id);const originId=categoryOriginId(r.category,db);db.categories.push({...r.category,id,type:'community',originId,sourceCategoryId:r.categoryId,approvedAt:Date.now(),version:r.id});db.questions.push(...r.questions.map(q=>({...questionSnapshot(q,r.category,db),id:`${id}-${q.id}`,categoryId:id})));r.status='approved'}else{if(!b.reason?.trim())throw Error('سبب الرفض مطلوب');r.status='rejected';r.reason=b.reason}await store.save();return send(res,200,r);
   }
   if(p==='/api/community/hide'&&req.method==='POST'){admin(u);const b=await body(req),c=db.categories.find(c=>c.id===b.id&&c.type==='community');if(!c)throw Error('فئة غير موجودة');c.status=b.hidden?'hidden':'visible';await store.save();return send(res,200,c)}
   if(p==='/api/card'&&req.method==='POST'){
    admin(u);const b=await body(req),base=cardDefaults.find(c=>c.effect===b.effect);if(!base||!b.name?.trim()||b.name.length>40)throw Error('اسم أو تأثير غير صالح');const constraints={double:[2,5],time:[1,120],shield:[1,1],fourth:[4,4],freeze:[5,45],steal:[1,1],hint:[1,1],extra:[1,1]};const [min,max]=constraints[b.effect];if(!Number.isInteger(b.value)||b.value<min||b.value>max)throw Error(`قيمة التأثير بين ${min} و${max}`);const old=db.cards.find(c=>c.id===b.id),c={...base,id:old?.id||randomUUID(),name:b.name,icon:String(b.icon||base.icon).slice(0,8),description:String(b.description||base.description).slice(0,300),value:b.value,enabled:!!b.enabled,demo:old?.demo||false};if(old)Object.assign(old,c);else db.cards.push(c);await store.save();return send(res,200,c)
   }
   if(p==='/api/card/delete'&&req.method==='POST'){admin(u);const b=await body(req);if(!b.confirm)throw Error('تأكيد مطلوب');db.cards=db.cards.filter(c=>c.id!==b.id);await store.save();return send(res,200,{ok:true})}
   if(p==='/api/excel/template'){auth(u);res.setHeader('Content-Disposition','attachment; filename="addadha-template.xlsx"');return send(res,200,await workbook(db.categories,[],true),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
   if(p==='/api/excel/preview'&&req.method==='POST'){
    auth(u);if(url.searchParams.get('tie')==='true')throw Error('أُلغي مسار استيراد الفاصل المستقل؛ الفاصل من فئات المباراة');const buffer=await body(req,true),report=await parseWorkbook(buffer,db,u);const id=token();previews.set(id,{report,owner:u.owner,role:u.role,expires:Date.now()+10*60*1000});return send(res,200,{id,...report});
   }
   if(p==='/api/excel/import'&&req.method==='POST'){
    auth(u);const b=await body(req),preview=previews.get(b.id);if(!preview||preview.owner!==u.owner||preview.role!==u.role||preview.expires<Date.now())throw Error('انتهت صلاحية المعاينة');const r=preview.report;if(r.newCategories.length&&!b.createCategories)throw Error('إنشاء الفئات الجديدة يحتاج تأكيدًا صريحًا');if(b.update&&!b.confirmUpdate)throw Error('استبدال الأسئلة يحتاج تأكيدًا');let added=0,updated=0,skipped=0;
    for(const item of [...r.valid,...(b.update?r.duplicates:[])]){let c=db.categories.find(c=>norm(c.name)===norm(item.categoryName)&&c.kind!=='tiebreak'&&canEdit(u,c));if(!c){c={id:randomUUID(),name:item.categoryName,type:u.role==='admin'?'official':'private',owner:u.owner,status:'visible',kind:'normal',description:'',image:'/assets/category-1.svg',demo:false};placeCategory(db,c,b.classificationId);db.categories.push(c)}if(!canEdit(u,c))throw Error('الصلاحية تغيرت');const q={...item,categoryId:c.id,answers:[...item.answers].sort((a,b)=>b.points-a.points)};delete q.rows;delete q.categoryName;delete q.existingId;const old=db.questions.find(x=>x.categoryId===c.id&&norm(x.text)===norm(q.text));if(old){if(b.update&&item.existingId===old.id){Object.assign(old,{...q,id:old.id,demo:old.demo});updated++}else skipped++}else{db.questions.push(q);added++}}
    previews.delete(b.id);await store.save();return send(res,200,{added,updated,skipped:skipped+(b.update?0:r.duplicates.length),invalid:r.errors.length});
   }
   if(p.startsWith('/api/'))return send(res,404,{error:'المسار غير موجود'});
   if(req.method!=='GET')return send(res,405,{error:'الطريقة غير مسموحة'});
   if(p==='/admin'&&!cloud&&u?.role!=='admin')return send(res,403,{error:'صلاحية مدير اللعبة مطلوبة'});
   const page=p==='/admin'?'admin.html':p==='/individual'?'individual.html':p==='/'||p==='/display'?'index.html':null;
   const asset=/^\/assets\/(upload-[a-f0-9]{64}\.(?:png|jpg))$/.exec(p);
   const rel=page||p.slice(1);
   const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.wav':'audio/wav','.txt':'text/plain; charset=utf-8','.ttf':'font/ttf'};
   const ext=path.extname(rel);
   if(!page&&(ext==='.html'||!mime[ext]||!/^\w[\w/.-]*$/.test(rel)||rel.split('/').some(part=>part==='..'||part==='.')))return send(res,404,{error:'المسار غير موجود'});
   const shipped=path.join(root,'public',rel);
   const data=asset?await (store.readAsset?store.readAsset(asset[1]):fs.readFile(path.join(store.uploads,asset[1]))).catch(error=>{
    if(error.code!=='ENOENT'&&error.code!==404)throw error;
    return fs.readFile(shipped);
   }):await fs.readFile(shipped);
   if(cloud&&page)return send(res,200,data.toString('utf8').replace('<html ','<html data-runtime="firebase" '),mime[ext]);
   return send(res,200,data,mime[ext]);
  }catch(e){if(cloud&&(e.statusCode>=500||Number.isInteger(e.code)))throw e;if(rollback){for(const key of Object.keys(db))delete db[key];Object.assign(db,rollback)}if(!res.headersSent)send(res,e.code==='ENOENT'?404:400,{error:e.message});else res.end()}};
  // All mutations, reads and timeouts are serialized; a single server owns the room.
  return queue=queue.then(run,run);
 }
 const idleRoomMs=72*60*60_000;
 function advance(){
   const now=Date.now();
   for(const m of Object.values(db.rooms)){
    if(m.platformMatch?.expiresAt<=now||(now-m.updatedAt>idleRoomMs&&m.phase!=='running')){
     closeTeam(m.id);
     individuals.closeRoom(m.id);
     delete db.rooms[m.id];
     continue;
    }
    const individual=m.mode==='individual';
    if(individual?individuals.expire(m,now):expire(m,now)){
     m.revision++;m.updatedAt=now;
     if(individual)individuals.publish(m);else publish(m);
    }
   }
   for(const [id,preview]of previews)if(preview.expires<now)previews.delete(id);
 }
 const tick=cloud?undefined:setInterval(()=>{queue=queue.then(advance).catch(console.error)},200);
 const heartbeat=cloud?undefined:setInterval(()=>{individuals.heartbeat();for(const set of clients.values())for(const c of set)c.res.write(': heartbeat\n\n')},15000);
 return {handle,advance,publicBoard:publicMatch,close(){clearInterval(tick);clearInterval(heartbeat);individuals.close();for(const set of clients.values())for(const c of set)c.res.end();}};
}
