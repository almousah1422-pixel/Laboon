import type {CSSProperties} from 'react';
import {Card,Button} from '../../../../packages/design-system';
import type {SiteContent,SiteLogoVariant,SiteLoadingLogo} from '../../../../packages/shared-types/site-content';
import {contrast} from '../../../../packages/shared-types/brand-theme';
import {SITE_LOGOS,logoAsset,identifySiteLogo,loadingLogoUrl,headerLogoUrl,LOADING_SYMBOLS,loadingSymbolAsset,loadingSymbolSetting,selectedLoadingSymbol,automaticLoadingLogo} from '../styles/site-logos';
import {headerBackground} from '../styles/site-brand';
type Props={form:SiteContent;busy:boolean;progress:number|null;onSiteLogoChange:(url:string|null)=>void;onLoadingLogoChange:(value:SiteLoadingLogo)=>void;onUpload:(file:File)=>void};
function LogoOptions({background,selected,onSelect,label}:{background:string;selected:SiteLogoVariant|null;onSelect:(variant:SiteLogoVariant)=>void;label:string}){return <div className="logo-choices" role="radiogroup" aria-label={label}>{SITE_LOGOS.map(logo=><button type="button" role="radio" key={logo.id} className="logo-choice" aria-checked={selected===logo.id} onClick={()=>onSelect(logo.id)}><span className="logo-choice-art" style={{backgroundColor:background}}><img src={logoAsset(logo.id)} alt={logo.label}/></span><span className="logo-choice-caption"><strong>{logo.label}</strong><span>{selected===logo.id?'✓ محدد':'اختيار'}</span></span></button>)}</div>;}
function UploadLogo({label,onFile,busy,progress}:{label:string;onFile:(file:File)=>void;busy:boolean;progress:number|null}){return <label className="admin-file"><span>{label}</span><small className="image-size-hint">المقاس الموصى به: 1200 × 410 بكسل للأفقي، أو 600 × 400 للأساسي؛ تُعرض الصورة كاملة بنسبها الأصلية داخل المساحة نفسها.</small><input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event=>{const file=event.currentTarget.files?.[0];if(file)onFile(file);event.currentTarget.value='';}}/><small>PNG أو JPG أو WebP، حتى 3 ميغابايت. يفضل PNG بخلفية شفافة.</small>{progress!==null&&<progress max="100" value={progress} aria-label="نسبة رفع الشعار"/>}</label>;}
export function SiteLogoSettings({form,busy,progress,onSiteLogoChange,onLoadingLogoChange,onUpload}:Props){
 const background=headerBackground(form.theme),selected=identifySiteLogo(headerLogoUrl(form.logoUrl));
 const foreground=contrast(background,'#123B3A')>=contrast(background,'#F3EDE1')?'#123B3A':'#F3EDE1';
 const previewStyle={backgroundColor:background,color:foreground} as CSSProperties;
 return <div className="stack site-logo-settings"><Card><h2>شعار الموقع</h2><p>اختر أي نسخة بحرية. خلفيات المعاينة تتبع لون الهيدر، واختيار الشعار يبقى ثابتًا عند تغيير الألوان.</p>
 <LogoOptions label="نسخ شعار الموقع" background={background} selected={selected} onSelect={variant=>onSiteLogoChange(logoAsset(variant))}/>
 <div className="logo-live-preview header-logo-preview" style={previewStyle} aria-label="معاينة الشعار داخل الهيدر"><span className="brand-logo"><img className="ds-logo" src={headerLogoUrl(form.logoUrl)} alt="معاينة شعار الموقع قبل الحفظ"/></span><nav>الرئيسية　عن لعبون　ألعابنا</nav></div>
 {form.logoUrl&&!identifySiteLogo(form.logoUrl)&&<p>شعار مخصص محدد للموقع.</p>}
 <UploadLogo label="رفع شعار مخصص للموقع" busy={busy} progress={progress} onFile={onUpload}/>
 <div className="actions"><Button type="button" variant="secondary" onClick={()=>onSiteLogoChange(logoAsset('horizontal-color'))}>استخدام الشعار الأفقي الملون</Button></div></Card>
 <Card><h2>رمز شاشة التحميل</h2><p>اختر أي نسخة أصلية؛ يبقى الاختيار اليدوي ثابتًا عند تغيير الخلفية، ومستقلًا عن لون الهيدر وشعاره.</p>
 <p>النسخ الأحادية تحتوي معينات شفافة تُظهر لون خلفية الموقع، دون إعادة تلوين ملف الرمز.</p>
 <div className="loading-symbol-options" role="radiogroup" aria-label="خيارات رمز شاشة التحميل">
 <button type="button" role="radio" className="theme-swatch" aria-checked={!selectedLoadingSymbol(form.loadingLogo)} onClick={()=>onLoadingLogoChange({...automaticLoadingLogo})}><strong>تلقائي حسب الخلفية</strong><span>بترولي للخلفيات الفاتحة وليموني للغامقة</span></button>
 <div className="logo-choices loading-symbol-choices">{LOADING_SYMBOLS.map(symbol=><button type="button" role="radio" key={symbol.id} className="logo-choice" aria-checked={selectedLoadingSymbol(form.loadingLogo)===symbol.id} onClick={()=>onLoadingLogoChange(loadingSymbolSetting(symbol.id))}><span className="logo-choice-art" style={{backgroundColor:form.theme.background}}><img src={loadingSymbolAsset(symbol.id)} alt={symbol.label}/></span><span className="logo-choice-caption"><strong>{symbol.label}</strong><span>{selectedLoadingSymbol(form.loadingLogo)===symbol.id?'✓ محدد':'اختيار'}</span></span></button>)}</div></div>
 <div className="loading-symbol-preview" style={{backgroundColor:form.theme.background}} aria-label="معاينة رمز شاشة التحميل"><img className="ds-loading-mark" src={loadingLogoUrl(form.loadingLogo,form.theme.background)} alt=""/></div></Card></div>;
}
