import {Suspense} from 'react';
import {renderToString} from 'react-dom/server';
import {StaticRouter,Routes,Route} from 'react-router';
import {SiteContentProvider} from '../app/SiteContentProvider';
import {SiteLayout} from '../layouts/SiteLayout';
import {HomePage} from '../pages/HomePage';
import {siteThemeCssVars} from '../../../../packages/shared-types/brand-theme';
import type {SiteContent} from '../../../../packages/shared-types/site-content';
export {publicCoverMedia} from '../../../../packages/core/public-cover-media';
// A per-request provider; no shared mutable public content or auth state.
export function renderPublicHome(content:SiteContent){return {markup:renderToString(<StaticRouter location="/"><SiteContentProvider initialContent={content}><SiteLayout><Suspense><Routes><Route path="/" element={<HomePage/>}/></Routes></Suspense></SiteLayout></SiteContentProvider></StaticRouter>),style:Object.entries(siteThemeCssVars(content.theme)).map(([key,value])=>key+':'+value).join(';')};}
