import {readFileSync} from 'node:fs';
const fonts=JSON.parse(readFileSync(new URL('./development-fonts.json',import.meta.url),'utf8'));
export function developmentFontCss(css,mode){if(mode!=='development')return css;return css.replace(/@font-face\{[^}]*font-family:"IBM Plex Sans Arabic"[^}]*\}/g,rule=>{const weight=Object.keys(fonts).find(name=>rule.includes('IBMPlexSansArabic-'+name+'.woff2'));return weight?fonts[weight].map(part=>rule.replace('/fonts/IBMPlexSansArabic-'+weight+'.woff2',part.path).replace(/}$/, ';unicode-range:'+part.range+'}')).join('\n'):rule;});}
export function developmentFontHtml(html,mode){if(mode!=='development')return html;for(const name of ['Regular','Bold'])html=html.replace('/fonts/IBMPlexSansArabic-'+name+'.woff2',fonts[name][0].path);return html;}
export function developmentFontPlugin(mode){return{name:'development-font-partitions',enforce:'pre',transform(source,id){if(id.replaceAll('\\','/').endsWith('/styles/brand-fonts.css'))return developmentFontCss(source,mode);},transformIndexHtml:{order:'pre',handler:html=>developmentFontHtml(html,mode)}};}

