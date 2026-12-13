import test from 'node:test';import assert from 'node:assert/strict';
import {selectRoadDeckContact,boundedWheelSupport} from '../src/game/road-deck-contact.mjs';
const a=(y,structure='bridge')=>({x:-20,y,z:0,width:14,nx:0,nz:-1,grade:0,bank:0,structure});
const b=(y,structure='bridge')=>({x:20,y,z:0,width:14,nx:0,nz:-1,grade:0,bank:0,structure});
const segment=(y,id,structure)=>({a:a(y,structure),b:b(y,structure),edge:{id,width:14},segmentIndex:0});
const both=[segment(0,'under','road'),segment(10,'over','bridge')];
test('underpass contact selects road below',()=>assert.equal(selectRoadDeckContact({x:0,z:0,y:.92},both)?.road.edge.id,'under'));
test('overpass contact selects top deck',()=>assert.equal(selectRoadDeckContact({x:0,z:0,y:10.92},both)?.road.edge.id,'over'));
test('traveling below an overpass never snaps onto it',()=>assert.equal(selectRoadDeckContact({x:0,z:0,y:4},[both[1]]),null));
test('road merging from side admits real support within width',()=>assert.ok(selectRoadDeckContact({x:0,z:6.5,y:.92},both)));
test('nonadjacent road is not support',()=>assert.equal(selectRoadDeckContact({x:0,z:9,y:.92},both),null));
test('steep nearby wheel sample cannot promote distant upper deck',()=>assert.equal(boundedWheelSupport(0,[0,0,10,10]),.45));
test('legitimate wheel rise remains supported',()=>assert.equal(boundedWheelSupport(2,[2.2,2.1,1.9]),2.2));
test('never invents a surface without samples',()=>assert.equal(selectRoadDeckContact({x:0,z:0,y:.92},[]),null));

test('a descending highway does not extend a higher endpoint over the next span',()=>{
  const edge={id:'slope',type:'endless-highway',modular:true,width:28};
  const samples=[0,5,10,15].map(x=>({x,y:10-x*.09,z:0,nx:0,nz:-1,bank:0}));
  const spans=samples.slice(1).map((b,i)=>({a:samples[i],b,edge,segmentIndex:i}));
  for(const z of [-9,0,9])for(let i=0;i<=100;i++){
    const x=5+i/20;
    const hit=selectRoadDeckContact({x,z,y:10.47},spans);
    assert.ok(Math.abs(hit.height-(10-x*.09))<1e-8);
  }
});

import {createPlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
import {roadV3GroundContact} from '../src/game/world-base.mjs';
test('F02 support follows actual descent through the chunk seam',()=>{
  const course=createPlayableRoadV3Course('haul-procedural-safe-1-3b5b5');
  for(let i=0;i<=100;i++){
    const sample=playableRoadV3Point(course,305+i*.15);
    // Keep the chassis above the incline. An older higher endpoint is
    // reachable, but is behind the truck and must never supply its height.
    const contact=roadV3GroundContact(course,{x:sample.x,z:sample.z,y:sample.y+1.4});
    assert.ok(contact && Math.abs(contact.height-sample.y)<.001);
  }
});

import * as THREE from '../vendor/three.module.js';
import {createHeroTruckMesh} from '../src/game/hero-truck-authoring.mjs';
import {createTruckGrounding} from '../src/game/truck-presentation.mjs';
test('six visible tires follow a pitched deck without moving airborne or tipped rigs',()=>{
  const materials=Object.fromEntries(['truckRed','truckCream','truckDark','wood','crate','crateDark']
    .map(key=>[key,new THREE.MeshToonMaterial()]));
  const rig=createHeroTruckMesh({THREE,materials,createTruckGrounding});
  const vertex=new THREE.Vector3();
  for(const pitch of [-.12,0,.09]){
    const state={position:{x:0,z:0},groundHeight:10,grounded:true,
      groundNormal:new THREE.Vector3(0,Math.cos(pitch),Math.sin(pitch))};
    rig.leanPivot.rotation.x=pitch;
    rig.root.position.y=10.28;
    rig.settleOnDeck({...state,grounded:false});
    rig.settleOnDeck({...state,tipped:true});
    assert.equal(rig.root.position.y,10.28);
    rig.settleOnDeck(Object.freeze(state));
    rig.root.updateMatrixWorld(true);
    assert.equal(rig.wheels.length,6);
    for(const wheel of rig.wheels){
      const tire=wheel.children.find(n=>n.name.endsWith('_tire'));
      const attribute=tire.geometry.attributes.position;
      let gap=Infinity;
      for(let i=0;i<attribute.count;i++){
        vertex.fromBufferAttribute(attribute,i).applyMatrix4(tire.matrixWorld);
        gap=Math.min(gap,vertex.y-10+vertex.z*Math.tan(pitch));
      }
      assert.ok(gap>=0 && gap<.016,String(gap));
    }
  }
  rig.heroRelease();
});

import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('grounded shoulder and road share tire support even if the terrain bed oscillates',()=>{
  const source=readFileSync(new URL('../src/app/app-chunk-9.js',import.meta.url),'utf8');
  const rig=createHeroTruckMesh({THREE,materials:Object.fromEntries(
    ['truckRed','truckCream','truckDark','wood','crate','crateDark'].map(k=>[k,new THREE.MeshToonMaterial()])),createTruckGrounding});
  const state={position:{x:0,y:10.92,z:0},heading:0,groundHeight:10,grounded:true,
    movementVersion:'v2',groundNormal:{x:0,y:1,z:0},wheelTravel:0,steeringAngle:0,
    reactiveBody:{quaternion:{x:0,y:0,z:0,w:1},centerY:1.35}};
  const ctx={THREE,truckRig:rig,readTruck:()=>state,readDynamics:()=>({}),course:{generatorVersion:'v3'},
    ROAD_V3_VERSION:'v3',terrainHeight:()=>assert.fail('second height query'),meters:new Map(),skillVisualTime:0,
    updateScrapeSparks(){},sky:new THREE.Group(),cloudRoot:new THREE.Group(),sun:new THREE.DirectionalLight()};
  runInNewContext(source.slice(source.indexOf('function updateTruckVisual('),source.indexOf('const wildlifeHazardsById')),ctx);
  const heights=['road','shoulder','road'].map(surface=>{
    state.surface=surface;
    ctx.updateTruckVisual(1/60);
    return rig.root.position.y;
  });
  assert.ok(Math.max(...heights)-Math.min(...heights)<1e-6);
  rig.heroRelease();
});
