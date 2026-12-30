import {gameAsset} from './paths.js';
import {classificationMark,categorySearchKey} from './classification-picker.js';

export function classificationOptions(groups, esc, selected='', empty='اختر تصنيفًا') {
  const initial = empty ? `<option value="">${esc(empty)}</option>` : '';
  return initial+groups.map(group=>`<option value="${esc(group.id)}" ${group.id===selected?'selected':''}>${esc(group.name)}${group.status==='hidden'?' (مخفي)':''}</option>`).join('');
}

export function classificationList(groups,{esc,btn}) {
  return `<div class="actions">${btn('إضافة تصنيف','editClassification','primary')}</div>
    ${groups.map(group=>`<div class="content-entry classification-entry">
      <div><h3 class="classification-heading">${classificationMark(group,esc)}${esc(group.name)} <span class="badge">${group.status==='visible'?'ظاهر':'مخفي'}</span></h3>
      <p>${group.categoryCount} فئة · ${group.questionCount} سؤال · ترتيب ${group.order}</p></div>
      ${btn('الفئات','classificationCategories:'+group.id,'small')}
      ${btn('تعديل','editClassification:'+group.id,'small')}
      ${btn(group.status==='visible'?'إخفاء':'إظهار','toggleClassification:'+group.id,'small')}
      ${btn('حذف','deleteClassification:'+group.id,'danger small',group.categoryCount>0)}
      ${group.categoryCount>0?'<p class="muted classification-constraint">انقل الفئات التابعة قبل الحذف.</p>':''}
    </div>`).join('') || '<p class="empty">أضف تصنيفًا لتنظيم الفئات الرسمية.</p>'}`;
}

export function officialCategoryList({groups,categories,filter,search,esc,btn}) {
  const groupById = new Map(groups.map((group,index)=>[group.id,{...group,index}]));
  const visible = categories.filter(c=>(!filter||c.classificationId===filter) && categorySearchKey(c.name).includes(categorySearchKey(search)))
    .sort((a,b)=>(groupById.get(a.classificationId)?.index??Infinity)-(groupById.get(b.classificationId)?.index??Infinity) || a.order-b.order || a.name.localeCompare(b.name,'ar'));
  return `<div class="actions">${btn('إضافة فئة','editCategory','primary')}</div>
    <div class="classification-filters"><label>التصنيف<select id="classificationFilter">${classificationOptions(groups,esc,filter,'جميع التصنيفات')}</select></label>
    <label>بحث عن فئة<input id="search" type="search" value="${esc(search)}"></label></div>
    ${visible.length?`<form id="moveCategoriesForm" class="classification-move">
      <div class="classification-filters"><label>نقل الفئات المحددة إلى<select name="classificationId" required>${classificationOptions(groups,esc)}</select></label><div><button type="submit" disabled>نقل المحدد</button> <span data-move-count aria-live="polite">0 محددة</span></div></div>
      ${visible.map(c=>`<div class="content-entry"><div>
        <label class="classification-checkbox"><input type="checkbox" name="categoryIds" value="${esc(c.id)}" aria-label="تحديد ${esc(c.name)} للنقل"> <strong>${esc(c.name)}</strong></label>
        <p>${esc(groupById.get(c.classificationId)?.name)} · ${c.status==='visible'?'ظاهرة':'مخفية'} · ${c.count} متاح / ${c.total} إجمالي · ترتيب ${c.order}</p>
        ${c.description?`<p>${esc(c.description)}</p>`:''}</div>
        ${btn('الأسئلة','categoryQuestions:'+c.id,'small')}${btn('تعديل','editCategory:'+c.id,'small')}${btn('حذف','deleteCategory:'+c.id,'danger small')}</div>`).join('')}
    </form>`:categories.length?'<p class="empty">لا توجد فئات تطابق التصفية.</p>':'<p class="empty">أضف فئتك الأولى: سؤالان للأفراد، وثلاثة للفرق.</p>'}`;
}

export function bindCategoryMove(form,{api,toast,refresh}) {
  if (!form) return;
  const button = form.querySelector('button[type=submit]');
  const count = form.querySelector('[data-move-count]');
  // The content manager creates its action buttons without a type.
  for (const action of form.querySelectorAll('[data-action]')) action.type='button';
  const update = () => {
    const selected = new FormData(form).getAll('categoryIds').length;
    count.textContent = `${selected} محددة`;
    button.disabled = selected===0;
  };
  form.onchange=update;
  form.onsubmit=async event=>{
    event.preventDefault();
    const data=new FormData(form),categoryIds=data.getAll('categoryIds');
    if (button.disabled || !categoryIds.length) return;
    button.disabled=true;
    try {
      const result=await api('/classification/move',{categoryIds,classificationId:data.get('classificationId')});
      await refresh();
      toast(result.moved ? `نُقلت ${result.moved} فئة` : 'الفئات المحددة موجودة في هذا التصنيف');
    } catch(error) { toast(error.message); }
    finally { update(); }
  };
}

export function editClassification(group,{$,esc,modal,api,toast,refresh}) {
  const c=group || {};
  modal(`<h2>${c.id?'تعديل التصنيف':'تصنيف جديد'}</h2><form id="classificationForm">
    <label>اسم التصنيف<input name="name" value="${esc(c.name)}" required maxlength="70"></label>
    <div class="classification-filters">
      <label>ترتيب الظهور<input name="order" type="number" min="0" max="1000000" placeholder="يضاف في النهاية" value="${c.order??''}"></label>
      <label>الحالة<select name="status"><option value="visible">ظاهر</option><option value="hidden" ${c.status==='hidden'?'selected':''}>مخفي</option></select></label>
    </div>
    <label>رمز اختياري<input name="symbol" maxlength="16" value="${esc(c.symbol)}" placeholder="مثل ⚽"></label>
    <label>صورة اختيارية (PNG أو JPEG، حتى 2 ميغابايت)<input id="classificationImage" type="file" accept="image/png,image/jpeg"></label>
    ${c.image?`<img src="${esc(gameAsset(c.image))}" class="category-cover-preview" alt="الصورة الحالية"><label class="classification-checkbox"><input name="removeImage" type="checkbox"> إزالة الصورة الحالية</label>`:''}
    <button class="primary" type="submit">حفظ التصنيف</button></form>`);
  const form=$('#classificationForm');
  form.onsubmit=async event=>{
    event.preventDefault();
    const submit=form.querySelector('[type=submit]');
    if (submit.disabled) return;
    submit.disabled=true;
    try {
      const {name,status,order,symbol,removeImage}=Object.fromEntries(new FormData(form));
      const file=$('#classificationImage').files[0];
      let image=removeImage?'':c.image||'';
      if (file) {
        if (!['image/png','image/jpeg'].includes(file.type)) throw Error('اختر صورة PNG أو JPEG');
        if (file.size>2*1024*1024) throw Error('حجم الصورة يتجاوز 2 ميغابايت');
        image=(await api('/assets',await file.arrayBuffer(),true)).image;
      }
      await api('/classification',{id:c.id,name,status,symbol,image,order:order===''?undefined:Number(order)});
      $('#modal').close();
      await refresh();
    } catch(error) { toast(error.message); }
    finally { submit.disabled=false; }
  };
}
