import {copyFileSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,basename} from 'node:path';
// Existing SEO Functions retain their HTML shell. Publish compatible entry aliases
// on Hosting so a visual update needs no Functions or data deployment.
export function shellEntries(html){
 const script=[...html.matchAll(/<script\b[^>]*src=["'](\/assets\/[A-Za-z0-9_.-]+\.js)["'][^>]*>/g)].map(m=>m[1]);
 const css=[...html.matchAll(/<link\b[^>]*href=["'](\/assets\/[A-Za-z0-9_.-]+\.css)["'][^>]*>/g)].map(m=>m[1]);
 if(script.length!==1||css.length!==1)throw Error('Expected exactly one local JS and CSS entry in the SEO shell. Stop before deployment.');
 return {script:script[0],css:css[0]};
}
export function prepareVisualHosting(config,root,previousHtml){
 if(config.environment!=='development'||config.projectId!=='laboon-dev-dmm-2026')throw Error('Visual Hosting compatibility is restricted to the adopted development project.');
 const dist=resolve(root,'apps/web/dist');const previous=shellEntries(previousHtml);const current=shellEntries(readFileSync(resolve(dist,'spa.html'),'utf8'));
 const aliases=[];
 for(const kind of ['script','css']){
  if(previous[kind]===current[kind])continue;
  const source=resolve(dist,'.'+current[kind]);const target=resolve(dist,'.'+previous[kind]);
  if(!existsSync(source))throw Error('Built entry missing.');
  // Import, rather than duplicate, the entry: lazy game chunks share its module instance.
  if(kind==='script')writeFileSync(target,`import './${basename(current.script)}';\n`);
  else copyFileSync(source,target);
  aliases.push(previous[kind]);
 }
 return aliases;
}
