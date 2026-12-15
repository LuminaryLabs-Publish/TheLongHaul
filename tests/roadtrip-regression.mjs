import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../vendor/nexusengine.mjs';
import * as THREE from '../vendor/three.module.js';
import {roadKit} from '../src/game/road-kit.mjs';
import {getCargoProfile} from '../src/game/cargo-profiles.mjs';
import {createLongHaulProductKits} from '../src/game/product-kits.mjs';
import {createFreightJourney,prepareFreightSave} from '../src/game/freight-journey.mjs';
import {createPlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
const profiles=['standard','heavy','unstable','fragile','hazardous'];
test('five authored cargo silhouettes fit one pallet and share immutable batch geometry',()=>{
 const silhouettes=new Set();
 for(const kind of profiles){
   const a=roadKit(THREE,kind),b=roadKit(THREE,kind);
   assert.ok(a.children.every((mesh,i)=>mesh.geometry===b.children[i].geometry));
   const box=new THREE.Box3().setFromObject(a);
   assert.ok(box.min.y>-.01&&box.max.y<3.1&&box.min.x>=-1.61&&box.max.x<=1.61&&box.min.z>=-1.7&&box.max.z<=1.7,kind);
   silhouettes.add(a.children.map(m=>m.material.color.getHex()).join('-'));
 }
 assert.equal(silhouettes.size,5);
 for(const kind of ['mesa','silo','mill']){
   const group=roadKit(THREE,kind),b=new THREE.Box3().setFromObject(group);
   assert.ok(b.min.y<0&&b.max.y>20);
 }
});
test('same braking mark, steering release and shoulder-free slalom, 15/30/60/120 Hz',()=>{
 const ground={groundHeight:0,groundNormal:{x:0,y:1,z:0},surface:'road',surfaceGrip:1,roadMaterial:'paved'};
 for(const profileId of [null,...profiles]){
   const distances=[];
   for(const hz of [15,30,60,120]){
     const e=N.createEngine({kits:createLongHaulProductKits(N).kits,tick:{maxDelta:1/15}});
     e.world.__longHaulScene='driving';
     const truck=e.n.longHaulTruck;
     truck.teleport({x:0,y:.92,z:0,heading:0,speed:24,...ground});e.tick(0);
     if(profileId)truck.setCargo({profileId,massKg:getCargoProfile(profileId).massKg});
     let n=0;
     while(n<hz*10&&truck.getState().speed>.2){
       truck.input({...ground,brake:1});e.tick(1/hz);n++;
       assert.equal(truck.getState().grounded,true);
     }
     assert.ok(n<hz*10);
     distances.push(truck.getState().position.z);
     for(let i=0;i<hz*4;i++){
       truck.input({...ground,throttle:.7,steer:i<3*hz?.35*Math.sin(2*Math.PI*i/hz):0});
       e.tick(1/hz);
       assert.ok(truck.getState().grounded);
     }
     assert.equal(truck.getState().input.steer,0);
   }
   const d=distances.slice(1);
   console.log('stopping metres',profileId,distances.map(x=>x.toFixed(3)));
   assert.ok(Math.max(...d)/Math.min(...d)<1.05);
 }
});
test('96 percent condition reconciles both historical receipts and a dirty exit',()=>{
 const seed='haul-procedural-safe-tjs84z-xmxu0w-geo2-12';
 const graph=createPlayableRoadV3Course(seed);
 const station=graph.loadingStations[0],edge=graph.edges.find(e=>station.risky.edgeIds.includes(e.id));
 const pointAt=s=>{
   const pts=edge.samples;
   let i=1;while(i<pts.length-1&&pts[i].progress<s)i++;
   const a=pts[i-1],b=pts[i],q=Math.max(0,Math.min(1,(s-a.progress)/(b.progress-a.progress||1)));
   return{x:a.x+q*(b.x-a.x),y:a.y+q*(b.y-a.y),z:a.z+q*(b.z-a.z),heading:Math.atan2(b.x-a.x,b.z-a.z)};
 };
 for(const [route,v,dirty,servicePay,cash] of [['safe',32,false,35,545],['risky',25.6,false,100,605],['risky',25.6,true,0,505]]){
   const sim=createFreightJourney({sessionId:'roadtrip-'+route+dirty,seed,initialType:'standard',generatorVersion:graph.generatorVersion,roadGraph:()=>graph});
   let p,receipt;
   for(let s=0;s<=1100&&!receipt;s++){
     p=route==='risky'&&s>=edge.startProgress&&s<=edge.endProgress?pointAt(s):playableRoadV3Point(graph,s);
     receipt=sim.tick({position:p,speed:v,heading:p.heading,dt:1/v,grounded:true,cargoCondition:s>880?96:100,truckCondition:92,collisionCount:dirty&&s>=510?1:0}).find(e=>e.type==='cargo-delivered');
   }
   assert.equal(receipt?.servicePay,servicePay);
   assert.equal(receipt.cash,cash);
   assert.equal(receipt.condition,96);
   const journey=sim.snapshot(),checkpoint={schema:'long-haul.freight-checkpoint/1',journey,truck:{position:p,velocity:{x:0,y:0,z:-v},heading:p.heading},run:{status:'running',rawTime:journey.elapsed,distance:journey.highWaterProgress},meters:{fuel:80,truck:92,cargo:96},bankedPoints:0,bestMultiplier:1,initialType:'standard',terminal:false};
   const credit=prepareFreightSave({cash:1800},checkpoint);
   assert.equal(credit.ok,true,credit.reason);
   assert.equal(credit.cash,cash);
   assert.equal(prepareFreightSave(credit.save,checkpoint).cash,0);
   assert.equal(prepareFreightSave(credit.save,checkpoint,{expectedRevision:0}).ok,false);
 }
});
