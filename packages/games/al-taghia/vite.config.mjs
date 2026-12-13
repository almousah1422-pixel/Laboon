import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadConfig} from '../../../scripts/environment.mjs';

const root=fileURLToPath(new URL('.',import.meta.url));
export default defineConfig(({mode})=>{
  const config=loadConfig(mode==='emulator'?'local':mode);
  return {base:'/al-taghia/',plugins:[react()],define:{__LABOON_CONFIG__:JSON.stringify(config)},build:{outDir:resolve(root,'../../../apps/web/public/al-taghia'),emptyOutDir:true}};
});
