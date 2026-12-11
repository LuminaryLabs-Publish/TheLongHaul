import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleTerrainTriangle,authoredPropCollider,resolveSolidObstacle,resolveWorldContact} from '../src/game/world-contact.mjs';
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<=e,`${a} vs ${b}`);
const patch={bounds:{minX:0,maxX:10,minZ:0,maxZ:10},terrain:{segments:1,heights:[0,10,0,10]}};
test('exact two-triangle mesh surface',()=>{for(const [x,z] of [[1,1],[4,8],[9,9],[2,7],[9.99,.5]]){const p=sampleTerrainTriangle(patch,x,z);near(p.height,x);near(p.normal.x,-1/Math.sqrt(2));near(p.normal.y,1/Math.sqrt(2));near(p.normal.z,0);}});
test('outside patch is not collision floor',()=>{assert.equal(sampleTerrainTriangle(patch,-.01,4),null);assert.equal(sampleTerrainTriangle(patch,11,4),null);});
test('steep slope retains truck above mesh',()=>{const truck={position:{x:8,y:2,z:8},velocity:{x:0,y:-6,z:0},heading:0,grounded:false};const hit=resolveWorldContact(truck,{x:8,y:2,z:8},p=>sampleTerrainTriangle(patch,p.x,p.z));assert.ok(hit?.groundHit);assert.ok(hit.state.position.y>=8.92);});
test('airborne truck is not pulled down',()=>{const truck={position:{x:4,y:20,z:5},velocity:{x:0,y:2,z:0},heading:0};assert.equal(resolveWorldContact(truck,{x:4,y:20,z:5},p=>sampleTerrainTriangle(patch,p.x,p.z)),null);});
test('pole blocks inward velocity',()=>{const o={id:'pole-1',x:0,z:5,y:0,height:10,radius:.6};const hit=resolveSolidObstacle({x:0,y:1,z:1.2},{x:0,y:0,z:30},0,o);assert.ok(hit);assert.ok(hit.position.z<1.2);assert.ok(hit.velocity.z<=0);});
test('vertical separation excludes obstacle',()=>{assert.equal(resolveSolidObstacle({x:0,y:0,z:0},{x:0,z:0},0,{id:'bridge',x:0,z:0,y:30,height:2,radius:3}),null);});
test('swept pole hit in normal speed',()=>{const truck={position:{x:0,y:1,z:12},velocity:{x:0,y:0,z:40},heading:0};const hit=resolveWorldContact(truck,{x:0,y:1,z:0},()=>({height:0,normal:{x:0,y:1,z:0}}),[{id:'pole',x:0,z:7,y:0,height:11,radius:.5}]);assert.ok(hit?.impacts.length);assert.ok(hit.state.position.z<7);});
test('catalog solid vs decoration',()=>{const tree=authoredPropCollider({id:'oak1',kind:'oak',position:{x:3,z:4},scale:1.2},5);assert.equal(tree.id,'authored:oak1');near(tree.y,5);assert.equal(authoredPropCollider({id:'paint',kind:'rock',role:'on-road-paint',position:{x:0,z:0}},0),null);assert.equal(authoredPropCollider({id:'grass',kind:'grass',position:{x:0,z:0}},0),null);});
test('long high-speed sweep hits small pole',()=>{const truck={position:{x:0,y:1,z:51},velocity:{x:0,y:0,z:80},heading:0};const hit=resolveWorldContact(truck,{x:0,y:1,z:0},()=>({height:0,normal:{x:0,y:1,z:0}}),[{id:'fast-pole',x:0,z:25,y:0,height:12,radius:.3}]);assert.ok(hit?.impacts.length);assert.ok(hit.state.position.z<25);});

test('local-axis culling retains corner and tangent behavior',()=>{
  const p={x:0,y:1,z:0},v={x:20,y:0,z:20};
  const obstacle=(x,z)=>({id:'corner',x,z,y:0,height:10,radius:.5});
  assert.equal(resolveSolidObstacle(p,v,0,obstacle(2.125,0)),null);
  assert.equal(resolveSolidObstacle(p,v,0,obstacle(2.125-1e-10,0)),null);
  assert.equal(resolveSolidObstacle(p,v,0,obstacle(2,4.45)),null);
  const hit=resolveSolidObstacle(p,v,0,obstacle(1.9,4.35));
  assert.ok(hit&&hit.position.x<0&&hit.position.z<0);
  near(hit.impactSpeed,Math.sqrt(800));
  // Same local point in a rotated truck frame must still hit.
  const angle=Math.PI/4,s=Math.sin(angle),c=Math.cos(angle);
  assert.ok(resolveSolidObstacle(p,v,angle,obstacle(1.9*c+4.35*s,-1.9*s+4.35*c)));
});
test('sweep preserves equal-time obstacle order and original-overlap correction',()=>{
  const truck={position:{x:0,y:1,z:12},velocity:{x:0,y:0,z:40},heading:0};
  const previous={x:0,y:1,z:0},ground=()=>({height:0,normal:{x:0,y:1,z:0}});
  const pole=(id,z)=>({id,x:0,z,y:0,height:10,radius:.5});
  const first=pole('first',7),second=pole('second',7);
  const a=resolveWorldContact(truck,previous,ground,[first,second]);
  const b=resolveWorldContact(truck,previous,ground,[second,first]);
  assert.deepEqual(a.impacts,[{id:'first',speed:40}]);
  assert.deepEqual(b.impacts,[{id:'second',speed:40}]);
  assert.deepEqual(a.state,b.state);
  near(a.state.position.z,2.41);
  near(a.state.velocity.z,-1.6);
  const overlap=resolveWorldContact(truck,previous,ground,[pole('existing',0),pole('new',7)]);
  assert.deepEqual(overlap.impacts,[{id:'new',speed:40},{id:'existing',speed:0}]);
  near(overlap.state.position.x,-2.14);
});
test('empty obstacle frame still samples four wheel supports and corrects ground',()=>{
  const truck={position:{x:0,y:.5,z:0},velocity:{x:0,y:-2,z:0},heading:0};
  const probes=[];
  const hit=resolveWorldContact(truck,{x:0,y:.5,z:0},p=>{probes.push({...p});return {height:0,normal:{x:0,y:1,z:0}};},[]);
  assert.equal(probes.length,5);
  assert.equal(hit.groundHit,true);
  assert.deepEqual(hit.impacts,[]);
  near(hit.state.position.y,.92);
  assert.equal(hit.state.velocity.y,0);
});
test('far obstacles and elevated obstacles cannot change collision output',()=>{
  const truck={position:{x:0,y:1,z:12},velocity:{x:0,y:0,z:40},heading:0};
  const previous={x:0,y:1,z:0},ground=()=>({height:0});
  const pole={id:'pole',x:0,z:7,y:0,height:10,radius:.5};
  const far=Array.from({length:128},(_,i)=>({id:`far-${i}`,x:30+i,z:i,y:0,height:8,radius:.5}));
  const elevated={...pole,id:'elevated',y:12};
  const inputs=[...far,elevated,pole];
  const before=structuredClone({truck,previous,inputs});
  assert.deepEqual(resolveWorldContact(truck,previous,ground,inputs),resolveWorldContact(truck,previous,ground,[pole]));
  assert.deepEqual({truck,previous,inputs},before);
});
