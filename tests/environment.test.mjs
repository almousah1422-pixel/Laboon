import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadConfig, validateConfig } from '../scripts/environment.mjs';

const development = () => ({
  environment: 'development', enabled: true, projectId: 'example-dev',
  firebase: { projectId: 'example-dev', apiKey: 'test', authDomain: 'example-dev.firebaseapp.com', appId: 'test', storageBucket: 'example-dev.firebasestorage.app' },
  functionsRegion: 'us-central1', emulators: false,
  providers: { google: false, apple: false }, appCheckSiteKey: 'test-site-key',
  accountsEnabled: false, explicitAccountLinkingConfirmed: false
});

test('local uses demo project and emulators only', () => assert.equal(loadConfig('local').emulators, true));
test('development without its own project fails closed', () => assert.throws(() => loadConfig('development')));
test('production and cloud deploys remain disabled by local-only workflow', () => {
  assert.throws(() => loadConfig('production'), /مؤجلة بقرار المالك/);
  assert.throws(() => loadConfig('development'), /مؤجلة بقرار المالك/);
});
test('reject unknown mode', () => assert.throws(() => validateConfig('test', development())));
test('reject cross-environment mode', () => assert.throws(() => validateConfig('production', development())));
test('reject shared development/production project', () => assert.throws(() => validateConfig('development', development(), 'example-dev')));
test('reject mismatched SDK project', () => { const c=development(); c.firebase.projectId='example-prod'; assert.throws(() => validateConfig('development',c)); });
test('reject foreign auth domain and bucket', () => { for (const key of ['authDomain','storageBucket']) { const c=development(); c.firebase[key]='example-prod.appspot.com'; assert.throws(() => validateConfig('development',c)); } });
test('reject local fallback to cloud', () => { const c=structuredClone(loadConfig('local')); c.emulators=false; assert.throws(() => validateConfig('local',c)); });
test('valid independent development config accepted', () => assert.equal(validateConfig('development',development(),'example-prod').projectId,'example-dev'));
test('official config uses the current live Firebase project and dev remains unconfigured', () => {
  const prod=JSON.parse(readFileSync('config/production.json','utf8'));
  const dev=JSON.parse(readFileSync('config/development.json','utf8'));
  assert.equal(validateConfig('production',prod,null).projectId,'laboon-3f859');
  assert.equal(dev.environment,'development');
  assert.equal(dev.enabled,false);
  assert.equal(dev.projectId,null);
  assert.equal(dev.firebase,null);
});
test('cloud accounts require App Check configuration',()=>{const c=development();c.accountsEnabled=true;c.appCheckSiteKey=null;assert.throws(()=>validateConfig('development',c),/App Check/);});
test('available OAuth requires explicit account-linking policy confirmation',()=>{const c=development();c.accountsEnabled=true;c.providers={google:true,apple:false};assert.throws(()=>validateConfig('development',c),/الربط التلقائي/);});
test('prepared Google configuration is allowed while cloud accounts remain unavailable',()=>{const c=development();c.providers={google:true,apple:false};assert.equal(validateConfig('development',c).accountsEnabled,false);});
test('reject unsafe project IDs and regions', () => { const c=development(); c.projectId=c.firebase.projectId='../unsafe'; assert.throws(()=>validateConfig('development',c)); const d=development(); d.functionsRegion='europe-west1\nUNSAFE=true'; assert.throws(()=>validateConfig('development',d)); });
