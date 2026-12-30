import {individualQuestionValid} from './answer-matching.mjs';
import {officialCategory,compareOrder} from './classifications.mjs';
// Stable identity connects an author's draft to its approved public snapshot.
// Legacy records are resolved in memory; no bulk migration or record deletion.
export function categoryOriginId(category,db){
 if(category.originId)return category.originId;
 if(category.type==='community')return category.sourceCategoryId||db?.requests?.find(r=>r.id===category.version)?.categoryId||(category.id.startsWith('community-')?category.id.slice('community-'.length):category.id);
 return category.id;
}
export function questionOriginId(question,db){
 if(question.originQuestionId)return question.originQuestionId;
 const category=db.categories.find(c=>c.id===question.categoryId);
 if(category?.type==='community'&&question.id.startsWith(category.id+'-'))return question.id.slice(category.id.length+1);
 return question.id;
}
export function historyQuestionId(id,db,snapshots=[]){
 const question=snapshots.find(q=>q.id===id)||db.questions.find(q=>q.id===id);
 if(question)return questionOriginId(question,db);
 // Keep history effective for older approved questions removed by a new revision.
 const category=db.categories.filter(c=>c.type==='community'&&id.startsWith(c.id+'-')).sort((a,b)=>b.id.length-a.id.length)[0];
 return category?id.slice(category.id.length+1):id;
}
export function accountHistory(db,owner){
 const result={};for(const [id,time]of Object.entries(db.history[owner]||{})){const key=historyQuestionId(id,db);result[key]=Math.max(result[key]||0,time)}return result;
}
export function markShownQuestion(db,owner,question,time){const history=db.history[owner]||=( {} );const key=questionOriginId(question,db);history[key]=Math.max(history[key]||0,time)}
export function questionSnapshot(question,category,db){return {...structuredClone(question),originCategoryId:categoryOriginId(category,db),originQuestionId:questionOriginId(question,db)}}
export function availableCategories(db,owner,minimum=3){
 const groups=db.classifications && new Map(db.classifications.map(group=>[group.id,group]));
 const active=db.categories.filter(c=>c.kind!=='tiebreak'&&c.status==='visible'&&(!groups||!officialCategory(c)||groups.get(c.classificationId)?.status==='visible'));
 const published=new Set(active.filter(c=>c.type==='community').map(c=>categoryOriginId(c,db)));
 const counts=new Map(),activeIds=new Set(active.map(c=>c.id));
 for(const q of db.questions){if(!activeIds.has(q.categoryId))continue;const entry=counts.get(q.categoryId)||{count:0,total:0};entry.total++;if(minimum===2?individualQuestionValid(q):q.status==='visible')entry.count++;counts.set(q.categoryId,entry)}
 const chosen=new Map(),priority={official:0,community:1,private:2};
 for(const c of active){if(c.type==='private'&&(c.owner!==owner||published.has(categoryOriginId(c,db))))continue;
  if(!['official','community','private'].includes(c.type))continue;
  const tally=counts.get(c.id);if(!tally||tally.count<minimum)continue;
  const originId=categoryOriginId(c,db),old=chosen.get(originId),candidate={...c,originId,...tally};
  if(!old||priority[c.type]<priority[old.type]||(c.type==='community'&&(c.approvedAt||0)>(old.approvedAt||0)))chosen.set(originId,candidate);
 }
 return [...chosen.values()].sort((a,b)=>priority[a.type]-priority[b.type]||
  (groups&&a.type==='official'&&b.type==='official'?compareOrder(groups.get(a.classificationId),groups.get(b.classificationId))||compareOrder(a,b):0));
}
export function publicationInfo(category,db){
 const originId=categoryOriginId(category,db),community=db.categories.find(c=>c.type==='community'&&c.status==='visible'&&categoryOriginId(c,db)===originId);
 const request=db.requests.filter(r=>r.categoryId===originId).sort((a,b)=>b.createdAt-a.createdAt)[0];
 return {originId,publicationStatus:community?'published':request?.status==='pending'?'pending':request?.status==='rejected'?'rejected':'private',publicationRequestStatus:request?.status||null};
}
