import {cp,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {build} from 'vite';
import {loadConfig,root} from './environment.mjs';

const target=join(root,'functions/addadha-runtime');
await mkdir(target,{recursive:true});
for(const directory of ['content','public','src']){
  await cp(join(root,'packages/games/addadha',directory),join(target,directory),{
    recursive:true,
    filter:file=>!/[\\/](?:vite-local|local-store)\.mjs$/.test(file),
  });
}
await writeFile(join(target,'package.json'),'{"type":"module"}\n');
const bundle=await build({
  configFile:false,root,logLevel:'warn',publicDir:false,
  define:{
    __ADDADHA_LOCAL_FIREBASE__:JSON.stringify(loadConfig('local').firebase),
    __ADDADHA_DEVELOPMENT_FIREBASE__:JSON.stringify(loadConfig('development').firebase),
  },
  build:{write:false,minify:true,lib:{entry:join(root,'packages/games/addadha/src/live-sdk.mjs'),formats:['es']}},
});
const [output]=Array.isArray(bundle)?bundle:[bundle];
const chunk=output.output.find(item=>item.type==='chunk'&&item.isEntry);
if(!chunk)throw Error('Missing Addadha room signal bundle.');
await writeFile(join(target,'public/live-sdk.js'),chunk.code);
