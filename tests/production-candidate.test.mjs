import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertDeploymentReady} from '../scripts/deployment-config.mjs';
import {validateConfig} from '../scripts/environment.mjs';
const read=name=>JSON.parse(readFileSync('config/'+name+'.json','utf8'));
test('production candidate remains disabled and isolated while foundation resources are prepared',()=>{
 const candidate=read('production-next'),current=read('production'),development=read('development');
 assert.equal(candidate.environment,'production');assert.equal(candidate.projectId,'laboon-prod-dmm-2026');
 assert.notEqual(candidate.projectId,current.projectId);assert.notEqual(candidate.projectId,development.projectId);
 assert.equal(candidate.firebase.projectId,candidate.projectId);assert.notEqual(candidate.firebase.appId,development.firebase.appId);
 assert.equal(candidate.enabled,false);assert.equal(candidate.deploymentReady,false);assert.equal(candidate.accountsEnabled,false);assert.equal(candidate.emulators,false);
 assert.equal(candidate.appCheckEnforcement,true);assert.ok(candidate.appCheckSiteKey);assert.notEqual(candidate.appCheckSiteKey,development.appCheckSiteKey);
 assert.throws(()=>validateConfig('production',candidate,development.projectId),/الإنتاج غير مفعّل/);
 assert.throws(()=>assertDeploymentReady(candidate),/النشر مؤجل/);
 const aliases=JSON.parse(readFileSync('.firebaserc','utf8'));assert.equal(aliases.projects.production,current.projectId);assert.equal(aliases.projects['production-next'],candidate.projectId);
});
