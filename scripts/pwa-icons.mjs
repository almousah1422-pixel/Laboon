import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {root} from './environment.mjs';
const require=createRequire(root+'package.json');
const {PNG}=require('pngjs');
const source=PNG.sync.read(readFileSync(root+'apps/web/public/brand/2026/logos/logo-compactdie-reverse.png'));
const folder=root+'apps/web/public/pwa/';mkdirSync(folder,{recursive:true});
// Preserve the original artwork with the requested light 10% petrol margin.
// Every icon uses the requested petrol background behind the original lime die.
// Composite transparent corners only; preserve the original die and diamonds.
for(const [name,size,opaque] of [['apple-touch-icon',180,true],['icon-192',192,true],['icon-512',512,true],['maskable-192',192,true],['maskable-512',512,true]]){
 const out=new PNG({width:size,height:size});const margin=Math.round(size*.10),side=size-2*margin;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const p=(y*size+x)*4;
   if(x<margin||y<margin||x>=size-margin||y>=size-margin){out.data.set([18,59,58,255],p);continue;}
   const left=(x-margin)*source.width/side,right=(x-margin+1)*source.width/side,top=(y-margin)*source.height/side,bottom=(y-margin+1)*source.height/side;
   let sum=[0,0,0],area=0,alpha=0;
   for(let sy=Math.floor(top);sy<Math.ceil(bottom);sy++)for(let sx=Math.floor(left);sx<Math.ceil(right);sx++){
    const w=(Math.min(right,sx+1)-Math.max(left,sx))*(Math.min(bottom,sy+1)-Math.max(top,sy));const q=(sy*source.width+sx)*4,a=source.data[q+3]/255;
    for(let c=0;c<3;c++)sum[c]+=w*source.data[q+c]*a;area+=w;alpha+=w*a;
   }
   const petrol=[18,59,58];
   const color=sum.map((v,c)=>Math.round(opaque?(v+petrol[c]*(area-alpha))/area:alpha?v/alpha:petrol[c]));
   out.data.set([...color,opaque?255:Math.round(255*alpha/area)],p);
 }
 writeFileSync(folder+name+'.png',PNG.sync.write(out));
}
