import {catalog,keys,endlessSeed,resolve,layers} from '../src/game/environment-profiles.mjs';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
let cases=0,filteredSnow=0,filteredDust=0;
const start=performance.now();
const original='haul-procedural-safe-1pj7o64-1dsdjm6';
for(const p of catalog){
 const seed=endlessSeed(original,p.id);
 for(const season of layers.season)for(const time of layers.time)for(const weather of layers.weather)
 for(const road of layers.road)for(const development of layers.development){
  const r=resolve(seed,0,0,{season,time,weather,road,development});
  assert.equal(r.a.id,p.id);
  assert.equal(r.settings,p.settings);
  for(const v of [r.daylight,r.snow,r.dust,r.precip,r.dev,r.wear,r.wet,r.fog,r.cloud,r.fall]){
   if(!(v>=0&&v<=1))throw Error('Invalid control '+p.id);
  }
  if(['snow','sleet','blizzard'].includes(weather)&&r.snow===0)filteredSnow++;
  if(weather==='dust'&&r.dust===0)filteredDust++;
  cases++;
 }
}
assert.equal(cases,1152000);
const matrixMs=performance.now()-start;
const t=performance.now();
let checksum=0;
for(let i=0;i<20000;i++){
 const r=resolve(original,10,-i*10);
 checksum+=r.settings[keys[i%keys.length]];
}
console.log(JSON.stringify({cases,filteredSnow,filteredDust,matrixMs,meanMicrosecondsPerResolverCall:(performance.now()-t)*1000/20000,checksum,scope:'Effective parameter combinations and CPU resolver only. No graphics, map or physics claims.'},null,2));
