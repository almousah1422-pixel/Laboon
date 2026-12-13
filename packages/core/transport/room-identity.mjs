// Keep only a successfully issued UID, never a bearer token or permission result.
export function createRoomIdentityConnector({ready,user,needsGuest,issue,signIn,unauthenticated}){
 let flight;let issuedUid;let refreshFailed=false;
 return function connect(){
  if(flight)return flight;
  const run=(async()=>{await ready();let current=user();let issuedNow=false;
   if(needsGuest(current)&&(!current||current.isAnonymous||current.uid!==issuedUid||refreshFailed)){
    const identity=await issue();current=await signIn(identity.token);
    if(current.uid!==identity.uid)throw unauthenticated();
    issuedUid=current.uid;refreshFailed=false;issuedNow=true;
   }
   if(!current)throw unauthenticated();
   // Refresh reused guest credentials so a disabled/revoked user cannot coast on a cached ID token.
   try{await current.getIdToken(!issuedNow&&current.uid===issuedUid);}catch(error){refreshFailed=true;throw error;}
   return current.uid;
  })();
  flight=run.finally(()=>{flight=undefined;});return flight;
 };
}
