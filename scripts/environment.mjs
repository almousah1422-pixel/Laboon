import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export const root = fileURLToPath(new URL('../', import.meta.url));
export function validateConfig(mode, config, otherProjectId) {
  if (!['local', 'development', 'production'].includes(mode) || config.environment !== mode) throw Error('بيئة غير متطابقة');
  if (mode === 'production' && config.enabled !== true) throw Error('الإنتاج غير مفعّل');
  if (mode === 'development' && config.enabled !== true) throw Error('بيئة التطوير غير مهيأة أو غير مفعلة.');
  if (!config.projectId || !config.firebase || config.firebase.projectId !== config.projectId) throw Error('أكمل إعدادات Firebase ومعرف المشروع المتطابق');
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(config.projectId)) throw Error('صيغة معرف المشروع غير صالحة');
  if (mode === 'local' && (!config.emulators || config.projectId !== 'demo-laboon-local')) throw Error('التشغيل المحلي يتطلب محاكيات المشروع الوهمي');
  if (mode !== 'local' && (config.emulators !== false || config.projectId.startsWith('demo-'))) throw Error('إعدادات نشر غير صالحة');
  if (mode !== 'local' && config.projectId === otherProjectId) throw Error('يجب فصل مشروعي التجريبي والإنتاج');
  for (const key of ['apiKey', 'authDomain', 'appId', 'storageBucket']) if (!config.firebase[key]) throw Error(`إعداد Firebase ناقص: ${key}`);
  if (!config.functionsRegion || !/^[a-z]+-[a-z]+[0-9]$/.test(config.functionsRegion)) throw Error('حدد منطقة Cloud Functions صالحة');
  if (config.appCheckEnforcement === false && mode !== 'development') throw Error('مراقبة App Check دون فرض مسموحة للتطوير فقط');
  if (mode !== 'local' && config.accountsEnabled && !config.appCheckSiteKey) throw Error('جهّز App Check قبل إتاحة الحسابات السحابية');
  if (config.accountsEnabled && (config.providers?.google || config.providers?.apple) && !config.explicitAccountLinkingConfirmed) throw Error('تحقق من سياسة منع الربط التلقائي بالبريد قبل إتاحة مزودي OAuth');
  if (mode !== 'local' && config.firebase.authDomain !== `${config.projectId}.firebaseapp.com`) throw Error('استخدم نطاق Firebase الافتراضي المطابق للمشروع في مرحلة التأسيس');
  if (mode !== 'local' && ![`${config.projectId}.appspot.com`, `${config.projectId}.firebasestorage.app`].includes(config.firebase.storageBucket)) throw Error('حاوية Storage لا تطابق المشروع');
  return config;
}
export function loadConfig(mode) {
  const workflow=JSON.parse(readFileSync(new URL('../config/workflow.json',import.meta.url),'utf8'));
  if(workflow.mode==='local-only'&&mode!=='local')throw Error('وضع التجربة المحلية مفعّل. البناء والتشغيل والنشر السحابي مؤجلة بقرار المالك.');
  if(workflow.mode==='development-only'&&mode==='production')throw Error('النشر الرسمي محظور في وضع التطوير فقط.');
  const read = name => JSON.parse(readFileSync(new URL(`../config/${name}.json`, import.meta.url), 'utf8'));
  const other = mode === 'development' ? 'production' : 'development';
  return validateConfig(mode, read(mode), read(other).projectId);
}
