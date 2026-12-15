import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../vendor/nexusengine.mjs';
import * as THREE from '../vendor/three.module.js';
import {roadKit} from '../src/game/road-kit.mjs';
import {createLongHaulProductKits} from '../src/game/product-kits.mjs';
import {resolveWorldContact} from '../src/game/world-contact.mjs';
import {createFreightJourney,freightRider,prepareFreightSave,haulRating} from '../src/game/freight-journey.mjs';
import {createPlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
import {ROAD_V3_VERSION,roadV3TerrainHeight} from '../src/game/road-v3-geometry.mjs';
import {routeAt,resolve} from '../src/game/environment-profiles.mjs';

const seed='haul-procedural-safe-w1-geo2-46';
test('assembled Blender objects reuse material batches, clear the rear sleeper and fit the gate',()=>{
  for(const id of ['falcon','beacon']){
    const a=roadKit(THREE,id),b=roadKit(THREE,id);
    const box=new THREE.Box3().setFromObject(a);
    assert.ok(a.children.every((m,i)=>m.material.isMeshStandardMaterial&&m.geometry===b.children[i].geometry));
    if(id==='falcon'){
      const crest=a.children.find(m=>m.material.color.getHex()===0xd43125);
      assert.ok(new THREE.Box3().setFromObject(crest).max.z<-.27);
    }else assert.ok(box.max.y<6.6&&box.max.x<=.5&&box.min.x>=-.5);
  }
});
test('installed V2 drops onto the road once without vertical rebound at 30, 60 and 120 Hz',()=>{
 for(const hz of [30,60,120]){
  const product=createLongHaulProductKits(N);
  const e=N.createEngine({kits:product.kits,tick:{maxDelta:1/15}});
  e.world.__longHaulScene='driving';
  const truck=e.n.longHaulTruck;
  const ground={groundHeight:0,groundNormal:{x:0,y:1,z:0},surface:'road',surfaceGrip:1,roadMaterial:'paved'};
  truck.teleport({x:0,y:6,z:0,heading:0,speed:14,grounded:false,...ground});e.tick(0);
  let landed=false;
  for(let i=0;i<hz*3;i++){
   truck.input(ground);e.tick(1/hz);
   const s=truck.getState();
   if(s.landingSequence)landed=true;
   if(landed){assert.equal(s.landingSequence,1);assert.equal(s.grounded,true);assert.equal(s.velocity.y,0)}
  }
  assert.ok(landed);
 }
});
test('planar wheel grade cancels, foreign supports ignored, pavement footprint owns fill',()=>{
 const point={x:0,y:.92,z:0};
 const truck={position:point,velocity:{x:0,y:0,z:0},heading:0};
 for(const foreign of [false,true]){
  const floor=p=>({height:foreign&&p.x>0?9:p.z*.11,normal:{x:0,y:1,z:-.11},deck:foreign&&p.x>0?'over':'main'});
  assert.equal(resolveWorldContact(truck,point,floor),null);
 }
 const edge=(id,x,width,y)=>({id,width,samples:[-25,25].map(z=>({x,z,width,y,bank:0,nx:1,nz:0}))});
 const edges=[edge('highway',0,28,4),edge('bypass',24,6,1)];
 for(const sorted of [edges,[...edges].reverse()]){
   const value=roadV3TerrainHeight(8,{edges:sorted,maxRoadWidth:28},{x:13,z:0});
   assert.equal(value,3.45);
 }
});
test('region blends remain continuous and reversible for all 100 crossings',()=>{
 let s=0;
 for(let i=0;i<100;i++){
   s=routeAt(seed,s).end;
   const left=resolve(seed,0,-s+.01),right=resolve(seed,0,-s-.01);
   assert.notEqual(left.current.name,right.current.name);
   assert.deepEqual(resolve(seed,0,-s+.01),left);
   for(const key of Object.keys(left.settings))assert.ok(Math.abs(left.settings[key]-right.settings[key])<.0001);
 }
});
test('five cargo profiles, safe and express rider economics and repeat-proof payouts',()=>{
 const graph=createPlayableRoadV3Course(seed);
 for(const initialType of ['standard','heavy','fragile','unstable','hazardous']){
   const sessionId='rider-'+initialType;
   const service=createFreightJourney({sessionId,seed,initialType,generatorVersion:ROAD_V3_VERSION,roadGraph:()=>graph});
   let point,outcome;
   for(let s=0;s<1100&&!outcome;s++){
    point=playableRoadV3Point(graph,s);
    outcome=service.tick({position:point,speed:20,heading:point.heading,dt:.05,grounded:true,cargoCondition:100,truckCondition:100,collisionCount:0}).find(e=>e.type==='cargo-delivered');
   }
   assert.equal(outcome.profileId,initialType);
   const journey=service.snapshot(),c=journey.contract;
   assert.ok(outcome.servicePay>0);
   const express={...c,pickedRoute:'risky',routeRewarded:true};
   assert.equal(freightRider(express).bonus,outcome.servicePay+65);
   assert.equal(freightRider({...express,condition:40}).bonus,0);
   assert.equal(freightRider({...express,routeRewarded:false}).bonus,0);
   const checkpoint={schema:'long-haul.freight-checkpoint/1',journey,
    truck:{position:point,velocity:{x:0,y:0,z:-20},heading:point.heading},
    run:{status:'running',rawTime:journey.elapsed,distance:journey.highWaterProgress},
    meters:{fuel:80,truck:100,cargo:100},bankedPoints:0,bestMultiplier:1,initialType,terminal:false};
   const paid=prepareFreightSave({cash:10},checkpoint);
   assert.equal(paid.ok,true,paid.reason);
   assert.equal(paid.cash,outcome.cash);
   assert.equal(prepareFreightSave(paid.save,checkpoint).cash,0);
   journey.lastOutcome.servicePay++;
   assert.equal(prepareFreightSave({cash:10},checkpoint).ok,false);
 }
 assert.deepEqual([0,1,3,6,10,500].map(n=>haulRating(n).rank),[0,1,2,3,4,4]);
 assert.ok(haulRating(3).torque>1&&haulRating(1).braking>1);
});

import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('a missing frontier cell cannot expose the horizon across the launch corner',()=>{
 const source=readFileSync(new URL('../src/app/app-chunk-16.js',import.meta.url),'utf8');
 const script=source.slice(source.indexOf('function updateNearTerrainBounds()'),source.indexOf('buildHorizonPatch='));
 const cellHosts=new Map(),value=new THREE.Vector4();
 const context={CELL_SIZE:160,settings:{quality:true},worldObserver:()=>({position:{x:-.65,z:-10}}),
   cellFromCoordinates:(x,z)=>({id:[x,z].join(':')}),cellHosts,nearTerrainBounds:{value}};
 vm.runInNewContext(script,context);
 for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)cellHosts.set(x+':'+z,true);
 context.updateNearTerrainBounds();
 assert.deepEqual(value.toArray(),[-160,-160,320,320]);
 cellHosts.delete('1:-1');context.updateNearTerrainBounds();
 assert.deepEqual(value.toArray(),[-160,-160,160,320]);
 cellHosts.delete('-1:-1');context.updateNearTerrainBounds();
 assert.deepEqual(value.toArray(),[0,0,0,0]);
});
