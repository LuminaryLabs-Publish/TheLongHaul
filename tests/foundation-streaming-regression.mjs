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
