import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {test} from 'node:test';

test('Addadha follows room signals and drops delayed room snapshots',async()=>{
  const original=globalThis.document;
  let transport;
  try{
    globalThis.document={documentElement:{dataset:{runtime:'firebase'}}};
    transport=await import('../packages/games/addadha/public/transport.js?test=live');
  }finally{
    if(original===undefined)delete globalThis.document;else globalThis.document=original;
  }
  const room={id:'room-one',revision:1,phase:'lobby',signal:'room-capability'};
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
