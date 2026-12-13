// Server-owned CSS and React markup only; never accepts raw stored HTML.
export function publicHomeShell(shell:string,home:{markup:string;style:string},css:string){
 const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const preloads=home.markup.match(/<link\b[^>]*rel="preload"[^>]*\/>/g)||[];
 const markup=home.markup.replace(/<link\b[^>]*rel="preload"[^>]*\/>/g,'');
 return shell.replace(/<meta\b[^>]*name="viewport"[^>]*>/,tag=>tag+preloads.join(''))
  .replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g,'<style data-laboon-critical>'+css.replace(/<\/style/gi,'<\\/style')+'</style>')
  .replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g,'')
  .replace(/<script type="module"/g,'<script fetchpriority="low" type="module"')
  .replace('<div id="root"></div>',()=>'<div id="root" data-laboon-ssr="home">'+markup+'</div>')
  .replace('<html ','<html style="'+escape(home.style)+'" ');
}
