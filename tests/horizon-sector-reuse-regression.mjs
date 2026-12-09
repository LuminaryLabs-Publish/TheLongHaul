import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const line=p=>readFileSync(p,'utf8').split('\n').find(l=>l.includes('buildHorizonPatch=function'));
let calls=0;
function run(source) {
  const context={buildHorizonPatch:null,course:{seed:'replay'},engine:{n:{
    longHaulWorldProfile:{getState:()=>({macroSectorSize:512,worldSeed:'fallback'})},
    longHaulHorizonLodPolicy:{describeLevel:()=>({terrainResolution:8,settlementMode:'blocks',forestMode:'canopy-clumps'})}
  }},terrainHeight:(c,x,z)=>x/1000+z/2000,horizonDrop:d=>d/100,
    generateMacroSector:(profile,x,z,seed)=>{calls++;return{id:seed+x+':'+z,forestDensity:.5,bounds:{minX:x*512,minZ:z*512},settlements:[{x,z}]};},
    _lhColorAt:(x,z,h,s,d)=>[h,d,h],hashText:s=>s.length,clone:v=>v};
  vm.runInNewContext(source,context);
  return JSON.stringify(context.buildHorizonPatch({id:'patch',level:2,lod:2,bounds:{minX:-256,minZ:-256,maxX:768,maxZ:768}},{x:200,z:400}));
}
const current=line('src/app/app-chunk-16.js');
const baseline=current.replace(/,sectors=new Map\(\);const sectorAt=.*?;for\(let iz=/,';for(let iz=')
  .replaceAll('sectorAt(Math.floor(x/profile.macroSectorSize),Math.floor(z/profile.macroSectorSize))','generateMacroSector(profile,Math.floor(x/profile.macroSectorSize),Math.floor(z/profile.macroSectorSize),seed)')
  .replaceAll('sectorAt(sx,sz)','generateMacroSector(profile,sx,sz,seed)');
assert.notEqual(current, baseline);
const expected=run(baseline),before=calls;calls=0;
assert.equal(run(current),expected,'sector reuse must not change generated horizon geometry or placements');
assert.ok(calls<=9&&before>calls*5);
console.log(`PASS identical horizon descriptor: ${before} sector builds → ${calls}`);
