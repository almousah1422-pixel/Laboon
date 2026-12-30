import {retainBuildAssets} from './asset-retention.mjs';
import { build } from 'vite';
import { copyFile, readFile, writeFile, readdir } from 'node:fs/promises';
import { loadConfig, root } from './environment.mjs';
import {createHash} from 'node:crypto';
const mode = process.argv[2];
const config=loadConfig(mode);
if(mode==='development'||mode==='local')await import('./prepare-addadha.mjs');
const retain=retainBuildAssets(root,mode);
await build({ root: `${root}/packages/games/al-taghia`, mode: mode === 'local' ? 'emulator' : mode, configLoader: 'native' });
// The game initializes dynamic Firebase chunks on entry. Start these public files
// together, without evaluating them or opening any account/room data.
if(mode==='development'||mode==='local'){
 const entry=root+'/apps/web/public/al-taghia/index.html';let gameHtml=await readFile(entry,'utf8');
 const files=await readdir(root+'/apps/web/public/al-taghia/assets');
 const preloads=files.filter(name=>/^[A-Za-z0-9_.-]+\.js$/.test(name)&&!gameHtml.includes('/al-taghia/assets/'+name)).map(name=>'<link rel="modulepreload" crossorigin href="/al-taghia/assets/'+name+'"/>').join('');
 await writeFile(entry,gameHtml.replace('</head>',preloads+'</head>'));
}
await build({ root: root+'/apps/web', mode: mode === 'local' ? 'emulator' : mode, configLoader: 'native' });
// Build the same public React components for development's request-time HTML.
// Bundle server dependencies: no new deployed runtime service or package needed.
if(mode==='development')await build({root:root+'/apps/web',mode,configLoader:'native',ssr:{noExternal:true},build:{ssr:root+'/apps/web/src/server/home.tsx',outDir:root+'/functions/public-home',emptyOutDir:true,copyPublicDir:false,rolldownOptions:{output:{format:'cjs',entryFileNames:'home.cjs',chunkFileNames:'[name]-[hash].cjs'}}}});
const webDist=`${root}/apps/web/dist`;
const html=await readFile(`${webDist}/index.html`,'utf8');
if(mode==='development'){const css=html.match(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/)[1];await copyFile(webDist+css,root+'/functions/public-home/home.css');}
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

retain();
