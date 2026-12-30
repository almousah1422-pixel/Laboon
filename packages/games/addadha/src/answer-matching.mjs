import {MAX_ANSWERS} from '../public/bank-limits.js';

const abdName = /(^| )عبد (الله|الاله|الرحمن|الرحمان|الرحيم|العزيز|الملك|المجيد|المحسن|اللطيف|الوهاب|السلام|القادر|الفتاح|المطلب|الكريم|الحميد|الحليم|العليم|الهادي|الناصر|الرزاق|الباسط|الحفيظ|ربه)(?= |$)/g;
const placeName = /(^| )(ابو) (جفان|ظبي)(?= |$)/g;

function normalizeSeparator(mark, index, text) {
  const before = text[index-1] || '', after = text[index+1] || '';
  const previousIsDigit = /[0-9]/.test(before), nextIsDigit = /[0-9]/.test(after);
  if (previousIsDigit && nextIsDigit && /[.,:٫٬–]/.test(mark)) {
    return mark === '٫' ? '.' : mark === '٬' ? ',' : mark === '–' ? '-' : mark;
  }
  if (/[+\-−]/.test(mark) && /^[\s]*[0-9]/.test(text.slice(index+1))) return mark === '−' ? '-' : mark;
  if (/[%٪]/.test(mark) && /[0-9]\s*$/.test(text.slice(0,index))) return '%';
  return ' ';
}

export function answerNorm(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06EDـ]/g,'')
    .replace(/[أإآٱ]/g,'ا').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و')
    .replace(/ة(?![\p{L}\p{N}])/gu,'ه')
    .replace(/[٠-٩]/g,digit=>String(digit.charCodeAt(0)-0x660))
    .replace(/[۰-۹]/g,digit=>String(digit.charCodeAt(0)-0x6F0))
    .replace(/[^\p{L}\p{N}\s]/gu,normalizeSeparator)
    .trim().replace(/\s+/g,' ')
    .replace(/([+-]) +(?=[0-9])/g,'$1').replace(/([0-9]) +%/g,'$1%')
    .replace(abdName,'$1عبد$2').replace(placeName,'$1$2$3');
}
export function aliasErrors(answers){const seen=new Map(),errors=[];for(const [i,a]of (answers||[]).entries()){if(a.aliases!==undefined&&(!Array.isArray(a.aliases)||a.aliases.length>30)){errors.push('المرادفات قائمة لا تتجاوز 30 مرادفًا');continue}for(const t of [a.text,...(a.aliases||[])]){const n=answerNorm(t);if(typeof t!=='string'||t.length>120||!n)errors.push('إجابة أو مرادف غير صالح');else if(seen.has(n))errors.push(seen.get(n)===i?'مرادف مكرر في الإجابة نفسها':'مرادف متعارض بين إجابتين في السؤال');seen.set(n,i)}}return [...new Set(errors)]}

const genericWords = new Set([
  'هذا','هذه','ذلك','تلك','التي','الذي','على','الى','عند','فوق','تحت','بين','قرب',
  'بدون','خارج','داخل','بعد','اثناء','مثل','غير','ليس','عدم','نوع','شيء','اخرى','اخر',
  'جدا','جديد','جديده','قديم','قديمه','كبير','كبيره','صغير','صغيره','طويل','طويله',
  'سريع','سريعه','خاص','خاصه','عام','عامه','مختلف','مختلفه','جيد','جيده','اول','اولي',
  'واحد','واحده','اثنان','ثلاثه','مفتاح','باب','كوب','كيس','عبوه','قاروره','صندوق',
  'قائمه','فتح','اغلاق','شراء','تشغيل','تنظيف','غسل','ترتيب','اصلاح','ممارسه',
  'عبد','مدينه','منطقه','مملكه','جامعه','جزيره','جبل','وادي','بحر','نادي','فريق'
].map(answerNorm));

// These words start with the same letters as the article, but dropping them changes the word.
const articleExceptions = new Set([
  'الله','اللهم','الذي','التي','الذين','اللاتي','اللواتي','اللائي',
  'الماس','ألماس','ألمانيا','ألماني','ألمانية','ألبانيا','ألباني','ألبانية',
  'إلهام','إلهي','إلغاء','إلزام','إلحاح','إلباس','إلقاء','إلصاق',
  'التزام','التهاب','التحاق','التحام','التماس','التقاط','التباس','التفاف','التقاء',
  'ألواح','ألوان','ألفاظ','آلاف','آلام','ألعاب','ألحان','ألقاب','ألبان','ألبسة'
].map(answerNorm));

function withoutArticle(word) {
  return /^ال[\p{Script=Arabic}]{3,}$/u.test(word) && !articleExceptions.has(word) ? word.slice(2) : word;
}

function oneTypo(a, b) {
  if (!/^\p{L}+$/u.test(a) || !/^\p{L}+$/u.test(b)) return false;
  if (articleExceptions.has(a) || articleExceptions.has(b)) return false;
  const maxLength = Math.max(a.length, b.length);
  if (maxLength < 5 || Math.abs(a.length - b.length) > 1) return false;
  let first = 0;
  while (first < Math.min(a.length, b.length) && a[first] === b[first]) first++;

  if (a.length !== b.length) {
    const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
    return shorter.slice(first) === longer.slice(first + 1);
  }

  return a.slice(first + 1) === b.slice(first + 1) ||
    (a[first] === b[first + 1] && a[first + 1] === b[first] && a.slice(first + 2) === b.slice(first + 2));
}

function oneWordTypo(input, candidate) {
  if (input.length !== candidate.length) return false;
  const changes = input.map((word, index) => [word, candidate[index]])
    .filter(([word, expected]) => word !== expected);
  return changes.length === 1 && oneTypo(...changes[0]);
}

export function matchAnswer(answers, input) {
  const normalized = answerNorm(input);
  if (!normalized) return -1;

  const keys = answers.map((answer, index) => ({
    index,
    variants: [answer.text, ...(answer.aliases || [])].map(answerNorm).filter(Boolean)
  }));
  const hits = predicate => keys.filter(({variants}) => variants.some(predicate));
  const exact = hits(text => text === normalized);
  if (exact.length) return exact.length === 1 ? exact[0].index : -1;

  const words = normalized.split(' ');
  const bareWords = words.map(withoutArticle);
  const bare = bareWords.join(' ');
  const noArticle = hits(text => text.split(' ').map(withoutArticle).join(' ') === bare);
  if (noArticle.length) return noArticle.length === 1 ? noArticle[0].index : -1;

  const keyword = bareWords[0];
  const isKeyword = words.length === 1 && /^\p{L}{3,}$/u.test(keyword) && !genericWords.has(keyword);
  if (isKeyword) {
    // Also count longer phrases when checking whether the keyword is ambiguous.
    const containing = hits(text => text.split(' ').map(withoutArticle).includes(keyword));
    if (containing.length > 1) return -1;
    if (containing.length === 1 && containing[0].variants.some(text => {
      const parts = text.split(' ').map(withoutArticle);
      return parts.length === 2 && parts.includes(keyword);
    })) return containing[0].index;
  }

  const approximate = hits(text => {
    const expected = text.split(' ');
    return oneWordTypo(words, expected) || oneWordTypo(bareWords, expected.map(withoutArticle));
  });
  return approximate.length === 1 ? approximate[0].index : -1;
}
export function individualQuestionValid(q){return q.status==='visible'&&typeof q.text==='string'&&q.text.trim().length>0&&q.text.length<=400&&Array.isArray(q.answers)&&q.answers.length>=1&&q.answers.length<=MAX_ANSWERS&&q.answers.every(a=>typeof a.text==='string'&&a.text.length<=120&&Number.isSafeInteger(a.points)&&a.points>=0&&a.points<=1000)&&aliasErrors(q.answers).length===0}
