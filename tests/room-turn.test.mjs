import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRoomTurn} from '../functions/src/room-turn.ts';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('same-room votes run in turn while independent rooms proceed',async()=>{
 const turn=createRoomTurn(),a=deferred(),trace=[];
 const first=turn('a',async()=>{trace.push('first');return a.promise;});
 const next=turn('a',async()=>{trace.push('next');return 2;});
 assert.equal(await turn('b',async()=>3),3);await tick();assert.deepEqual(trace,['first']);
 a.resolve(1);assert.deepEqual(await Promise.all([first,next]),[1,2]);assert.deepEqual(trace,['first','next']);
});
test('an aborted transaction releases its turn and does not poison later votes',async()=>{
 const turn=createRoomTurn(),a=deferred(),first=turn('a',()=>a.promise),next=turn('a',async()=>4);
 const rejected=assert.rejects(first,/abort/);a.reject(Error('abort'));await rejected;assert.equal(await next,4);
});
test('a slow predecessor triggers one ordinary transaction after the bounded wait',async()=>{
 const timers=new Map();let id=0;const turn=createRoomTurn({setTimer:fn=>{const key=++id;timers.set(key,fn);return key;},clearTimer:key=>timers.delete(key)});
 const a=deferred(),first=turn('a',()=>a.promise);let calls=0;
 const next=turn('a',async()=>{calls++;return 2;});await tick();assert.equal(calls,0);
 for(const fn of [...timers.values()])fn();assert.equal(await next,2);assert.equal(calls,1);
 a.resolve(1);await first;await tick();assert.equal(calls,1);assert.equal(timers.size,0);
});
test('full room/global bounds fall back immediately and settled entries are evicted',async()=>{
 const turn=createRoomTurn({maxRooms:1,maxPending:1,maxTotal:1}),a=deferred();
 const first=turn('a',()=>a.promise);assert.equal(await turn('a',async()=>2),2);assert.equal(await turn('b',async()=>3),3);
 a.resolve(1);await first;const b=deferred(),second=turn('b',()=>b.promise);let ran=false;
 const same=turn('b',async()=>{ran=true;return 4;});assert.equal(await same,4);assert.equal(ran,true);b.resolve(5);await second;
});
test('a failed fallback runs once even while a predecessor remains pending',async()=>{
 const timers=[];const turn=createRoomTurn({setTimer:fn=>{timers.push(fn);return timers.length;},clearTimer:()=>{}}),a=deferred();
 const first=turn('a',()=>a.promise);let calls=0;const next=turn('a',async()=>{calls++;throw Error('denied');});
 const rejected=assert.rejects(next,/denied/);await tick();timers[1]();await rejected;a.resolve(1);await first;await tick();assert.equal(calls,1);
});
