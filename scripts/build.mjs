import { build } from 'vite';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { loadConfig, root } from './environment.mjs';
const mode = process.argv[2];
const config=loadConfig(mode);
await build({ root: `${root}/packages/games/secret-hitler`, mode: mode === 'local' ? 'emulator' : mode, configLoader: 'native' });
await build({ root: `${root}/apps/web`, mode: mode === 'local' ? 'emulator' : mode, configLoader: 'native' });
const webDist=`${root}/apps/web/dist`;
const html=await readFile(`${webDist}/index.html`,'utf8');
if(config.preventIndexing){
  await writeFile(`${webDist}/index.html`,html.replace(/<meta name="robots" content="[^"]*"\s*\/?\s*>/i,'<meta name="robots" content="noindex,nofollow"/>'));
  await writeFile(`${webDist}/robots.txt`,'User-agent: *\nDisallow: /\n');
}
await writeFile(`${webDist}/noindex.html`,html.replace('<meta name="robots" content="index,follow"/>','<meta name="robots" content="noindex,nofollow"/>'));

// A static index.html wins over Hosting rewrites; keep the SPA shell in the SEO service.
await copyFile(`${webDist}/index.html`,`${root}/functions/seo-shell.html`);
await (await import('node:fs/promises')).rename(`${webDist}/index.html`,`${webDist}/spa.html`);
// Keep development's static crawl block: the Functions frontend reserves /robots.txt.
