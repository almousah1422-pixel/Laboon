import {existsSync,readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs';import {join,dirname} from 'node:path';
const valid=p=>/^(?:assets|al-taghia\/assets)\/[^/]+-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(p);
function list(root){return ['assets','al-taghia/assets'].flatMap(dir=>existsSync(join(root,dir))?readdirSync(join(root,dir)).map(name=>dir+'/'+name).filter(valid):[]);}
export function retainBuildAssets(root,mode){
 if(mode!=='development')return ()=>{};const dist=join(root,'apps/web/dist'),manifest=join(root,'.local/asset-retention-development.json');
 let history=[];try{history=JSON.parse(readFileSync(manifest,'utf8'));}catch{history=[list(dist)];}
 const previous=history.slice(0,2).map(files=>files.filter(valid));const bytes=new Map();for(const file of previous.flat())if(existsSync(join(dist,file)))bytes.set(file,readFileSync(join(dist,file)));
 return ()=>{const current=list(dist);for(const [file,data] of bytes)if(!existsSync(join(dist,file))){mkdirSync(dirname(join(dist,file)),{recursive:true});writeFileSync(join(dist,file),data);}
 mkdirSync(dirname(manifest),{recursive:true});writeFileSync(manifest,JSON.stringify([current,...previous]));};
}
