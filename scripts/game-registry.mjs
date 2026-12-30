import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
export function validateRegistry(value,entryExists=id=>existsSync(resolve(root,`packages/games/${id}/play.tsx`))&&existsSync(resolve(root,`packages/games/${id}/admin.tsx`))){
  if(!Array.isArray(value)||value.length>100)throw Error('سجل الألعاب يجب أن يكون قائمة لا تتجاوز 100 لعبة.');
  const ids=new Set();
  for(const game of value){
    if(!game||typeof game!=='object'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(game.id)||ids.has(game.id))throw Error('معرف لعبة مكرر أو غير صالح.');ids.add(game.id);
    if(Object.keys(game).some(key=>!['id','defaultName','version','playPath','adminPath','type','capabilities','defaultSettings','dataRetention','developmentOnly'].includes(key)))throw Error('تعريف اللعبة يحتوي حقولًا غير معتمدة.');
    if(game.developmentOnly!==undefined&&game.developmentOnly!==true)throw Error('إعداد اللعبة التجريبية غير صالح.');
    if(game.dataRetention!==undefined){const retention=game.dataRetention;if(!retention||typeof retention!=='object'||Array.isArray(retention)||Object.keys(retention).length!==2||Object.keys(retention).some(key=>!['sessionState','results'].includes(key))||!['discard-on-end','retain'].includes(retention.sessionState)||!['discard-on-end','retain'].includes(retention.results))throw Error('سياسة حفظ بيانات اللعبة غير صالحة.');}
    if(typeof game.defaultName!=='string'||!game.defaultName.trim()||game.defaultName.length>80||typeof game.version!=='string'||!/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/.test(game.version))throw Error('اسم اللعبة أو إصدارها غير صالح.');
    if(game.playPath!==`/play/${game.id}`||game.adminPath!==`/admin/games/${game.id}/content`)throw Error('مسارات اللعبة لا تطابق معرفها الثابت.');
    if(!['single-screen','solo','teams','room','multi-device'].includes(game.type)||!Array.isArray(game.capabilities)||game.capabilities.length>30||game.capabilities.some(cap=>typeof cap!=='string'||!/^[a-z][a-z0-9-]{0,39}$/.test(cap)))throw Error('نوع اللعبة أو قدراتها غير صالح.');
    const s=game.defaultSettings;
    if(!s||typeof s!=='object'||Array.isArray(s)||JSON.stringify(s).length>32_000)throw Error('الإعدادات الافتراضية غير صالحة.');
    function checkJson(item,depth=0){if(depth>8)throw Error('الإعدادات متداخلة أكثر من الحد.');if(item&&typeof item==='object'){if(Object.keys(item).length>200||Object.keys(item).some(key=>['__proto__','constructor','prototype'].includes(key)))throw Error('مفاتيح إعدادات غير صالحة.');Object.values(item).forEach(child=>checkJson(child,depth+1));}}checkJson(s);
    if(!['direct','room'].includes(s.sessionMode)||!Number.isInteger(s.maxMatchMinutes)||s.maxMatchMinutes<1||s.maxMatchMinutes>240)throw Error('سياسة بدء المباراة ناقصة.');
    if(s.sessionMode==='room'&&(!Number.isInteger(s.waitingMinutes)||s.waitingMinutes<1||s.waitingMinutes>60||!Number.isInteger(s.minParticipants)||s.minParticipants<2||!Number.isInteger(s.maxParticipants)||s.maxParticipants<s.minParticipants||s.maxParticipants>100||!Number.isInteger(s.teamCount)||s.teamCount<0||s.teamCount===1||s.teamCount>16||s.teamCount>s.maxParticipants))throw Error('سياسة الغرفة ناقصة أو غير صالحة.');
    if(!entryExists(game.id))throw Error(`ملفا التشغيل والإدارة مفقودان للعبة ${game.id}.`);
  }
  return value;
}
export function prepareGameRegistry(){
  const manifest=validateRegistry(JSON.parse(readFileSync(resolve(root,'packages/core/game-registry/manifest.json'),'utf8')));
  const output=resolve(root,'functions/src/generated/game-registry.ts');mkdirSync(resolve(root,'functions/src/generated'),{recursive:true});
  const source=`// Generated from packages/core/game-registry/manifest.json. Do not edit.\nimport type {GameDefinition} from '../../../packages/shared-types/games.js' with {"resolution-mode":"import"};\nconst definitions:readonly GameDefinition[]=${JSON.stringify(manifest,null,2)};\nconst project=process.env.GCLOUD_PROJECT;\nconst development=project==='laboon-dev-dmm-2026'||(project==='demo-laboon-local'&&process.env.FUNCTIONS_EMULATOR==='true');\nexport const gameRegistry=definitions.filter(game=>!game.developmentOnly||development);\n`;
  if(!existsSync(output)||readFileSync(output,'utf8')!==source)writeFileSync(output,source);
  const loaders=resolve(root,'packages/core/game-registry/loaders.ts');
  const loadersSource=`// Generated from manifest.json. Do not edit.\nimport type {ComponentType} from 'react';\nimport type {GameModuleProps} from '../../shared-types/games';\ntype Loader=()=>Promise<{default:ComponentType<GameModuleProps>}>;\nexport const playModules:Record<string,Loader>={${manifest.map(game=>`${JSON.stringify(game.id)}:()=>import(${JSON.stringify(`../../games/${game.id}/play`)})`).join(',')}};\nexport const adminModules:Record<string,Loader>={${manifest.map(game=>`${JSON.stringify(game.id)}:()=>import(${JSON.stringify(`../../games/${game.id}/admin`)})`).join(',')}};\n`;
  if(!existsSync(loaders)||readFileSync(loaders,'utf8')!==loadersSource)writeFileSync(loaders,loadersSource);
  return manifest;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const registry=prepareGameRegistry();console.log(`${registry.length} registered games; web and Functions metadata synchronized.`);}
