import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {MemoryRouter} from 'react-router';
import {createServer} from 'vite';

test('Addadha content administration renders inside the Laboon page and retains Laboon site branding',async()=>{
  const server=await createServer({
    root:fileURLToPath(new URL('../apps/web',import.meta.url)),configLoader:'native',mode:'emulator',
    server:{middlewareMode:true},appType:'custom',
  });
  try{
    const file=fileURLToPath(new URL('../packages/games/addadha/admin.tsx',import.meta.url)).replaceAll('\\','/');
    const {default:Admin}=await server.ssrLoadModule('/@fs/'+file);
    const {isGameSurface}=await server.ssrLoadModule('/src/styles/site-brand.ts');
    const html=renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(Admin)));
    assert.match(html,/<h1>إدارة محتوى عدّدها<\/h1>/);
    assert.match(html,/href="\/admin\/games\/addadha"/);
    assert.match(html,/class="ds-dialog addadha-admin__dialog"/);
    assert.doesNotMatch(html,/<iframe/);
    assert.equal(isGameSurface('/admin/games/addadha/content'),false);
    assert.equal(isGameSurface('/admin/games/al-taghia/content'),true);
    assert.equal(isGameSurface('/play/addadha'),true);

    const {GameModuleShell}=await server.ssrLoadModule('/src/pages/GameModulePage.tsx');
    const designSystem=fileURLToPath(new URL('../packages/design-system/index.tsx',import.meta.url)).replaceAll('\\','/');
    const {LoadingLogoContext,LoadingState}=await server.ssrLoadModule('/@fs/'+designSystem);
    const sharedLogo='/brand/2026/test-platform-loading.svg';
    const withSiteLogo=child=>React.createElement(LoadingLogoContext.Provider,{value:sharedLogo},child);
    function loading({path,admin,content}){
      return renderToStaticMarkup(withSiteLogo(React.createElement(MemoryRouter,{initialEntries:[path]},
        React.createElement(GameModuleShell,{admin},content))));
    }
    const addadhaLoading=loading({path:'/admin/games/addadha/content',admin:true,content:React.createElement(Admin)});
    assert.ok(addadhaLoading.includes(sharedLogo),'Addadha content loading must inherit the site loading logo');
    for(const [path,admin] of [['/admin/games/al-taghia/content',true],['/play/addadha',false]]){
      assert.ok(!loading({path,admin,content:React.createElement(LoadingState)}).includes(sharedLogo));
    }
  }finally{await server.close();}
});
