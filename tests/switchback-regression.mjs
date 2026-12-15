import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {buildGrove} from '../src/game/pass-groves.mjs';
import {roadKit} from '../src/game/road-kit.mjs';
import {createPlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
import {roadSceneryPositionAllowed} from '../src/game/road-junction-clearance.mjs';

test('Switchback hardware stays above deck and shares immutable paint batches',()=>{
 const rig=roadKit(THREE,'falcon'),clone=roadKit(THREE,'falcon');
 assert.ok(rig.children.length<=7);
 assert.ok(rig.children.some(m=>m.material.emissiveIntensity>1));
 const b=new THREE.Box3().setFromObject(rig);
 assert.ok(b.min.y>.1&&b.max.y<5.9&&b.max.x<2.2&&b.min.z>-4.8);
 rig.children.forEach((mesh,i)=>assert.equal(mesh.geometry,clone.children[i].geometry));
});
test('Repeatable roadside geometry respects freight forks, bridge and tunnel edges',()=>{
 const course=createPlayableRoadV3Course('haul-procedural-safe-pass1-freight-geo2-46');
 const at=s=>playableRoadV3Point(course,s),clear=(x,z,m)=>roadSceneryPositionAllowed(course,x,z,m);
 for(const lot of [0,4,11,17]){
   const build=()=>buildGrove(THREE,lot,lot+991,'east',at,()=>0,clear);
   const a=build(),b=build(),p=a.attributes.position;
   assert.deepEqual(p.array,b.attributes.position.array);
   assert.ok(p.count>0&&a.index.count<45000);
   assert.equal(p.count,a.attributes.color.count);
   assert.ok(a.userData.distantCount>0&&a.userData.distantCount<a.index.count);
   assert.equal(a.userData.distantCount%3,0);
   for(let i=0;i<p.count;i++){
     assert.ok(Number.isFinite(p.getY(i)));
     assert.ok(clear(p.getX(i),p.getZ(i),5));
   }
 }
});

import {createHeroTruckMesh} from '../src/game/hero-truck-authoring.mjs';
test('Each spinning tire retains all 40 lugs within a 900 triangle tread budget',()=>{
 const paint=new THREE.MeshToonMaterial();
 const rig=createHeroTruckMesh({THREE,materials:new Proxy({},{get:()=>paint}),createTruckGrounding:()=>({})});
 for(const wheel of rig.wheels){
   const tread=wheel.children.find(node=>node.name.endsWith('_tread_lugs'));
   assert.equal(tread.count,40);
   assert.ok(tread.geometry.index.count/3*tread.count<=900);
   const b=new THREE.Box3().setFromBufferAttribute(tread.geometry.attributes.position);
   assert.ok(b.min.z<-.03&&b.max.z>.03);
 }
 rig.heroRelease();paint.dispose();
});
