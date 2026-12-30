import {randomUUID} from 'node:crypto';
import {answerNorm} from './answer-matching.mjs';

const defaults = [
  ['geography','الدول والجغرافيا','الدول والمدن','السفر والسياحة','الجغرافيا'],
  ['sport','الرياضة','الدوري السعودي','كرة القدم'], ['religion','الدين'], ['culture','الثقافة العامة'],
  ['screen','الأفلام والمسلسلات'], ['games','الألعاب والكرتون'],
  ['food','الأكل والشرب','الأطعمة والمشروبات'], ['tech','التقنية','التقنية والتكنولوجيا'],
  ['shopping','التسوق'], ['nature','الطبيعة','الحيوانات والطبيعة'],
  ['heritage','التراث','المملكة العربية السعودية','المجتمع والعادات'],
  ['daily','الحياة اليومية','المهن والوظائف'], ['entertainment','الترفيه'],
  ['language','اللغة'], ['events','المناسبات','المناسبات والتجمعات العائلية']
];
const fallbackId = 'classification-uncategorized';
const byName = new Map(defaults.flatMap(([key,...names]) => names.map(name => [answerNorm(name), `classification-${key}`])));

export const officialCategory = c => c?.type === 'official' && c.kind !== 'tiebreak';
export const compareOrder = (a,b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name,'ar') || a.id.localeCompare(b.id);
const nextOrder = records => Math.min(1_000_000, Math.max(0, ...records.map(record => record.order ?? 0)) + 10);

function fallback(db) {
  let group = db.classifications.find(c => c.id === fallbackId || answerNorm(c.name) === answerNorm('غير مصنف'));
  if (!group) {
    group = {id:fallbackId,name:'غير مصنف',order:nextOrder(db.classifications),status:'visible',image:'',symbol:''};
    db.classifications.push(group);
  }
  return group;
}

export function migrateClassifications(db) {
  if (!Array.isArray(db.classifications)) {
    db.classifications = defaults.map(([key,name],index) => ({
      id:`classification-${key}`,name,order:(index+1)*10,status:'visible',image:'',symbol:''
    }));
  }
  const known = new Set(db.classifications.map(group => group.id));
  for (const category of db.categories.filter(officialCategory)) {
    if (!known.has(category.classificationId)) {
      const suggested = byName.get(answerNorm(category.name));
      category.classificationId = known.has(suggested) ? suggested : fallback(db).id;
      known.add(category.classificationId);
    }
    if (!Number.isSafeInteger(category.order)) category.order = nextCategoryOrder(db,category.classificationId);
  }
}

function nextCategoryOrder(db, id) {
  return nextOrder(db.categories.filter(c => officialCategory(c) && c.classificationId === id));
}

function readOrder(value, defaultValue) {
  if (value === undefined) return defaultValue;
  if (!Number.isSafeInteger(value) || value < 0 || value > 1_000_000) throw Error('الترتيب يجب أن يكون عددًا صحيحًا بين 0 و1000000');
  return value;
}

export function categoryClassification(db, requestedId) {
  if (requestedId == null || requestedId === '') return fallback(db).id;
  if (!db.classifications.some(group => group.id === requestedId)) throw Error('اختر تصنيفًا موجودًا');
  return requestedId;
}

export function placeCategory(db, category, requestedId, order) {
  if (!officialCategory(category)) return;
  const id = categoryClassification(db, requestedId);
  const defaultOrder = category.classificationId === id ? category.order : nextCategoryOrder(db,id);
  const position = readOrder(order, defaultOrder);
  Object.assign(category, {classificationId:id,order:position});
}

export function saveClassification(db, fields) {
  const old = fields.id == null ? null : db.classifications.find(group => group.id === fields.id);
  if (fields.id != null && !old) throw Error('التصنيف غير موجود');
  const name = String(fields.name ?? '').trim();
  if (!answerNorm(name) || name.length > 70) throw Error('اسم التصنيف مطلوب، بحد أقصى 70 حرفًا');
  if (db.classifications.some(group => group.id !== old?.id && answerNorm(group.name) === answerNorm(name))) throw Error('اسم التصنيف موجود بالفعل');
  const status = fields.status ?? old?.status ?? 'visible';
  if (!['visible','hidden'].includes(status)) throw Error('حالة التصنيف غير صالحة');
  const image = fields.image ?? old?.image ?? '';
  if (typeof image !== 'string' || (image && !/^\/assets\/(?:upload-[a-f0-9]{64}\.(?:png|jpg)|category-(?:[1-9]|1[0-5])\.svg)$/.test(image))) throw Error('اختر صورة غلاف صالحة');
  const symbol = String(fields.symbol ?? old?.symbol ?? '').trim();
  if (symbol.length > 16) throw Error('الرمز طويل جدًا');
  const order = readOrder(fields.order,old?.order ?? nextOrder(db.classifications));
  const group = {id:old?.id ?? randomUUID(),name,status,image,symbol,order};
  if (old) Object.assign(old,group); else db.classifications.push(group);
  return group;
}

export function deleteClassification(db,id) {
  if (!db.classifications.some(group => group.id === id)) throw Error('التصنيف غير موجود');
  if (db.categories.some(c => officialCategory(c) && c.classificationId === id)) throw Error('انقل الفئات التابعة قبل حذف التصنيف');
  db.classifications = db.classifications.filter(group => group.id !== id);
}

export function moveClassifiedCategories(db, ids, target) {
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) throw Error('حدد فئة واحدة على الأقل');
  if (!db.classifications.some(group => group.id === target)) throw Error('اختر تصنيفًا موجودًا');
  const lookup = new Map(db.categories.map(c => [c.id,c]));
  const moving = ids.map(id => lookup.get(id));
  if (!moving.every(officialCategory)) throw Error('يمكن نقل الفئات الرسمية فقط');
  const changed = moving.filter(c => c.classificationId !== target).sort(compareOrder);
  let order = nextCategoryOrder(db,target);
  for (const category of changed) {
    Object.assign(category,{classificationId:target,order});
    order = Math.min(1_000_000,order+10);
  }
  return changed.length;
}

export function classificationCatalog(db, playable, forAdmin) {
  const counts = new Map();
  if (forAdmin) {
    const questions = new Map();
    for (const q of db.questions) questions.set(q.categoryId,(questions.get(q.categoryId) || 0)+1);
    for (const c of db.categories.filter(officialCategory)) {
      const record = counts.get(c.classificationId) || {categoryCount:0,questionCount:0};
      record.categoryCount++;
      record.questionCount += questions.get(c.id) || 0;
      counts.set(c.classificationId,record);
    }
  }
  const used = new Set(playable.filter(officialCategory).map(c => c.classificationId));
  return db.classifications.filter(group => forAdmin || (group.status === 'visible' && used.has(group.id)))
    .sort(compareOrder).map(group => forAdmin ? {...group,categoryCount:0,questionCount:0,...counts.get(group.id)} : group);
}
