import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const source=stripTypeScriptTypes(readFileSync(new URL('../functions/src/game-data-policy.ts',import.meta.url),'utf8'));
const {gameDataPolicy}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
test('legacy sessions preserve their gameplay data without a policy snapshot',()=>{for(const value of [undefined,null,{},'discard-on-end'])assert.deepEqual(gameDataPolicy(value),{sessionState:'retain',results:'retain'});});
test('game state and result retention can be selected independently',()=>{assert.deepEqual(gameDataPolicy({sessionState:'discard-on-end',results:'retain'}),{sessionState:'discard-on-end',results:'retain'});assert.deepEqual(gameDataPolicy({sessionState:'retain',results:'discard-on-end'}),{sessionState:'retain',results:'discard-on-end'});});
test('unknown policy values cannot implicitly authorize deletion',()=>{assert.deepEqual(gameDataPolicy({sessionState:true,results:'delete-everything'}),{sessionState:'retain',results:'retain'});});
