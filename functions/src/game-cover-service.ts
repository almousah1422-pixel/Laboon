import {randomUUID} from 'node:crypto';
import {getStorage} from 'firebase-admin/storage';
import {getFirestore} from 'firebase-admin/firestore';
import {HttpsError} from 'firebase-functions/v2/https';
import {getMyAccess,assertPermission} from './permission-service';
import {enforceRequestLimit} from './request-limits';
import {gameId as validateGameId} from './subscription-service';
import {gameRegistry} from './generated/game-registry';

const maxBytes=3*1024*1024;
const formats={
 'image/jpeg':{extension:'jpg',valid:(data:Buffer)=>data[0]===0xff&&data[1]===0xd8&&data[2]===0xff},
 'image/png':{extension:'png',valid:(data:Buffer)=>data.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))},
 'image/webp':{extension:'webp',valid:(data:Buffer)=>data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP'},
} as const;
function bucket(){const name=process.env.LABOON_STORAGE_BUCKET;if(!name)throw new HttpsError('failed-precondition','لم تُحدد حاوية تخزين أغلفة الألعاب.');return getStorage().bucket(name);}
function id(value:unknown){validateGameId(value);if(!gameRegistry.some(game=>game.id===value))throw new HttpsError('not-found','اللعبة غير مسجلة في لعبون.');return value;}
function parseImage(input:unknown){if(!input||typeof input!=='object')throw new HttpsError('invalid-argument','بيانات الصورة غير صالحة.');const value=input as {gameId?:unknown;contentType?:unknown;base64?:unknown};if(typeof value.contentType!=='string'||!Object.hasOwn(formats,value.contentType)||typeof value.base64!=='string'||value.base64.length===0||value.base64.length>Math.ceil(maxBytes*4/3)+8||!/^[A-Za-z0-9+/]+={0,2}$/.test(value.base64))throw new HttpsError('invalid-argument','اختر PNG أو JPG أو WebP بحجم لا يتجاوز 3 ميغابايت.');const type=value.contentType as keyof typeof formats,bytes=Buffer.from(value.base64,'base64');if(!bytes.length||bytes.length>maxBytes||bytes.toString('base64').replace(/=+$/,'')!==value.base64.replace(/=+$/,'')||!formats[type].valid(bytes))throw new HttpsError('invalid-argument','محتوى الصورة لا يطابق نوع الملف أو حجمه.');return{game:id(value.gameId),type,bytes};}

export async function uploadGameCover(uid:string,secret:unknown,input:unknown){
 const {game,type,bytes}=parseImage(input);const access=await getMyAccess(uid,secret);assertPermission(access,'games.manage',game);await enforceRequestLimit(uid,secret,'game-cover-upload',30);
 const path=`game-covers/${game}/${uid}/${randomUUID()}.${formats[type].extension}`,token=randomUUID(),store=bucket();
 await store.file(path).save(bytes,{resumable:false,metadata:{contentType:type,cacheControl:'public,max-age=31536000,immutable',metadata:{firebaseStorageDownloadTokens:token}}});
 return{url:`https://firebasestorage.googleapis.com/v0/b/${store.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`};
}
export async function deleteGameCover(uid:string,secret:unknown,input:unknown){
 if(!input||typeof input!=='object')throw new HttpsError('invalid-argument','بيانات صورة الغلاف غير صالحة.');const value=input as {gameId?:unknown;url?:unknown};const game=id(value.gameId);const access=await getMyAccess(uid,secret);assertPermission(access,'games.manage',game);await enforceRequestLimit(uid,secret,'game-cover-delete',60);
 if(typeof value.url!=='string')throw new HttpsError('invalid-argument','رابط صورة الغلاف غير صالح.');let parsed:URL,path='';try{parsed=new URL(value.url);path=decodeURIComponent(parsed.pathname.slice(parsed.pathname.indexOf('/o/')+3));}catch{throw new HttpsError('invalid-argument','رابط صورة الغلاف غير صالح.');}
 const store=bucket(),prefix=`/v0/b/${store.name}/o/`;if(parsed.origin!=='https://firebasestorage.googleapis.com'||!parsed.pathname.startsWith(prefix)||parsed.searchParams.get('alt')!=='media'||!parsed.searchParams.has('token')||!new RegExp(`^game-covers/${game}/[A-Za-z0-9_-]{1,128}/[0-9a-f-]{36}\\.(?:jpg|png|webp)$`).test(path))throw new HttpsError('permission-denied','يمكن حذف الأغلفة المرفوعة للعبة المحددة فقط.');
 const ref=getFirestore().doc(`games/${game}`),doc=await ref.get();if(doc.data()?.coverImageUrl===value.url)throw new HttpsError('failed-precondition','احفظ حذف الغلاف من إعدادات اللعبة أولًا.');await store.file(path).delete({ignoreNotFound:true});return{deleted:true};
}
