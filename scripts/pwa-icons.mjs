import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {root} from './environment.mjs';
const require=createRequire(root+'package.json');
const {PNG}=require('pngjs');
const source=PNG.sync.read(readFileSync(root+'apps/web/public/brand/2026/logos/logo-compactdie-color.png'));
const folder=root+'apps/web/public/pwa/';mkdirSync(folder,{recursive:true});
// Area resampling with alpha compositing preserves the original artwork/colors.
for(const [name,size,scale] of [['apple-touch-icon',180,.8],['icon-192',192,.8],['icon-512',512,.8],['maskable-192',192,.54],['maskable-512',512,.54]]){
 const out=new PNG({width:size,height:size});const side=Math.round(size*scale),offset=Math.floor((size-side)/2);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const p=(y*size+x)*4;let color=[243,237,225];
  if(x>=offset&&x<offset+side&&y>=offset&&y<offset+side){
   const left=(x-offset)*source.width/side,right=(x-offset+1)*source.width/side,top=(y-offset)*source.height/side,bottom=(y-offset+1)*source.height/side;
   let sum=[0,0,0],area=0;
   for(let sy=Math.floor(top);sy<Math.ceil(bottom);sy++)for(let sx=Math.floor(left);sx<Math.ceil(right);sx++){
    const w=(Math.min(right,sx+1)-Math.max(left,sx))*(Math.min(bottom,sy+1)-Math.max(top,sy));const q=(sy*source.width+sx)*4,a=source.data[q+3]/255;
    for(let c=0;c<3;c++)sum[c]+=w*(source.data[q+c]*a+color[c]*(1-a));area+=w;
   }
   color=sum.map(v=>Math.round(v/area));
  }
  out.data.set([...color,255],p);
 }
 writeFileSync(folder+name+'.png',PNG.sync.write(out));
}
