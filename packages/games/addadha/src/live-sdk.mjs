import {initializeApp} from 'firebase/app';
import {connectFirestoreEmulator,doc,initializeFirestore,onSnapshot} from 'firebase/firestore';

let database;

export function watchRoomSignal(key,next,fail){
  if(!database){
    const local=location.hostname==='127.0.0.1'||location.hostname==='localhost';
    const app=initializeApp(local?__ADDADHA_LOCAL_FIREBASE__:__ADDADHA_DEVELOPMENT_FIREBASE__,'addadha-room-signals');
    database=initializeFirestore(app,{});
    if(local)connectFirestoreEmulator(database,'127.0.0.1',8080);
  }
  return onSnapshot(doc(database,'addadhaRoomSignals',key),{includeMetadataChanges:true},snapshot=>{
    next({revision:snapshot.data()?.revision,fromCache:snapshot.metadata.fromCache});
  },fail);
}
