import assert from 'node:assert/strict';
import * as N from '../vendor/nexusengine.mjs';
import {createLongHaulProductKits} from '../src/game/product-kits.mjs';
import {createPlayableRoadV3Course} from '../src/game/road-v3-playable-course.mjs';
import {attachFreightTerminalStart} from '../src/game/freight-terminal-start.mjs';
import {terrainHeight} from '../src/game/world-base.mjs';

const api=N.createEngine({kits:[N.createCoreWorldDomain({childDomains:true}),
  ...createLongHaulProductKits(N).kits]}).n.longHaulWorldFeatures;
const road=createPlayableRoadV3Course('haul-procedural-safe-1-3b5b5',{progress:1700});
const depot=attachFreightTerminalStart(createPlayableRoadV3Course('haul-terminal-cohesive-0'));
const start=depot.edges.find(e=>e.id==='terminal:start-ramp').samples[0];
const points=[start,{x:145,z:-620},...[-160,0,1024].flatMap(edge=>
  [-.01,.01].map(offset=>({x:edge+offset,z:-edge+offset})))];
for(const course of [road,depot,road]){
  api.loadCourse(course);
  assert.equal(api.getState().compiledCellIds.length,0);
  for(const order of [points,[...points].reverse()]){
    for(const {x,z} of order){
      const actual=api.sampleElevationAt({x,z});
      assert.ok(Math.abs(actual-terrainHeight(course,x,z))<1e-6,JSON.stringify({x,z,actual}));
    }
    for(const id of api.getState().compiledCellIds)api.releaseCell(id);
    assert.deepEqual(api.getState().compiledCellIds,[]);
  }
}
console.log('48 terrain comparisons across load orders, releases and course changes passed');

// Vary visual detail without changing the physical grid or coordinates.
for(const course of [depot,road]){
  api.loadCourse(course);
  for(const {x,z} of [start,{x:145,z:-620},{x:-.01,z:1024}]){
    const i=Math.floor(x/160),j=Math.floor(z/160);
    const id='long-haul-course:uniform-grid:0:'+i+':'+j;
    for(const lod of [0,1,2,0]){
      const cell={id,worldId:'long-haul-course',partitionId:'uniform-grid',
        coordinates:[i,j],level:0,lod,priority:0,
        bounds:{minX:i*160,minZ:j*160,maxX:(i+1)*160,maxZ:(j+1)*160}};
      const height=api.sampleElevation(cell,{x,z});
      assert.ok(Math.abs(height-terrainHeight(course,x,z))<1e-6);
      api.releaseCell(id);
    }
  }
}
console.log('24 isolated Foundation LOD comparisons passed');
