import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {test} from 'node:test';

async function loadTransport(){
  const original=globalThis.document;
  let transport;
  try{
    globalThis.document={documentElement:{dataset:{runtime:'firebase'}}};
    transport=await import('../packages/games/addadha/public/transport.js?test=live');
  }finally{
    if(original===undefined)delete globalThis.document;else globalThis.document=original;
  }
  return transport;
}

test('Addadha follows room signals and drops delayed room snapshots',async()=>{
  const transport=await loadTransport();
  const room={id:'room-one',revision:1,phase:'lobby',signal:'room-capability',serverTime:Date.now()};
  const messages=[];
  let notify,respond,reads=0,stopped=false;
  const observer=transport.gameObserver('/events',()=>{
    reads++;
    return new Promise(resolve=>{respond=resolve;});
  },room,{subscribe(key,next){
    assert.equal(key,room.signal);
    notify=next;
    return ()=>{stopped=true;};
  }});
  try{
    observer.onmessage=event=>messages.push(JSON.parse(event.data).revision);
    notify({revision:1,fromCache:false});
    assert.equal(reads,0);
    notify({revision:2,fromCache:false});
    assert.equal(reads,1);
    assert.equal(observer.accept({...room,revision:3}),true);
    respond({...room,revision:2});
    await setImmediate();
    assert.deepEqual(messages,[]);
    assert.equal(observer.accept({...room,id:'room-two',revision:99}),false);
    notify({revision:4,fromCache:false});
    respond({...room,revision:4});
    await setImmediate();
    assert.deepEqual(messages,[4]);
  }finally{observer.close();}
  assert.equal(stopped,true);
});

test('Addadha catches up if the room listener is silent at startup or misses a revision',async t=>{
  const {gameObserver}=await loadTransport();
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const room={id:'individual-one',revision:1,phase:'running',signal:'room-capability',serverTime:Date.now(),deadline:Date.now()+60_000};
  const messages=[];
  let notify,revision=2,reads=0;
  const observer=gameObserver('/events',async()=>{reads++;return {...room,revision,serverTime:Date.now()};},room,{subscribe(_key,next){
    notify=next;
    return ()=>{};
  }});
  try{
    observer.onmessage=event=>messages.push(JSON.parse(event.data).revision);
    t.mock.timers.tick(1200);
    await setImmediate();
    assert.deepEqual(messages,[2]);
    notify({revision:2,fromCache:false});
    revision=3;
    t.mock.timers.tick(1800);
    await setImmediate();
    assert.deepEqual(messages,[2,3]);
    revision=4;
    t.mock.timers.tick(4500);
    await setImmediate();
    assert.deepEqual(messages,[2,3,4]);
    assert.equal(reads,3);
  }finally{observer.close();}
});

test('A public team board renders from Firestore while the owner still reads the private view',async()=>{
  const {gameObserver}=await loadTransport();
  const room={id:'team-one',revision:1,phase:'ready',signal:'team-capability',serverTime:Date.now()};
  const board={...room,revision:2,question:{answers:[{text:'ألف',discovered:true},{hidden:true}]}};
  const payload={revision:2,board:JSON.stringify(board),fromCache:false};
  let notifyScreen,notifyOwner,screenReads=0,ownerReads=0;
  const display=gameObserver('/events',async()=>{screenReads++;return board;},room,{display:true,subscribe(_key,next){notifyScreen=next;return ()=>{};}});
  const owner=gameObserver('/events',async()=>{ownerReads++;return {...board,privateQuestion:{answers:[{text:'باء'}]}};},room,{subscribe(_key,next){notifyOwner=next;return ()=>{};}});
  const screenStates=[],ownerStates=[];
  display.onmessage=event=>screenStates.push(JSON.parse(event.data));
  owner.onmessage=event=>ownerStates.push(JSON.parse(event.data));
  try{
    notifyScreen(payload);
    notifyOwner(payload);
    await setImmediate();
    assert.equal(screenReads,0);
    assert.equal(ownerReads,1);
    assert.deepEqual(screenStates[0].question,board.question);
    assert.equal(screenStates[0].privateQuestion,undefined);
    assert.equal(ownerStates[0].privateQuestion.answers[0].text,'باء');
  }finally{display.close();owner.close();}
});
