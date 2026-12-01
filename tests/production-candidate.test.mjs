import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertDeploymentReady,deploymentConfig} from '../scripts/deployment-config.mjs';
import {loadConfig,validateCandidateConfig} from '../scripts/environment.mjs';
const read=name=>JSON.parse(readFileSync('config/'+name+'.json','utf8'));
test('production candidate is explicitly selected and isolated from protected production and development',()=>{
 const candidate=read('production-next'),current=read('production'),development=read('development'),workflow=read('workflow');
 assert.equal(loadConfig('production-next').projectId,'laboon-prod-dmm-2026');
 assert.equal(candidate.environment,'production');assert.notEqual(candidate.projectId,current.projectId);assert.notEqual(candidate.projectId,development.projectId);
 assert.equal(candidate.firebase.projectId,candidate.projectId);assert.notEqual(candidate.firebase.appId,development.firebase.appId);assert.equal(candidate.appCheckEnforcement,true);assert.equal(candidate.emulators,false);
 assert.throws(()=>loadConfig('production'),/الإنتاج الحالي محظور/);
 assert.throws(()=>validateCandidateConfig({...candidate,projectId:current.projectId},{...workflow,productionCandidateProjectId:current.projectId},current.projectId,development.projectId),/مستقل/);
 assert.throws(()=>validateCandidateConfig({...candidate,projectId:development.projectId},{...workflow,productionCandidateProjectId:development.projectId},current.projectId,development.projectId),/مستقل/);
 assert.throws(()=>validateCandidateConfig(candidate,{...workflow,productionCandidateProjectId:'different-project'},current.projectId,development.projectId),/غير معتمد/);
 assert.throws(()=>validateCandidateConfig({...candidate,enabled:false},workflow,current.projectId,development.projectId),/غير مفعّل/);
 assert.throws(()=>assertDeploymentReady({...candidate,deploymentReady:false}),/النشر مؤجل/);
 const aliases=JSON.parse(readFileSync('.firebaserc','utf8'));assert.equal(aliases.projects.production,current.projectId);assert.equal(aliases.projects['production-next'],candidate.projectId);
});
test('candidate hosting blocks indexing without modifying the reference Firebase config',()=>{
 const before=readFileSync('firebase.json','utf8');const generated=deploymentConfig(read('production-next'));
 assert.ok(generated.hosting.headers.some(entry=>entry.source==='**'&&entry.headers.some(header=>header.key==='X-Robots-Tag'&&header.value==='noindex, nofollow')));
 assert.equal(readFileSync('firebase.json','utf8'),before);
});
