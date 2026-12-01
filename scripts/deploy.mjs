import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { writeFileSync } from 'node:fs';
import { loadConfig, root } from './environment.mjs';
import { assertDeploymentReady, deploymentConfig } from './deployment-config.mjs';
const mode = process.argv[2];
if (!['development', 'production', 'production-next'].includes(mode)) throw Error('حدد بيئة نشر صريحة');
const config = loadConfig(mode);
assertDeploymentReady(config);
if (mode === 'production' || mode === 'production-next') {
  const expected = `DEPLOY ${config.projectId}`;
  if (stdin.isTTY) {
    const prompt = createInterface({ input: stdin, output: stdout });
    const answer = await prompt.question(`لديك موافقة صريحة من المالك؟ اكتب ${expected}: `);
    prompt.close();
    if (answer !== expected) throw Error('ألغي النشر');
  } else if (process.env.LABOON_PRODUCTION_APPROVAL !== expected) {
    throw Error(`يتطلب نشر الإنتاج تأكيدًا صريحًا: عيّن LABOON_PRODUCTION_APPROVAL إلى ${expected}`);
  }
}
function run(file, args) {
  const result = spawnSync(process.execPath, [file, ...args], { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`الهدف المعتمد: ${mode} / ${config.projectId}`);
writeFileSync(`${root}/functions/.env.${config.projectId}`, `LABOON_FUNCTIONS_REGION=${config.functionsRegion}\nLABOON_STORAGE_BUCKET=${config.firebase.storageBucket}\nLABOON_ENFORCE_APP_CHECK=${config.appCheckEnforcement!==false}\n`);
run('scripts/game-registry.mjs', []);
run('--test', ['--experimental-test-isolation=none', 'tests/environment.test.mjs', 'tests/design-system.test.mjs', 'tests/entitlement.test.mjs', 'tests/game-registry.test.mjs', 'tests/game-data-policy.test.mjs', 'tests/deployment-readiness.test.mjs', 'tests/production-candidate.test.mjs']);
run('node_modules/typescript/bin/tsc', ['--noEmit', '-p', 'apps/web']);
run('node_modules/typescript/bin/tsc', ['-p', 'functions']);
run('scripts/build.mjs', [mode]);
// Keep deployments routed through this guard while allowing a narrow retry of a failed resource.
const selected=process.argv.find(arg=>arg.startsWith('--only='))?.slice('--only='.length);
const allowed=new Set(['hosting','firestore','storage','functions']);
if(selected&&(!selected.split(',').length||selected.split(',').some(name=>!allowed.has(name))))throw Error('نطاق نشر غير صالح');
const services=selected|| (process.argv.includes('--without-storage')?'hosting,firestore,functions':'hosting,firestore,storage,functions');
const deploymentFile=`${root}/firebase.deploy.generated.json`;
writeFileSync(deploymentFile,JSON.stringify(deploymentConfig(config),null,2)+'\n');
run('node_modules/firebase-tools/lib/bin/firebase.js', ['deploy', '--config', deploymentFile, '--project', config.projectId, '--only', services, '--non-interactive']);
