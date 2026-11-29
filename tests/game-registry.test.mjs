import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateRegistry} from '../scripts/game-registry.mjs';
const definition=()=>({id:'registry-fixture',defaultName:'تعريف اختبار فقط',version:'1.0.0',playPath:'/play/registry-fixture',adminPath:'/admin/games/registry-fixture/content',type:'solo',capabilities:[],defaultSettings:{sessionMode:'direct',maxMatchMinutes:60}});
const check=value=>validateRegistry(value,()=>true);
test('actual source registry is valid and contains no commercial fixture games',()=>{const registry=JSON.parse(readFileSync('packages/core/game-registry/manifest.json','utf8'));assert.equal(validateRegistry(registry).length,registry.length);assert.ok(registry.every(def=>!def.id.includes('fixture')));});
test('valid code-owned definition retains its identity and explicit operational policy',()=>{const value=[definition()];assert.deepEqual(check(value),value);});

test('per-game data retention accepts only known scopes and explicit policies',()=>{const dataRetention={sessionState:'discard-on-end',results:'retain'};assert.deepEqual(check([{...definition(),dataRetention}])[0].dataRetention,dataRetention);for(const invalid of [null,[],{sessionState:'delete',results:'retain'},{sessionState:'retain'},{...dataRetention,subscriptions:'delete'}])assert.throws(()=>check([{...definition(),dataRetention:invalid}]));});
test('duplicate IDs, traversal and paths outside canonical game routes are rejected',()=>{
  assert.throws(()=>check([definition(),definition()]));for(const patch of [{id:'../unsafe'},{playPath:'/admin'},{adminPath:'https://example.test'}])assert.throws(()=>check([{...definition(),...patch}]));
});
test('both real play and admin modules are required before a definition can be built',()=>{assert.throws(()=>validateRegistry([definition()],()=>false),/مفقودان/);});
test('room and match duration, capacity and team limits are validated before deployment',()=>{for(const policy of [{sessionMode:'direct',maxMatchMinutes:241},{sessionMode:'room',maxMatchMinutes:60,waitingMinutes:61},{sessionMode:'room',maxMatchMinutes:60,waitingMinutes:10,minParticipants:2,maxParticipants:1,teamCount:0}])assert.throws(()=>check([{...definition(),defaultSettings:policy}]));});
test('unknown metadata and unsafe or excessively nested default settings are rejected',()=>{assert.throws(()=>check([{...definition(),firebase:{apiKey:'not-allowed'}}]));const bad=definition();bad.defaultSettings=JSON.parse('{"sessionMode":"direct","maxMatchMinutes":60,"__proto__":{"unsafe":true}}');assert.throws(()=>check([bad]));let nested={};for(let i=0;i<10;i++)nested={child:nested};assert.throws(()=>check([{...definition(),defaultSettings:{sessionMode:'direct',maxMatchMinutes:60,nested}}]));});
test('registry size, names, versions and capabilities are bounded',()=>{assert.throws(()=>check(Array.from({length:101},()=>definition())));for(const patch of [{defaultName:''},{version:'latest'},{capabilities:['unsafe/capability']}])assert.throws(()=>check([{...definition(),...patch}]));});
