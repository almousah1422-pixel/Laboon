import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css=readFileSync('packages/design-system/tokens.css','utf8');
const token=name=>{ const value=css.match(new RegExp(`--${name}:\\s*(#[a-fA-F0-9]{6})`))?.[1]; assert.ok(value, `Missing ${name}`); return value; };
function luminance(hex) {
  const channels=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
}
function contrast(a,b) {const values=[luminance(a),luminance(b)].sort((x,y)=>y-x);return(values[0]+.05)/(values[1]+.05);}
for (const [foreground,background] of [['petrol','ivory'],['petrol','coral'],['petrol','lime'],['ink-muted','ivory'],['danger','danger-surface'],['success','success-surface']]) {
  test(`Readable text: ${foreground} on ${background}`,()=>assert.ok(contrast(token(foreground),token(background))>=4.5,`${contrast(token(foreground),token(background)).toFixed(2)}:1 below AA normal text`));
}
