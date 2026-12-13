import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

test('final results reveal all portraits without laws, elections, powers or vote details in both modes',async()=>{
 const server=await createServer({root:new URL('../packages/games/al-taghia',import.meta.url).pathname.replace(/^\/(\w:)/,'$1'),configLoader:'native',mode:'emulator',server:{middlewareMode:true},appType:'custom'});
 try{
  const {Summary,Table,Rules}=await server.ssrLoadModule('/src/ui.tsx');
  const {SharedDisplay}=await server.ssrLoadModule('/src/shared.tsx');
  const {newGame,addSeat}=await server.ssrLoadModule('/functions/src/engine.ts');
  const game=newGame('ABCDEF','مضيف',null,[],Date.now()+3600000);
  const roles=['liberal','fascist','hitler','liberal','liberal'];
  roles.forEach((role,i)=>{addSeat(game,'p'+i,'لاعب '+i);game.roles['p'+i]=role;});
  const board=game.board;Object.assign(board,{phase:'finished',winner:'liberalPolicies',president:'p0',chancellor:'p1',revealed:roles.map((role,i)=>({id:'p'+i,role})),ballots:[{id:'p0',yes:true}],approved:true,laws:[{round:1,policy:'liberal',government:{president:'p0',chancellor:'p1'}}],elections:[{round:1,government:{president:'p0',chancellor:'p1'},yes:4,no:1}],executives:[{round:1,power:'execute',president:'p0',target:'p1'}]});
  for(const mode of ['shared','phones']){
   board.mode=mode;const html=renderToStaticMarkup(React.createElement(Summary,{board}));
   assert.match(html,/فاز الجمهوريون/);for(const label of ['الجمهوري','الانقلابي','الطاغية',...roles.map((_,i)=>'لاعب '+i)])assert.ok(html.includes(label),label);
   assert.equal((html.match(/class="portrait /g)||[]).length,5);
   assert.doesNotMatch(html,/ملخص المباراة|القوانين المعتمدة|الصلاحيات الرئاسية|النتائج الإجمالية|موافق|رافض|history|tally/);
  }
  const shared=renderToStaticMarkup(React.createElement(SharedDisplay,{board,online:new Set()}));
  assert.match(shared,/فاز الجمهوريون/);assert.match(shared,/الطاغية/);
  assert.doesNotMatch(shared,/القوانين الجمهورية|القوانين الانقلابية|موافق|رافض|المستشار|الرئيس|\/ 10/);
  board.phase='discussion';const playing=renderToStaticMarkup(React.createElement(Table,{board}));
  assert.match(playing,/القوانين الجمهورية/);assert.match(playing,/القوانين الانقلابية/);assert.match(playing,/موافق/);
  const rules=renderToStaticMarkup(React.createElement(Rules));assert.doesNotMatch(rules,/هتلر|فاشي|ليبرالي/);
  assert.equal(board.laws.length,1);assert.equal(board.elections.length,1);assert.equal(board.executives.length,1);
 }finally{await server.close();}
});
