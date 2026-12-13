import {waitForCatalogueIndex} from './index-readiness.mjs';
import {createRequire} from 'node:module';
import {captureDeployedAssets} from './deployed-assets.mjs';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import {prepareVisualHosting} from './visual-hosting.mjs';
import { loadConfig, root } from './environment.mjs';
import { assertDeploymentReady, deploymentConfig, validateDeploymentSelection, pairedSeoDeployment } from './deployment-config.mjs';
const mode = process.argv[2];
if (!['development', 'production'].includes(mode)) throw Error('حدد بيئة نشر صريحة');
const config = loadConfig(mode);
assertDeploymentReady(config);
const visualHosting=process.argv.includes('--visual-hosting-only');
if(visualHosting&&(mode!=='development'||!process.argv.includes('--project=laboon-dev-dmm-2026')))throw Error('Visual deployment requires development and --project=laboon-dev-dmm-2026.');
if(visualHosting&&process.argv.some(arg=>arg.startsWith('--only=')&&arg!=='--only=hosting'))throw Error('Visual deployment only permits Hosting.');
// Read before building. Failure or an unexpected shell stops the deployment.
const previousHtml=visualHosting?await fetch('https://laboon-dev-dmm-2026.web.app/',{headers:{'Cache-Control':'no-cache'}}).then(async response=>{if(!response.ok)throw Error('Cannot read the current development shell.');return response.text();}):null;
const selected=process.argv.find(arg=>arg.startsWith('--only='))?.slice('--only='.length);
validateDeploymentSelection(mode,selected);
const preserveAssets=mode==='development'&&!visualHosting?await captureDeployedAssets(config):null;
function run(file, args) {
  const result = spawnSync(process.execPath, [file, ...args], { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`الهدف المعتمد: ${mode} / ${config.projectId}`);
if(!visualHosting)writeFileSync(`${root}/functions/.env.${config.projectId}`, `LABOON_FUNCTIONS_REGION=${config.functionsRegion}\nLABOON_STORAGE_BUCKET=${config.firebase.storageBucket}\nLABOON_PREVENT_INDEXING=${config.preventIndexing!==false}\nLABOON_ENFORCE_APP_CHECK=${config.appCheckEnforcement!==false}\n`);
run('scripts/game-registry.mjs', []);
run('--test', ['--experimental-test-isolation=none', 'tests/environment.test.mjs', 'tests/design-system.test.mjs', 'tests/entitlement.test.mjs', 'tests/game-registry.test.mjs', 'tests/game-data-policy.test.mjs', 'tests/deployment-readiness.test.mjs', 'tests/production-candidate.test.mjs']);
run('node_modules/typescript/bin/tsc', ['--noEmit', '-p', 'apps/web']);
run('node_modules/typescript/bin/tsc', ['-p', 'functions']);
if(mode==='production')run('scripts/build-coming-soon.mjs', []);
else run('scripts/build.mjs', [mode]);
if(preserveAssets)console.log('Preserved development asset files:',preserveAssets(root));
// Keep deployments routed through this guard while allowing a narrow retry of a failed resource.
const services=visualHosting?'hosting':mode==='production'?'hosting':pairedSeoDeployment(mode,selected)|| (process.argv.includes('--without-storage')?'hosting,firestore,functions':'hosting,firestore,storage,functions');
const deploymentFile=`${root}/firebase.deploy.generated.json`;
const deployment=deploymentConfig(config);
if(visualHosting){
 const aliases=prepareVisualHosting(config,root,previousHtml);
 deployment.hosting.headers??=[];
 for(const source of aliases)deployment.hosting.headers.push({source,headers:[{key:'Cache-Control',value:'no-store'}]});
 console.log('Visual-only Hosting aliases:',aliases.join(', '));
}
writeFileSync(deploymentFile,JSON.stringify(deployment,null,2)+'\n');
// Firestore deploy submits index builds asynchronously. Finish that stage before
// releasing code that depends on a new index; never delete unrelated indexes.
if(mode==='development'&&services.split(',').includes('firestore')){
 run('node_modules/firebase-tools/lib/bin/firebase.js',['deploy','--config',deploymentFile,'--project',config.projectId,'--only','firestore','--non-interactive']);
 const require=createRequire(import.meta.url);
 const auth=require('firebase-tools/lib/auth');
 const account=auth.getGlobalDefaultAccount();
 const scopes=['https://www.googleapis.com/auth/cloud-platform'];
 let accessToken;
 if(process.env.GOOGLE_APPLICATION_CREDENTIALS||!account?.tokens?.refresh_token){
  const firebaseRequire=createRequire(require.resolve('firebase-tools/package.json'));
  const {GoogleAuth}=firebaseRequire('google-auth-library');
  accessToken=await new GoogleAuth({projectId:config.projectId,scopes}).getAccessToken();
 }else{
  const token=await auth.getAccessToken(account.tokens.refresh_token,scopes);
  accessToken=token.access_token;
 }
 if(!accessToken)throw Error('Cannot authenticate the catalogue index readiness check.');
 await waitForCatalogueIndex(config,async()=>{const response=await fetch('https://firestore.googleapis.com/v1/projects/'+config.projectId+'/databases/(default)/collectionGroups/games/indexes',{headers:{Authorization:'Bearer '+accessToken}});if(!response.ok)throw Error('Cannot verify catalogue index readiness.');return (await response.json()).indexes||[];});
}

// Publish files first while the former SEO service still references preserved hashes.
// A new SEO revision therefore never points to assets that are not yet available.
if(mode==='development'&&!visualHosting&&services.split(',').includes('hosting'))
 run('node_modules/firebase-tools/lib/bin/firebase.js',['deploy','--config',deploymentFile,'--project',config.projectId,'--only','hosting','--non-interactive']);
run('node_modules/firebase-tools/lib/bin/firebase.js', ['deploy', '--config', deploymentFile, '--project', config.projectId, '--only', services, '--non-interactive']);
