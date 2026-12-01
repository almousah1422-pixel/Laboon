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
test('development build targets the new isolated project', () => assert.equal(loadConfig('development').projectId,'laboon-dev-dmm-2026'));
test('protected production stays blocked during isolated production setup', () => {
  assert.throws(() => loadConfig('production'), /الإنتاج الحالي محظور/);
});
test('reject unknown mode', () => assert.throws(() => validateConfig('test', development())));
test('reject cross-environment mode', () => assert.throws(() => validateConfig('production', development())));
test('reject shared development/production project', () => assert.throws(() => validateConfig('development', development(), 'example-dev')));
test('reject mismatched SDK project', () => { const c=development(); c.firebase.projectId='example-prod'; assert.throws(() => validateConfig('development',c)); });
test('reject foreign auth domain and bucket', () => { for (const key of ['authDomain','storageBucket']) { const c=development(); c.firebase[key]='example-prod.appspot.com'; assert.throws(() => validateConfig('development',c)); } });
test('reject local fallback to cloud', () => { const c=structuredClone(loadConfig('local')); c.emulators=false; assert.throws(() => validateConfig('local',c)); });
test('valid independent development config accepted', () => assert.equal(validateConfig('development',development(),'example-prod').projectId,'example-dev'));
test('official config targets production and the separate development project is independently configured', () => {
  const prod=JSON.parse(readFileSync('config/production.json','utf8'));
  const dev=JSON.parse(readFileSync('config/development.json','utf8'));
  assert.equal(validateConfig('production',prod,null).projectId,'laboon-3f859');
  assert.equal(dev.environment,'development');
  assert.equal(dev.enabled,true);
  assert.equal(dev.projectId,'laboon-dev-dmm-2026');
  assert.equal(dev.firebase.projectId,'laboon-dev-dmm-2026');
  assert.equal(dev.firebase.storageBucket,'laboon-dev-dmm-2026.firebasestorage.app');
  assert.equal(dev.providers.google,true);
  assert.ok(dev.appCheckSiteKey);
  assert.equal(dev.accountsEnabled,true);
  assert.equal(dev.explicitAccountLinkingConfirmed,true);
});
test('cloud accounts require App Check configuration',()=>{const c=development();c.accountsEnabled=true;c.appCheckSiteKey=null;assert.throws(()=>validateConfig('development',c),/App Check/);});
test('available OAuth requires explicit account-linking policy confirmation',()=>{const c=development();c.accountsEnabled=true;c.providers={google:true,apple:false};assert.throws(()=>validateConfig('development',c),/الربط التلقائي/);});
test('cloud accounts require App Check and an explicit safe Google-linking policy',()=>{const c=development();c.providers={google:true,apple:false};c.accountsEnabled=true;c.explicitAccountLinkingConfirmed=true;assert.equal(validateConfig('development',c).accountsEnabled,true);});
test('reject unsafe project IDs and regions', () => { const c=development(); c.projectId=c.firebase.projectId='../unsafe'; assert.throws(()=>validateConfig('development',c)); const d=development(); d.functionsRegion='europe-west1\nUNSAFE=true'; assert.throws(()=>validateConfig('development',d)); });

test('App Check monitoring is allowed for development and rejected for production',()=>{
 const config=development();config.appCheckEnforcement=false;assert.equal(validateConfig('development',config).appCheckEnforcement,false);
 const prod={...config,environment:'production'};assert.throws(()=>validateConfig('production',prod),/App Check/);
});
