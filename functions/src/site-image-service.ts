import {randomUUID} from 'node:crypto';
import {getStorage} from 'firebase-admin/storage';
import {getFirestore} from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import {HttpsError} from 'firebase-functions/v2/https';
import {getMyAccess,assertPermission} from './permission-service';
import {enforceRequestLimit} from './request-limits';
const maxBytes=3*1024*1024;
const formats={
 'image/jpeg':{extension:'jpg',valid:(data:Buffer)=>data[0]===0xff&&data[1]===0xd8&&data[2]===0xff},
 'image/png':{extension:'png',valid:(data:Buffer)=>data.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))},
 'image/webp':{extension:'webp',valid:(data:Buffer)=>data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP'},
} as const;
function siteBucket(){let firebaseBucket:string|undefined;try{const config=JSON.parse(process.env.FIREBASE_CONFIG||'{}') as {storageBucket?:unknown};if(typeof config.storageBucket==='string')firebaseBucket=config.storageBucket;}catch{}const name=process.env.LABOON_STORAGE_BUCKET||firebaseBucket;if(!name)throw new HttpsError('failed-precondition','لم يُحدد اسم حاوية Firebase Storage لهذا المشروع.');return getStorage().bucket(name);}
export async function uploadSiteImage(uid:string,secret:unknown,input:unknown){
 const access=await getMyAccess(uid,secret);assertPermission(access,'site.manage');await enforceRequestLimit(uid,secret,'site-image-upload',20);
 if(!input||typeof input!=='object')throw new HttpsError('invalid-argument','بيانات الصورة غير صالحة.');
 const value=input as {contentType?:unknown;base64?:unknown};
 if(typeof value.contentType!=='string'||!Object.hasOwn(formats,value.contentType)||typeof value.base64!=='string'||value.base64.length===0||value.base64.length>Math.ceil(maxBytes*4/3)+8||!/^[A-Za-z0-9+/]+={0,2}$/.test(value.base64))throw new HttpsError('invalid-argument','اختر صورة PNG أو JPG أو WebP بحجم لا يتجاوز 3 ميغابايت.');
 const contentType=value.contentType as keyof typeof formats;const bytes=Buffer.from(value.base64,'base64');
 if(bytes.length===0||bytes.length>maxBytes||bytes.toString('base64').replace(/=+$/,'')!==value.base64.replace(/=+$/,'')||!formats[contentType].valid(bytes))throw new HttpsError('invalid-argument','تعذر قراءة الصورة. تحقق من نوع الملف وحجمه.');
 const path='site-assets/'+uid+'/'+randomUUID()+'.'+formats[contentType].extension;const token=randomUUID();const bucket=siteBucket();
 try{await bucket.file(path).save(bytes,{resumable:false,metadata:{contentType,cacheControl:'public,max-age=31536000,immutable',metadata:{firebaseStorageDownloadTokens:token}}});}
 catch(error){const detail=error as {code?:unknown;message?:unknown};const code=String(detail?.code??'unknown');logger.error('Admin site image upload failed',{uid,bucket:bucket.name,contentType,bytes:bytes.length,storageCode:code});if(code==='404'||code==='storage/bucket-not-found')throw new HttpsError('failed-precondition','حاوية Firebase Storage غير متاحة لهذا المشروع. تحقق من تفعيل Storage وربط الحاوية الافتراضية.');if(code==='403'||code==='storage/unauthorized'||code==='storage/unauthenticated')throw new HttpsError('failed-precondition','حاوية Firebase Storage رفضت الحفظ. يلزم منح وظيفة لعبون صلاحية الكتابة إلى الحاوية.');throw new HttpsError('unavailable','تعذّر حفظ الصورة في Firebase Storage. تحقق من توفر الخدمة ثم أعد المحاولة.');}
 return{url:'https://firebasestorage.googleapis.com/v0/b/'+bucket.name+'/o/'+encodeURIComponent(path)+'?alt=media&token='+token};
}

export async function deleteSiteImage(uid:string,secret:unknown,input:unknown){
 const access=await getMyAccess(uid,secret);assertPermission(access,'site.manage');await enforceRequestLimit(uid,secret,'site-image-delete',40);
 if(!input||typeof input!=='object'||typeof (input as {url?:unknown}).url!=='string')throw new HttpsError('invalid-argument','رابط الصورة غير صالح.');
 const urlText=(input as {url:string}).url;let url:URL;try{url=new URL(urlText);}catch{throw new HttpsError('invalid-argument','رابط الصورة غير صالح.');}
 const bucket=siteBucket(),prefix=`/v0/b/${bucket.name}/o/`;
 if(url.origin!=='https://firebasestorage.googleapis.com'||!url.pathname.startsWith(prefix)||url.searchParams.get('alt')!=='media'||!url.searchParams.get('token'))throw new HttpsError('permission-denied','يمكن حذف الصور التي رفعتها إدارة لعبون فقط.');
 let path:string;try{path=decodeURIComponent(url.pathname.slice(prefix.length));}catch{throw new HttpsError('invalid-argument','رابط الصورة غير صالح.');}
 const safeUid=uid.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');if(!new RegExp(`^site-assets/${safeUid}/[0-9a-f-]{36}\\.(?:jpg|png|webp)$`).test(path))throw new HttpsError('permission-denied','يمكن حذف الصور التي رفعتها إدارة لعبون فقط.');
 const firestore=getFirestore(),snapshot=await firestore.doc('siteContent/main').get(),content=snapshot.data()?.content as {logoUrl?:unknown;loadingLogo?:{url?:unknown};heroImageUrl?:unknown;banners?:Array<{imageUrl?:unknown}>}|undefined;
 const references=[content?.logoUrl,content?.loadingLogo?.url,content?.heroImageUrl,...(Array.isArray(content?.banners)?content.banners.map(item=>item?.imageUrl):[])];
 if(references.some(value=>value===urlText))throw new HttpsError('failed-precondition','لا يمكن حذف صورة ما زالت مستخدمة في الموقع.');
 await bucket.file(path).delete({ignoreNotFound:true});return{deleted:true};
}
