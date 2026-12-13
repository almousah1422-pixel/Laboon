export async function waitForCatalogueIndex(config,load,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 if(config.environment!=='development'||config.projectId!=='laboon-dev-dmm-2026')throw Error('Index readiness is development-only.');
 for(let attempt=0;attempt<40;attempt++){
  const indexes=await load();const index=indexes.find(index=>index.name.includes('/collectionGroups/games/')&&index.fields.filter(f=>f.fieldPath!=='__name__').map(f=>f.fieldPath+':'+f.order).join(',')==='visible:ASCENDING,order:ASCENDING');
  if(index?.state==='READY')return;if(index?.state==='NEEDS_REPAIR')throw Error('Catalogue index needs repair. Functions were not deployed.');
  console.log('Waiting for catalogue index readiness...');await sleep(15000);
 }throw Error('Catalogue index is not ready. Functions were not deployed.');
}
