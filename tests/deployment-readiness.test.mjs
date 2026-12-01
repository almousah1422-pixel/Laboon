import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertDeploymentReady,deploymentConfig} from '../scripts/deployment-config.mjs';
const read=name=>JSON.parse(readFileSync('config/'+name+'.json','utf8'));
test('unfinished configuration rejects deploys even after another development deployment becomes ready',()=>{
  assert.throws(()=>assertDeploymentReady({...read('development'),deploymentReady:false}),/النشر مؤجل/);
});
test('SEO rewrites follow the selected region without changing the legacy Firebase config',()=>{
  const before=readFileSync('firebase.json','utf8');
  for(const region of ['me-central2','europe-west1']){
    const rewrites=deploymentConfig({functionsRegion:region}).hosting.rewrites.filter(value=>value.function);
    assert.ok(rewrites.length>0);assert.ok(rewrites.every(value=>value.function.region===region));
  }
  assert.equal(readFileSync('firebase.json','utf8'),before);
});
test('new development identity is isolated and legacy settings remain available',()=>{
  const current=read('development'),legacy=read('archive/development-legacy'),production=read('production');
  assert.equal(current.deploymentReady,true);assert.equal(current.accountsEnabled,true);assert.equal(current.functionsRegion,'me-central1');
  assert.equal(legacy.projectId,'laboon-development');assert.notEqual(current.projectId,legacy.projectId);assert.notEqual(current.projectId,production.projectId);
  const aliases=JSON.parse(readFileSync('.firebaserc','utf8'));
  assert.equal(aliases.projects.development,current.projectId);assert.equal(aliases.projects['development-legacy'],undefined);
});
