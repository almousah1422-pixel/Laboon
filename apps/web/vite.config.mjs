import {developmentFontPlugin} from '../../scripts/development-fonts.mjs';
import {defineConfig,normalizePath} from 'vite';
import {fileURLToPath} from 'node:url';
import react from '@vitejs/plugin-react';
import { loadConfig } from '../../scripts/environment.mjs';
import {prepareGameRegistry} from '../../scripts/game-registry.mjs';
import {addadhaLocalPlugin} from '../../packages/games/addadha/src/vite-local.mjs';
prepareGameRegistry();
const privateTmp=normalizePath(fileURLToPath(new URL('../../tmp',import.meta.url)));
function webConfig(mode){
 const config=loadConfig(mode==='emulator'?'local':mode);
 if(config.emulators&&process.env.LABOON_LOCAL_FUNCTIONS_PORT){
  const port=Number(process.env.LABOON_LOCAL_FUNCTIONS_PORT);
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local Functions port.');
  return {...config,localFunctionsPort:port};
 }
 return config;
}
export default defineConfig(({ mode }) => ({
  plugins: [react(),developmentFontPlugin(mode),mode==='emulator'&&addadhaLocalPlugin(webConfig(mode))],
  define: { __LABOON_CONFIG__: JSON.stringify(webConfig(mode)) },
  resolve: { preserveSymlinks: true },
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    strictPort: true,
    fs: {deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.local/**',privateTmp+'/**','**/addadha/content/**','**/addadha/src/**','**/addadha/public/**/*.html']}
  }
}));
