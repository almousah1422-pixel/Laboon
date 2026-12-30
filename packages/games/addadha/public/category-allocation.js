export function allocateCategoryQuestions(categories, total) {
  if (!categories.length) return {error:'اختر فئة واحدة على الأقل', quotas:[]};
  const minimum = Math.floor(total / categories.length);
  const quotas = categories.map(() => minimum);
  const short = categories.filter(category => category.count < minimum);
  if (short.length) {
    return {error:`تحتاج كل فئة مختارة إلى ${minimum} سؤال على الأقل. الفئات التي تحتاج أسئلة إضافية: ${short.map(category => category.name).join('، ')}.`, quotas:[]};
  }

  let extras = total % categories.length;
  for (const [index, category] of categories.entries()) {
    if (!extras) break;
    if (category.count > minimum) {
      quotas[index]++;
      extras--;
    }
  }
  if (extras) return {error:`الأسئلة المتاحة لا تكفي لتوزيع ${total} أسئلة بالتساوي على الفئات المختارة.`, quotas:[]};
  return {error:'', quotas};
}
