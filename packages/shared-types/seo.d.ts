export type SeoPageKey='home'|'about'|'games'|'subscribe'|'faq'|'privacy';
export interface SeoEntry {title:string;description:string;slug:string;canonical:string;image:string|null;imageAlt:string;keywords:string;indexable:boolean}
export interface SeoSettings {
 siteName:string;englishName:string;title:string;description:string;keywords:string;canonical:string;ogImage:string|null;favicon:string|null;language:string;seoEnabled:boolean;allowIndexing:boolean;indexable:boolean;googleVerification:string;
 pages:Record<SeoPageKey,SeoEntry>;
 games:Record<string,SeoEntry>;
}
export interface SeoDocument {settings:SeoSettings;revision:number}
export interface SeoUpdate {settings:SeoSettings;expectedRevision:number;operationId:string}
