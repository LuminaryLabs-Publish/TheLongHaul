import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
import {environmentRoadTileIndices,planEnvironmentTile,planEnvironmentCell} from '../src/game/environment-tile-planner.mjs';
import {roadChunkAt,ROAD_GENERATOR_VERSION} from '../src/game/road-chunks.mjs';
import {terrainHeight} from '../src/game/world-base.mjs';
import {roadSceneryPositionAllowed} from '../src/game/road-junction-clearance.mjs';
import {createCourseCellDescriptor} from '../src/game/cell-descriptor.mjs';
const seed='haul-procedural-safe-world-coverage';
const course=createPlayableRoadV3Course(seed,{progress:320});
const opts={terrainHeight:(x,z)=>terrainHeight(course,x,z),quality:true,
 roadPoint:s=>({...playableRoadV3Point(course,s),kind:roadChunkAt(seed,s).kind,chunkId:roadChunkAt(seed,s).id}),
 roadSafety:(x,z,m)=>roadSceneryPositionAllowed(course,x,z,m)};
const owner=o=>`${Math.floor(o.position.x/160)}:${Math.floor(o.position.z/160)}`;
const oracle=new Map();
const trunk=course.edges.filter(e=>e.branchId==='trunk'&&e.type==='endless-highway');
const indices=trunk.flatMap(e=>e.samples.map(s=>Math.floor(s.progress/200))).filter(i=>i>=0);
const last=Math.max(...indices);
// Independently evaluate the entire retained trunk range; do not use the spatial index to build expected ownership.
for(let i=0;i<=last;i++)for(const o of [...planEnvironmentTile(seed,i,opts).props,...planEnvironmentTile(seed,i,opts).onRoad]){
 const id=owner(o);if(!oracle.has(id))oracle.set(id,[]);oracle.get(id).push(o);
}
const sampled=new Map();let adjacentRoadless=0;
for(const [id,expected] of oracle){
 // Exclude the final partial tile where extrapolation outside the retained trunk is not a meaningful coverage assertion.
 const eligible=expected.filter(o=>o.progress/200<last-1);
 if(!eligible.length)continue;
 const [x,z]=id.split(':').map(Number),bounds={minX:x*160,maxX:(x+1)*160,minZ:z*160,maxZ:(z+1)*160};
 const candidates=environmentRoadTileIndices(course,bounds);
 const plan=planEnvironmentCell(seed,bounds,{...opts,roadTileIndices:candidates});
 for(const o of plan.objects){assert.equal(owner(o),id);assert.ok(o.position&&Object.values(o.position).every(Number.isFinite));}
 for(const o of eligible)assert.ok(plan.objects.some(a=>a.id===o.id),`Lost ${o.id} in ${id}`);
 const descriptor=createCourseCellDescriptor(course,{id,coordinates:[x,z],bounds},{terrainSegments:4});
 if(!descriptor.roads.length)adjacentRoadless++;
 sampled.set(id,{bounds,plan,candidates});
}
test('spatial lookup covers independently planned objects in adjacent cells',()=>{assert.ok(sampled.size>6);assert.ok(adjacentRoadless>0);console.log({testedCells:sampled.size,adjacentRoadless});});
test('scenery belongs to one cell, respects road clearance, and is deterministic',()=>{
 const ids=new Set();for(const {bounds,plan,candidates} of sampled.values()){
 assert.ok(candidates.length<=32);assert.deepEqual(candidates,[...new Set(candidates)].sort((a,b)=>a-b));
 assert.deepEqual(plan,planEnvironmentCell(seed,bounds,{...opts,roadTileIndices:[...candidates].reverse()}));
 for(const o of plan.objects){assert.ok(!ids.has(o.id));ids.add(o.id);if(o.role!=='on-road-paint')assert.ok(opts.roadSafety(o.position.x,o.position.z,7));}
 assert.equal(plan.roadGeometryWrites,0);assert.equal(plan.collisionWrites,0);
 }console.log({uniqueOwnedObjects:ids.size});
});
test('invalid bounds and unbounded tile requests fail; legacy generator stays on prior path',()=>{
 assert.throws(()=>environmentRoadTileIndices(course,{minX:1,maxX:0,minZ:0,maxZ:10}));
 assert.throws(()=>planEnvironmentCell(seed,{minX:0,maxX:160,minZ:0,maxZ:160},{roadTileIndices:Array.from({length:33},(_,i)=>i)}));
 assert.deepEqual(environmentRoadTileIndices({generatorVersion:ROAD_GENERATOR_VERSION},{minX:0,maxX:160,minZ:0,maxZ:160}),[]);
});
