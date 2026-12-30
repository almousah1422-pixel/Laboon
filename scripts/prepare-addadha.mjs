import {cp,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {root} from './environment.mjs';

const target=join(root,'functions/addadha-runtime');
await mkdir(target,{recursive:true});
for(const directory of ['content','public','src']){
  await cp(join(root,'packages/games/addadha',directory),join(target,directory),{
    recursive:true,
    filter:file=>!/[\\/](?:vite-local|local-store)\.mjs$/.test(file),
  });
}
await writeFile(join(target,'package.json'),'{"type":"module"}\n');
