import { build } from 'vite';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { loadConfig, root } from './environment.mjs';
import {createHash} from 'node:crypto';
const mode = process.argv[2];
const config=loadConfig(mode);
await build({ root: `${root}/packages/games/secret-hitler`, mode: mode === 'local' ? 'emulator' : mode, configLoader: 'native' });
await build({ root: `${root}/apps/web`, mode: mode === 'local' ? 'emulator' : mode, configLoader: 'native' });
const webDist=`${root}/apps/web/dist`;
const html=await readFile(`${webDist}/index.html`,'utf8');
// Version only the generic offline fallback. No application/data precache.
const worker=await readFile(`${webDist}/sw.js`,'utf8');
const offline=await readFile(`${webDist}/offline.html`,'utf8');
const revision=createHash('sha256').update(html).update(worker).update(offline).digest('hex').slice(0,20);
await writeFile(`${webDist}/sw.js`,worker.replace('__LABOON_PWA_REVISION__',revision));
if(config.preventIndexing){
  await writeFile(`${webDist}/index.html`,html.replace(/<meta name="robots" content="[^"]*"\s*\/?\s*>/i,'<meta name="robots" content="noindex,nofollow"/>'));
  await writeFile(`${webDist}/robots.txt`,'User-agent: *\nDisallow: /\n');
}
await writeFile(`${webDist}/noindex.html`,html.replace('<meta name="robots" content="index,follow"/>','<meta name="robots" content="noindex,nofollow"/>'));

// A static index.html wins over Hosting rewrites; keep the SPA shell in the SEO service.
await copyFile(`${webDist}/index.html`,`${root}/functions/seo-shell.html`);
await (await import('node:fs/promises')).rename(`${webDist}/index.html`,`${webDist}/spa.html`);
// Keep development's static crawl block: the Functions frontend reserves /robots.txt.
