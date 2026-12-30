import {gameAsset} from './paths.js';
import {allocateCategoryQuestions} from './category-allocation.js';

export function categorySelectionPlan(catalog, selected, total, esc) {
  const byId = new Map(catalog.playableCategories.map(category => [category.id, category]));
  const categories = selected.map(id => byId.get(id));
  const {error, quotas} = allocateCategoryQuestions(categories, total);
  const details = error || categories.map((category,index) => `${category.name} (${quotas[index]})`).join(' · ');
  return {ready:!error,html:`<p class="${error?'note':'muted'}" role="status">${esc(details)}</p>`};
}

export function categorySearchKey(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase()
    .replace(/[\u064B-\u065F\u0670ـ]/g,'').replace(/[أإآٱ]/g,'ا')
    .replace(/ى/g,'ي').replace(/ة/g,'ه').trim();
}

export function classificationMark(group, esc) {
  if (group.image) return `<img class="classification-mark" src="${esc(gameAsset(group.image))}" alt="" loading="lazy">`;
  if (group.symbol) return `<span class="classification-mark" aria-hidden="true">${esc(group.symbol)}</span>`;
  return '';
}

export function categoryPickerHTML({catalog, selected, filters, esc, mode}) {
  const available = catalog.playableCategories || [];
  const byGroup = new Map();
  for (const category of available.filter(c => c.type === 'official')) {
    if (!byGroup.has(category.classificationId)) byGroup.set(category.classificationId,[]);
    byGroup.get(category.classificationId).push(category);
  }
  const groups = (catalog.classifications || []).filter(g => g.status === 'visible' && byGroup.has(g.id));
  if (!groups.some(group => group.id === filters.classificationId)) filters.classificationId = '';
  const selectedIds = new Set(selected);
  const card = c => {
    const marked = selectedIds.has(c.id);
    const action = mode === 'teams' ? `data-action="select:${esc(c.id)}"` : `data-select="${esc(c.id)}"`;
    return `<button type="button" class="category${marked?' selected':''}" ${action} aria-pressed="${marked}" data-category-name="${esc(categorySearchKey(c.name))}"><img ${c.coverAspect==='16:9'?'class="category-cover-wide"':''} src="${esc(gameAsset(c.image || '/assets/category-1.svg'))}" alt="" loading="lazy"><div class="cat-text"><b>${esc(c.name)}</b>${mode==='teams'?`<p>${esc(c.description)}</p>`:''}<small>${c.count} سؤال</small></div></button>`;
  };
  const controls = groups.length ? `<div class="classification-filters">
      <label>البحث في الفئات الرسمية<input type="search" data-official-search value="${esc(filters.query)}" placeholder="اسم الفئة"></label>
      <label>التصنيف<select data-official-filter><option value="">جميع التصنيفات</option>${groups.map(g=>`<option value="${esc(g.id)}" ${filters.classificationId===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label>
    </div>` : '';
  const official = `<section class="category-section" data-category-type="official"><h3>الفئات الرسمية</h3>${controls}
    ${groups.map(group=>`<section class="classification-group" data-classification-id="${esc(group.id)}"><h4 class="classification-heading">${classificationMark(group,esc)}${esc(group.name)}</h4><div class="grid categories">${byGroup.get(group.id).map(card).join('')}</div></section>`).join('')}
    <p class="muted" data-official-empty role="status" ${groups.length?'hidden':''}>${groups.length?'لا توجد فئات تطابق البحث.':'لا توجد فئات رسمية متاحة للعب حاليًا.'}</p></section>`;
  const otherSections = [['community','الفئات المجتمعية'],['private','فئاتي الخاصة']].map(([type,title])=>{
    const categories = available.filter(c=>c.type===type);
    if (!categories.length && type==='private' && mode==='teams') return '';
    return `<section class="category-section" data-category-type="${type}"><h3>${title}</h3><div class="grid categories">${categories.map(card).join('')}</div>${!categories.length&&mode==='teams'?'<p class="muted">لا توجد فئات متاحة في هذا القسم حاليًا.</p>':''}</section>`;
  });
  return official+otherSections.join('');
}

export function bindCategoryPicker(root, filters) {
  const official = root.querySelector('[data-category-type="official"]');
  const search = official?.querySelector('[data-official-search]');
  if (!search) return;
  const dropdown = official.querySelector('[data-official-filter]');
  const groups = [...official.querySelectorAll('[data-classification-id]')].map(section=>({
    section,cards:[...section.querySelectorAll('[data-category-name]')]
  }));
  const empty = official.querySelector('[data-official-empty]');
  const apply = () => {
    filters.query = search.value;
    filters.classificationId = dropdown.value;
    const query = categorySearchKey(filters.query);
    let found = false;
    for (const {section,cards} of groups) {
      const inGroup = !filters.classificationId || filters.classificationId===section.dataset.classificationId;
      let visible = false;
      for (const card of cards) {
        card.hidden = !inGroup || !card.dataset.categoryName.includes(query);
        if (!card.hidden) visible = true;
      }
      section.hidden = !visible;
      if (visible) found = true;
    }
    empty.hidden = found;
  };
  search.oninput = dropdown.onchange = apply;
  apply();
}
