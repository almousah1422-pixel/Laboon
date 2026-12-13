// One-time catalogue rename. Never migrates entitlements or touches production.
import {parseArgs,isDeepStrictEqual} from 'node:util';
import {writeFileSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {pathToFileURL} from 'node:url';
const oldId='secret-hitler',newId='al-taghia';
const terms=[['هتلر السري','الطاغية'],['هتلر','الطاغية'],['الليبراليين','الجمهوريين'],['الليبراليون','الجمهوريون'],['ليبرالية','جمهورية'],['ليبرالي','جمهوري'],['الفاشيين','الانقلابيين'],['الفاشيون','الانقلابيون'],['فاشية','انقلابية'],['فاشي','انقلابي']];
function rename(value){
 if(typeof value==='string'){
  // Keep immutable image URLs and existing artwork byte-for-byte.
  if(/(?:firebasestorage\.googleapis\.com|storage\.googleapis\.com)/.test(value))return value;
  for(const [a,b] of terms)value=value.split(a).join(b);
  return value.split(oldId).join(newId);
 }
 if(Array.isArray(value))return value.map(rename);
 if(value&&Object.getPrototypeOf(value)===Object.prototype)return Object.fromEntries(Object.entries(value).map(([k,v])=>[k===oldId?newId:k,rename(v)]));
 return value;
}
export async function renameDevelopmentGame(db,{project,backup,apply=false}){
 const local=project==='demo-laboon-local'&&Boolean(process.env.FIRESTORE_EMULATOR_HOST);
 if(project!=='laboon-dev-dmm-2026'&&!local)throw Error('Only the approved development project or demo emulator is allowed.');
 if(project==='laboon-dev-dmm-2026'&&process.env.FIRESTORE_EMULATOR_HOST)throw Error('Cloud target cannot use emulator settings.');
 if(db.projectId!==project)throw Error('Firestore project mismatch.');
 if(apply&&(!backup||!isAbsolute(backup)))throw Error('An absolute backup path is required before applying.');
 const fixed=await db.getAll(...[`games/${oldId}`,`games/${newId}`,`gameSettings/${oldId}`,`gameSettings/${newId}`,'siteContent/main','seoSettings/main'].map(p=>db.doc(p)));
 const [oldGame,newGame,oldSettings,newSettings,site,seo]=fixed;
 if(!oldGame.exists){if(newGame.exists)return{alreadyRenamed:true};throw Error('The old catalogue document is absent.');}
 if(newGame.exists||newSettings.exists)throw Error('New ID already exists: refusing to overwrite it.');
 // List parent IDs only; read exclusively the obsolete game's subscription doc.
 // This avoids adding an index or fetching any other game's subscription data.
 const parents=await db.collection('subscriptions').listDocuments();
 const obsoleteSubs=parents.length?(await db.getAll(...parents.map(p=>p.collection('games').doc(oldId)))).filter(s=>s.exists):[];
 const [codes,batches,roles]=await Promise.all([
  db.collection('activationCodes').where('gameIds','array-contains',oldId).get(),
  db.collection('codeBatches').where('gameIds','array-contains',oldId).get(),
  db.collection('adminRoles').where('gameIds','array-contains',oldId).get(),
 ]);
 // Refuse a mixed batch: silently disabling it would affect other games.
 if([...codes.docs,...batches.docs].some(s=>s.get('gameIds').some(id=>id!==oldId)))throw Error('Mixed old-game code batch requires a separate reviewed decision; nothing was written.');
 const changes=[
  {path:`games/${newId}`,data:{...rename(oldGame.data()),name:'الطاغية'}},
  {path:oldGame.ref.path,data:null},
 ];
 if(oldSettings.exists)changes.push({path:`gameSettings/${newId}`,data:rename(oldSettings.data())},{path:oldSettings.ref.path,data:null});
 if(site.exists){const next=rename(site.data());if(!isDeepStrictEqual(next,site.data()))changes.push({path:site.ref.path,data:next});}
 if(seo.exists){const next=rename(seo.data());if(!isDeepStrictEqual(next,seo.data()))changes.push({path:seo.ref.path,data:next});}
 // Old entitlements are cancelled, never granted under the new identifier.
 for(const sub of obsoleteSubs)changes.push({path:sub.ref.path,data:null});
 for(const code of codes.docs)if(code.get('status')==='unused')changes.push({path:code.ref.path,data:{...code.data(),status:'disabled',revision:(code.get('revision')||0)+1}});
 for(const role of roles.docs)changes.push({path:role.ref.path,data:{...role.data(),gameIds:role.get('gameIds').map(id=>id===oldId?newId:id),revision:(role.get('revision')||0)+1}});
 const watched=[...fixed,...obsoleteSubs,...codes.docs,...batches.docs,...roles.docs];
 const summary={project,oldId,newId,changes:changes.map(c=>({path:c.path,action:c.data===null?'delete':'set'})),cancelledSubscriptions:obsoleteSubs.length,disabledCodes:codes.docs.filter(s=>s.get('status')==='unused').length};
 if(!apply)return summary;
 if(changes.length>450)throw Error('Too many writes for one reviewed transaction.');
 writeFileSync(backup,JSON.stringify({project,createdAt:new Date().toISOString(),documents:watched.map(s=>({path:s.ref.path,exists:s.exists,data:s.data()??null})),summary},null,2),{flag:'wx'});
 await db.runTransaction(async tx=>{
  const current=await tx.getAll(...watched.map(s=>s.ref));
  for(let i=0;i<current.length;i++)if(current[i].exists!==watched[i].exists||current[i].updateTime?.toMillis()!==watched[i].updateTime?.toMillis())throw Error('Data changed since backup; refusing stale rename.');
  for(const change of changes)if(change.data===null)tx.delete(db.doc(change.path));else tx.set(db.doc(change.path),change.data);
 });
 return{...summary,applied:true,backup};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {values}=parseArgs({options:{project:{type:'string'},backup:{type:'string'},apply:{type:'boolean',default:false}}});
 if(!['laboon-dev-dmm-2026','demo-laboon-local'].includes(values.project))throw Error('Explicit approved --project is required.');
 const app=initializeApp({projectId:values.project});const db=getFirestore(app);
 try{console.log(JSON.stringify(await renameDevelopmentGame(db,{project:values.project,backup:values.backup,apply:values.apply}),null,2));}
 finally{await db.terminate();await deleteApp(app);}
}
