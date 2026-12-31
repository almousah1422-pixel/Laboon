import {createHash,randomBytes} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
import type {DocumentSnapshot,Firestore,Transaction} from 'firebase-admin/firestore';

export type PlatformMatch={sessionId:string;expiresAt:number};
export type Room={
  id:string;owner:string;mode?:'individual';phase:string;revision:number;updatedAt:number;
  deadline:number|null;platformMatch?:PlatformMatch;players?:{accountOwner?:string|null;left:boolean}[];
};
export type Limit={start:number;count:number};
type Limits=[string,Limit][];
type History=Record<string,number>;
export type State={
  db:{rooms:Record<string,Room>;history:Record<string,History>;categories:unknown[]};
  previews:[string,{expires:number}][];limits:Limits;joinLimits:Limits;
};
export type StoredRoom={room:Room;signal:string;limits:Limits};

export function pack(value:unknown){
  const buffer=gzipSync(JSON.stringify(value));
  if(buffer.length>850_000)throw Error('Addadha storage capacity exceeded.');
  return buffer;
}
export function unpack<T>(buffer:Buffer):T{return JSON.parse(gunzipSync(buffer).toString()) as T;}
export const roomRef=(db:Firestore,id:string)=>db.doc(`addadhaRooms/${id}`);
export const ownerRef=(db:Firestore,uid:string)=>db.doc(`addadhaRoomOwners/${uid}`);
export const historyRef=(db:Firestore,uid:string)=>db.doc(`addadhaRoomHistory/${uid}`);
export const signalRef=(db:Firestore,secret:string)=>db.doc(`addadhaRoomSignals/${secret}`);
export const joinLimitRef=(db:Firestore,ip:string)=>db.doc('addadhaJoinLimits/'+createHash('sha256').update(ip).digest('hex'));
export const record=(room:Room,limits:Limits=[]):StoredRoom=>({room,signal:randomBytes(32).toString('hex'),limits});
export const roomFrom=(snap:DocumentSnapshot):StoredRoom|undefined=>snap.exists?unpack(snap.get('compressed')):undefined;
export const roomExpiry=(room:Room)=>Math.min(room.platformMatch?.expiresAt??Infinity,room.phase==='running'?Infinity:room.updatedAt+72*60*60_000);
export const transitionDue=(room:Room,now=Date.now())=>roomExpiry(room)<=now||(room.phase==='running'&&room.deadline!==null&&room.deadline<=now);

export function writeRoom(tx:Transaction,db:Firestore,current:StoredRoom,previous?:StoredRoom,publicBoard?:unknown){
  const {room,signal}=current;
  const accounts=[...new Set(room.players?.filter(player=>!player.left&&player.accountOwner).map(player=>player.accountOwner!)??[])];
  tx.set(roomRef(db,room.id),{compressed:pack(current),individualAccounts:accounts});
  if(previous&&previous.signal!==signal)tx.delete(signalRef(db,previous.signal));
  if(!previous||room.revision!==previous.room.revision||previous.signal!==signal){
    const expiry=roomExpiry(room);
    tx.set(signalRef(db,signal),{
      revision:room.revision,readUntil:Number.isFinite(expiry)?expiry:room.updatedAt+72*60*60_000,
      ...(publicBoard===undefined?{}:{board:JSON.stringify(publicBoard)}),
    });
  }
  if(!previous)tx.set(ownerRef(db,room.owner),{roomId:room.id});
}

export function deleteRoom(tx:Transaction,db:Firestore,current:StoredRoom,clearOwner=true){
  tx.delete(roomRef(db,current.room.id));
  tx.delete(signalRef(db,current.signal));
  if(clearOwner)tx.delete(ownerRef(db,current.room.owner));
}

let migration:Promise<void>|undefined;
export function ensureRoomsSeparated(db:Firestore){
  return migration??=migrate(db).catch(error=>{migration=undefined;throw error;});
}

async function migrate(db:Firestore){
  const ref=db.doc('addadhaBeta/state');
  if((await ref.get()).get('roomsVersion')===1)return;
  // Limit each transaction while keeping room data and the old document in sync.
  let more=true;
  while(more){
    more=await db.runTransaction(async tx=>{
      const snapshot=await tx.get(ref);
      if(snapshot.get('roomsVersion')===1)return false;
      const buffer=snapshot.get('compressed') as Buffer|undefined;
      if(!buffer){tx.set(ref,{roomsVersion:1},{merge:true});return false;}
      const state=unpack<State>(buffer);
      const batch=Object.entries(state.db.rooms).slice(0,40);
      for(const [id,room] of batch){
        if(roomExpiry(room)>Date.now())writeRoom(tx,db,record(room,state.limits.filter(([key])=>key.startsWith(id+':'))));
        delete state.db.rooms[id];
      }
      if(!Object.keys(state.db.rooms).length){
        state.joinLimits=state.joinLimits.filter(([,value])=>Date.now()-value.start<60_000);
        for(const [ip,limit] of state.joinLimits.splice(0,100))tx.set(joinLimitRef(db,ip),limit);
        state.limits=[];
      }
      const pending=Object.keys(state.db.rooms).length>0||state.joinLimits.length>0;
      tx.set(ref,{compressed:pack(state),roomsVersion:pending?0:1},{merge:true});
      return pending;
    });
  }
}
