import {useEffect,useState} from 'react';
import {Link} from 'react-router';
import {Button,LinkButton} from '../../../../packages/design-system';
import type {SiteContent} from '../../../../packages/shared-types/site-content';

export function BannerCarousel({banners,cornerStyle,priority='auto'}:{priority?:'high'|'low'|'auto';banners:SiteContent['banners'];cornerStyle:SiteContent['bannerCornerStyle']}){
 const saved=banners.filter(b=>!b.hidden&&(b.title||b.text||b.imageUrl||b.href));
 const isDefault=saved.length===0;
 const visible=isDefault?[{title:'جمعتكم أحلى مع لعبون',text:'اكتشفوا ألعابًا تجمعكم وتحوّل كل جلسة إلى لحظة حلوة.',imageUrl:null,href:null,buttonText:'مشاهدة الألعاب',buttonVisible:true}]:saved;
 const [index,setIndex]=useState(0),[paused,setPaused]=useState(false);
 const activeIndex=Math.min(index,visible.length-1);
 useEffect(()=>{setIndex(i=>Math.min(i,visible.length-1));},[visible.length]);
 useEffect(()=>{if(visible.length<2||paused||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const timer=window.setInterval(()=>setIndex(i=>(i+1)%visible.length),5500);return()=>window.clearInterval(timer);},[visible.length,paused]);
 const move=(direction:number)=>setIndex(i=>(i+direction+visible.length)%visible.length);
 return <section className={`banner-bleed banner-bleed--${cornerStyle}`} aria-label="إعلانات لعبون" onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocusCapture={()=>setPaused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setPaused(false);}}>
  {/* Overlapping grid items reserve the tallest slide, including wrapped copy. */}
  <div className="banner-track">{visible.map((banner,i)=><div className={`banner-slide${banner.imageUrl?' banner-slide--with-image':''}`} key={i} data-active={i===activeIndex} aria-hidden={i!==activeIndex} inert={i!==activeIndex}>
   {banner.imageUrl?<img className="banner-image" src={banner.imageUrl} srcSet={'imageSrcSet' in banner?banner.imageSrcSet:undefined} width={'imageWidth' in banner?banner.imageWidth:undefined} height={'imageHeight' in banner?banner.imageHeight:undefined} sizes="(max-width:680px) calc(100vw - 32px), calc(100vw - 64px)" alt="" decoding="async" loading={i===activeIndex?'eager':'lazy'} fetchPriority={i===0?priority:'low'}/>:<div className="banner-shade"/>}
   <div className="banner-copy">
    {banner.title&&<h2>{banner.title}</h2>}{banner.text&&<p>{banner.text}</p>}
    <div className="banner-button-slot">
     {banner.buttonVisible&&banner.buttonText&&banner.href?.startsWith('/')&&<Link className="ds-button ds-button--primary" to={banner.href}>{banner.buttonText}</Link>}
     {banner.buttonVisible&&banner.buttonText&&banner.href&&!banner.href.startsWith('/')&&<a className="ds-button ds-button--primary" href={banner.href} target="_blank" rel="noopener noreferrer">{banner.buttonText}</a>}
     {banner.buttonVisible&&banner.buttonText&&!banner.href&&isDefault&&<LinkButton to="/games">{banner.buttonText}</LinkButton>}
    </div>
   </div>
  </div>)}</div>
  {visible.length>1&&<div className="banner-controls"><Button type="button" variant="secondary" aria-label="البنر السابق" onClick={()=>move(-1)}>→</Button><div className="banner-dots" aria-label="اختيار البنر">{visible.map((item,i)=><button key={i} type="button" className="banner-dot" aria-label={item.title||`البنر ${i+1}`} aria-current={i===activeIndex?'true':undefined} onClick={()=>setIndex(i)}/>)}</div><Button type="button" variant="secondary" aria-label="البنر التالي" onClick={()=>move(1)}>←</Button></div>}
 </section>;
}
