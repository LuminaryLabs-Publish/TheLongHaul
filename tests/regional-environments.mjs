import test from 'node:test';
import assert from 'node:assert/strict';
import {endlessSeed,routeAt,routeRecord,catalog,keys,buildCatalog,locate,resolve,layers,span,regionalSeed,layerOptions,value} from '../src/game/environment-profiles.mjs';
import {landscapeTint,roadV3NaturalHeight} from '../src/game/landscape-style.mjs';
import {createPlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
import {createCourseCellDescriptor} from '../src/game/cell-descriptor.mjs';
const seed='haul-procedural-safe-1pj7o64-1dsdjm6';
test('100 distinct profiles, normalized coverage and independently overridable controls',()=>{
 assert.equal(new Set(keys).size,180);
 assert.equal(new Set(catalog.map(p=>p.id)).size,100);
 assert.equal(new Set(catalog.map(p=>JSON.stringify(p.settings))).size,100);
 for(const p of catalog){
  assert.equal(catalog.filter(q=>q.family===p.family).length,10);
  assert.ok(keys.every(k=>p.settings[k]>=0&&p.settings[k]<=1));
  const local=regionalSeed(seed,p.id);
  assert.equal(locate(local,0,0).a.id,p.id);
  const r=resolve(local,0,0);
  assert.deepEqual(r.settings,p.settings);
 }
 const all=Object.fromEntries(keys.map(k=>[k,.123]));
 const c=buildCatalog({families:{forest:{'roads.wear':.51}},profiles:{'forest-0':all}});
 assert.deepEqual(c.find(p=>p.id==='forest-0').settings,all);
 assert.throws(()=>buildCatalog({profiles:{'forest-0':{'roads.wear':NaN}}}));
 assert.throws(()=>regionalSeed(seed,'missing'));
 assert.throws(()=>locate(seed,1,Infinity));
});
test('both directions cover all regions, continuous joins and no observer memory',()=>{
 for(const s of [seed,'reverse','other']){
  const seen=new Set();
  for(let i=-50;i<50;i++){
   const z=i*span;
   const a=resolve(s,0,z);seen.add(a.a.id);
   for(const d of [0,.16,.5,.84]){
    const lo=resolve(s,0,z+d*span-.01),hi=resolve(s,0,z+d*span+.01);
    for(const k of keys)assert.ok(Math.abs(lo.settings[k]-hi.settings[k])<.00003);
    assert.ok(Math.abs(lo.daylight-hi.daylight)<1e-6);
   }
   resolve('unrelated',123,345);
   assert.deepEqual(resolve(s,0,z),a);
  }
  assert.equal(seen.size,100);
 }
});
test('presets validate, desert suppresses snow, winter suppresses neither boreal snow nor geography',()=>{
 assert.equal(Object.values(layers).reduce((n,a)=>n*a.length,100),1152000);
 const w={season:'winter',weather:'snow'};
 assert.equal(resolve(regionalSeed(seed,'desert-0'),0,0,w).snow,0);
 assert.equal(resolve(regionalSeed(seed,'north-1'),0,0,w).snow,1);
 assert.equal(resolve(seed,0,0,{weather:'snow'}).snow,0);
 assert.throws(()=>resolve(seed,0,0,{season:'x'}));
 for(const [k,choices] of Object.entries(layers))for(const v of choices){
  const opts=layerOptions('?'+k+'='+v);
  assert.equal(resolve(seed,0,0,opts).chosen[k],v);
 }
});
test('100 route starts produce finite geometry and shared world-edge samples',()=>{
 for(const p of catalog){
  const s=endlessSeed(seed,p.id);
  for(let z=-3600;z<=3600;z+=160){
   const y=roadV3NaturalHeight(s,160,z);
   assert.ok(Number.isFinite(y)&&landscapeTint(s,160,z,y).every(Number.isFinite));
   assert.ok(Math.abs(roadV3NaturalHeight(s,160.0001,z)-y)<.001);
   assert.ok(Number.isFinite(value(locate(s,160,z),'terrain.relief')));
  }
 }
});
test('actual five V3 route starts and shared edges match in adjacent streamed patches',()=>{
 for(const id of ['industrial-0','forest-0','desert-0','plains-0','east-0']){
  const course=createPlayableRoadV3Course(endlessSeed(seed,id));
  const point=playableRoadV3Point(course,100);
  assert.ok(Number.isFinite(point.y));
  function patch(x){return createCourseCellDescriptor(course,{id:x+'_0',coordinates:[x,0],bounds:{minX:x*160,maxX:(x+1)*160,minZ:0,maxZ:160}},{terrainSegments:8}).terrain}
  const a=patch(0),b=patch(1);
  for(let j=0;j<9;j++)assert.deepEqual(a.colors[j*9+8],b.colors[j*9]);
 }
});
test('family and local overrides apply in order and preserve independent controls',()=>{
 const custom=buildCatalog({families:{desert:{'lighting.warmth':.91}},profiles:{'desert-0':{'lighting.warmth':.1}}});
 assert.equal(custom[10].settings['lighting.warmth'],.1);
 assert.equal(custom[11].settings['lighting.warmth'],.91);
 assert.notEqual(catalog[11].settings['lighting.warmth'],.91);
});
test('100 named starts resolve in the actual V3 generator, reconstruct and agree on both sides of a seam',()=>{
 let lamps=0;
 for(const p of catalog){
  const s=endlessSeed(seed,p.id);
  const course=createPlayableRoadV3Course(s);
  assert.equal(course.seed,s);
  const patch=(x,z)=>createCourseCellDescriptor(course,{id:x+'_'+z,coordinates:[x,z],bounds:{minX:x*160,maxX:(x+1)*160,minZ:z*160,maxZ:(z+1)*160}},{terrainSegments:8});
  const left=patch(-1,-1),right=patch(0,-1);
  const unique=new Set();
  for(const cell of [left,right]){
   for(const pole of cell.lamps){
    assert.ok(!unique.has(pole.id)&&Number.isFinite(pole.y));
    unique.add(pole.id);lamps++;
   }
   assert.ok(cell.terrain.heights.every(Number.isFinite));
  }
  for(let i=0;i<9;i++){
   assert.deepEqual(left.terrain.colors[i*9+8],right.terrain.colors[i*9]);
   assert.equal(left.terrain.heights[i*9+8],right.terrain.heights[i*9]);
  }
 }
 assert.ok(lamps>0);
 console.log({starts:100,lamps});
});
test('every starting profile covers 100 regions before repeating with continuous, reversible boundaries',()=>{
 for(const p of catalog){
  const s=endlessSeed(seed,p.id), seen=new Set();
  assert.equal(routeAt(s,0).current.id,p.id);
  let position=0;
  for(let i=0;i<100;i++){
   const r=routeAt(s,position);
   seen.add(r.current.id);
   assert.equal(r.index,i);
   assert.ok(r.remaining>=1200 && r.remaining<=1800);
   const before=locate(s,0,-r.end+.001),after=locate(s,0,-r.end);
   assert.equal(before.current.id,r.current.id);
   assert.notEqual(after.current.id,r.current.id);
   assert.equal(before.a,after.a);
   assert.equal(before.b,after.b);
   assert.ok(Math.abs(before.t-after.t)<.00001);
   assert.deepEqual(routeAt(s,position),r);
   position=r.end;
  }
  assert.equal(seen.size,100);
  assert.equal(routeAt(s,position).current.id,p.id);
  assert.equal(routeAt(s,3000000).index,2000);
 }
 assert.equal(routeRecord([{highWaterProgress:1249},{highWaterProgress:39},null]),1249);
 assert.equal(routeRecord(),0);
});
