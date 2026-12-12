import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import * as THREE from '../vendor/three.module.js';
import {createEndlessHighway} from '../src/game/endless-highway.mjs';
import {parseSettlementGlb,createSettlementGeometry} from '../src/game/settlement-glb.mjs';
const course=createEndlessHighway('haul-winding-test',{progress:2800});
const parcel=course.towns[0].parcels[0],position={x:parcel.x,y:parcel.y,z:parcel.z};
let active='driving',frameCalls=0;
const hostUrl=new URL('../src/app/connected-town-host.js',import.meta.url);
const ctx={THREE,worldRoot:new THREE.Group(),document:{currentScript:{src:hostUrl.href}},
  URL,console,parseSettlementGlb,createSettlementGeometry,course,
  currentScene:()=>active,readTruck:()=>({position}),
  terrainHeight:()=>0,obstacleCandidates:()=>[],
  arcadeVisualFrame:()=>{frameCalls++;},window:{},
  fetch:async target=>{
    const path=fileURLToPath(String(target));const bytes=readFileSync(path);
    return {ok:true,status:200,json:async()=>JSON.parse(bytes.toString('utf8')),
      arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
  }
};
vm.runInNewContext(readFileSync(hostUrl,'utf8'),ctx,{timeout:2000});
assert.equal(await ctx.window.LongHaulTowns.readyPromise,true,'actual 17 bundled GLBs load');
ctx.arcadeVisualFrame(1000);
const live=ctx.window.LongHaulTowns.getState();
assert.equal(live.loaded,17);assert.ok(live.visible>0&&live.visible<=17);
assert.equal(live.errors.length,0);assert.equal(frameCalls,1);
assert.equal(ctx.obstacleCandidates(position,30).filter(x=>x.kind==='town-building').length>0,true,'town solid candidates included');
// Unified menu/game rendering retains the world behind overlay screens.
for(const scene of ['paused','settings','credits']){
  active=scene;ctx.arcadeVisualFrame(2000);assert.equal(ctx.window.LongHaulTowns.getState().visible,live.visible,`${scene} retains town models`);
}
active='results';ctx.arcadeVisualFrame(3000);assert.equal(ctx.window.LongHaulTowns.getState().visible,0,'non-world scenes retire town models');
console.log(JSON.stringify({status:'PASS',models:live.loaded,instances:live.visible,loadedTriangles:live.triangles,interactions:'collision candidates and lifecycle',gpuVerified:false}));

// Exercise rotated footprints on a plane with all real model bounds.
active='driving';
let calls=0;
const plane=(x,z)=>.13*x-.08*z;
ctx.terrainHeight=(c,x,z)=>{calls++;return plane(x,z);};
course.endless.revision++;
ctx.arcadeVisualFrame(4100);
const pads=ctx.worldRoot.getObjectByName('LH_TOWN_FOOTINGS');
assert.equal(pads.count,live.visible);
const matrix=new THREE.Matrix4();
for(let i=0;i<pads.count;i++){
  pads.getMatrixAt(i,matrix);
  for(const x of [-.5,.5])for(const z of [-.5,.5]){
    const top=new THREE.Vector3(x,.5,z).applyMatrix4(matrix);
    const bottom=new THREE.Vector3(x,-.5,z).applyMatrix4(matrix);
    assert.ok(top.y>plane(top.x,top.z)&&bottom.y<plane(bottom.x,bottom.z));
  }
}
const first=calls;
ctx.arcadeVisualFrame(4700);
assert.equal(calls-first,ctx.window.LongHaulTowns.getState().roadsideTrees);
course.endless.revision++;
ctx.arcadeVisualFrame(5100);
assert.ok(calls-first>=9*pads.count);
active='results';
ctx.arcadeVisualFrame(5800);
assert.equal(pads.count,0);
