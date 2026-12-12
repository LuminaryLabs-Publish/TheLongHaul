import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as THREE from '../vendor/three.module.js';
let updates=0;
class Counter extends THREE.Object3D {
  updateMatrix(){updates++;super.updateMatrix();}
}
const tree={id:'A',x:5,y:1,z:-10,height:10,width:.7,rotation:.1,species:'test'};
const ctx={THREE:{...THREE,Object3D:Counter},URL,document:{currentScript:{src:'https://example.invalid/host.js'}},
  window:{},FOREST_SPECIES:[{id:'test',height:8}],FOREST_POLICY:{maxPopulation:12,distances:[10,20,30,40,200]},
  cellRoot:new THREE.Group(),cellHosts:new Map([['cell',{patch:{forestTrees:[tree,tree]}}]]),
  course:{seed:'haul-procedural-safe-test'},settings:{quality:true},camera:new THREE.PerspectiveCamera(),
  patchClient:null,forestLod:()=>0,currentScene:()=>'driving',readTruck:()=>({position:{x:0,z:0}}),
  fetch:async url=>({ok:true,arrayBuffer:async()=>Number(url.pathname.match(/LOD(\d)/)[1])}),
  parsePrebuiltTreeGlb:n=>n,createPrebuiltTreeMeshes:async(_,n)=>({triangles:10-n,
    parts:['bark','leaves','branch'].map(role=>({role,geometry:new THREE.BoxGeometry(),material:new THREE.MeshStandardMaterial()}))}),
  updateCloudLayers(){},clearWorld(){}};
vm.runInNewContext(readFileSync('src/app/forest-population-host.js','utf8'),ctx);
assert.equal(await ctx.window.LongHaulForest.readyPromise,true);
ctx.updateCloudLayers({},0);
assert.equal(updates,1);
const parts=ctx.cellRoot.children[0].children.filter(m=>m.count);
assert.equal(parts.length,3);
for(const part of parts){
  assert.equal(part.count,1);
  assert.deepEqual(part.instanceMatrix.array,parts[0].instanceMatrix.array);
}
ctx.updateCloudLayers({},500);
assert.equal(updates,1);
ctx.clearWorld();
ctx.updateCloudLayers({},501);
assert.equal(updates,2);
assert.equal(ctx.window.LongHaulForest.getState().visible,1);
