import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newerPersonal,personalMatches,receiptCoversBoard} from '../packages/core/transport/personal-state.mjs';

test('late private reads cannot erase an acknowledged changed vote',()=>{
 const receipt={version:12,epoch:4,match:1,vote:false};
 const delayed={version:11,epoch:4,match:1,vote:true};
 assert.equal(newerPersonal(receipt,delayed),receipt);
 assert.equal(newerPersonal(delayed,receipt),receipt);
});
test('a stale previous-phase response cannot replace current private cards',()=>{
 const receipt={version:20,epoch:8,match:1,hand:['liberal']};
 assert.equal(newerPersonal(receipt,{version:19,epoch:7,match:1,hand:[]}),receipt);
 assert.equal(newerPersonal(null,receipt),receipt);
});
test('receipts only replace private fetches for the exact epoch and match',()=>{
 const receipt={epoch:4,match:2};
 assert.equal(personalMatches(receipt,{epoch:4,match:2}),true);
 for(const board of [null,{epoch:5,match:2},{epoch:4,match:3}])assert.equal(personalMatches(receipt,board),false);
 assert.equal(personalMatches(null,{epoch:4,match:2}),false);
});

test('a decision receipt ahead of the listener suppresses an obsolete-epoch read without exposing a different phase',()=>{
 const receipt={epoch:8,match:2};
 assert.equal(receiptCoversBoard(receipt,{epoch:7,match:2}),true);
 assert.equal(receiptCoversBoard(receipt,{epoch:8,match:2}),true);
 assert.equal(receiptCoversBoard(receipt,{epoch:9,match:2}),false);
 assert.equal(receiptCoversBoard(receipt,{epoch:7,match:1}),false);
 assert.equal(receiptCoversBoard(null,{epoch:8,match:2}),false);
 assert.equal(personalMatches(receipt,{epoch:7,match:2}),false);
});
