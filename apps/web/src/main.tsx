import {installDiagnostics} from '../../../packages/core/diagnostics';
installDiagnostics('platform');
import {AccountAccessProvider} from './app/useAccountAccess';
import {observePerformance} from '../../../packages/core/performance';
observePerformance();
import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { App } from './app/App';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AuthProvider } from './app/AuthProvider';
import '../../../packages/design-system/tokens.css';
import '../../../packages/design-system/components.css';
import './styles/global.css';
import './styles/site-brand.css';
import './styles/platform-chrome.css';
import './styles/pwa.css';
import {registerPwa} from './pwa/register';
import {primeSiteVisuals} from './styles/site-visual-cache';
if(!document.getElementById('root')?.dataset.laboonSsr)primeSiteVisuals(location.pathname);
registerPwa();

try {
  for (let index = localStorage.length - 1; index >= 0; index--) {
    const key = localStorage.key(index);
    if (key?.startsWith('laaboon:bank-al-kalimat:active:v1:')) localStorage.removeItem(key);
  }
} catch {
  // Storage can be unavailable in privacy-restricted browser contexts.
}
import './styles/brand-fonts.css';
const root=document.getElementById('root')!;
const application=(<React.StrictMode><BrowserRouter><AppErrorBoundary><AuthProvider><AccountAccessProvider><App/></AccountAccessProvider></AuthProvider></AppErrorBoundary></BrowserRouter></React.StrictMode>);
if(root.dataset.laboonSsr==='home')hydrateRoot(root,application);else createRoot(root).render(application);

