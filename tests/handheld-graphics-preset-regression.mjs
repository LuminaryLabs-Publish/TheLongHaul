import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/app/app-chunk-1.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('const handheldGraphics'),source.indexOf('const scenes='));
function settings(coarse,saved) {
 const c={window:{matchMedia:q=>({matches:q.includes('any-pointer: coarse')&&coarse})},localStorage:{getItem:()=>saved==null?null:JSON.stringify(saved)},finite:(v,f)=>Number.isFinite(Number(v))?Number(v):f,clamp:(v,a,b)=>Math.max(a,Math.min(b,v))};
 return JSON.parse(vm.runInNewContext(code+';JSON.stringify(settings)',c));
}
const caps=s=>[s.graphicsQuality,s.renderResolution,s.reducedEffects,s.quality];
assert.deepEqual(caps(settings(true)),['Low','Performance',true,false]);
assert.deepEqual(caps(settings(false)),['High','Balanced',false,true]);
assert.deepEqual(caps(settings(true,{graphicsQuality:'High',renderResolution:'Sharp',reducedEffects:false})),['High','Sharp',false,true]);
assert.deepEqual(caps(settings(true,{quality:false})),['Low','Balanced',false,false]);
assert.deepEqual(caps(settings(true,{sound:false})),['High','Balanced',false,true]);
console.log('PASS fresh mobile/desktop defaults and retained modern and legacy preferences');
