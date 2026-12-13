import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const display=runInNewContext(readFileSync(new URL('../src/app/app-chunk-4.js',import.meta.url),'utf8')+'\nsignDisplayHeading');
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createPlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
import {createCourseCellDescriptor} from '../src/game/cell-descriptor.mjs';
import {CELL_SIZE} from '../src/game/shared.mjs';
const course=createPlayableRoadV3Course('haul-procedural-safe-1-3b5b5');
test('freight signs face the approaching driver',()=>{
 const signs=course.signs.filter(s=>s.kind==='freight-route');
 assert.ok(signs.length>=2);
 for(const s of signs){
   const road=playableRoadV3Point(course,s.progress);
   assert.ok(Math.cos(display(course,s)-road.heading)<-.99);
 }
});
test('roadside grass stays bounded and deterministic across mesh densities',()=>{
 const seen=new Set();
 let vergeCount=0;
 for(let d=0;d<=640;d+=40){
   const point=playableRoadV3Point(course,d);
   const x=Math.floor(point.x/CELL_SIZE),z=Math.floor(point.z/CELL_SIZE);
   const id=x+'_'+z;
   if(seen.has(id))continue;
   seen.add(id);
   const bounds={minX:x*CELL_SIZE,maxX:(x+1)*CELL_SIZE,minZ:z*CELL_SIZE,maxZ:(z+1)*CELL_SIZE};
   const cell={id,bounds,coordinates:[x,z]};
   const a=createCourseCellDescriptor(course,cell,{terrainSegments:8});
   const b=createCourseCellDescriptor(course,cell,{terrainSegments:20});
   const footprint=p=>p.verge.map(g=>[g.id,g.position[0],g.position[2]]);
   assert.deepEqual(footprint(a),footprint(b));
   assert.ok(a.verge.length<=96);
   for(const g of a.verge){
     const [px,py,pz]=g.position;
     assert.ok(Number.isFinite(px+py+pz)&&px>=bounds.minX&&px<bounds.maxX&&pz>=bounds.minZ&&pz<bounds.maxZ);
     for(const r of a.roads){
       const dx=r.b.x-r.a.x,dz=r.b.z-r.a.z;
       const t=Math.min(1,Math.max(0,((px-r.a.x)*dx+(pz-r.a.z)*dz)/(dx*dx+dz*dz||1)));
       const margin=Math.hypot(px-r.a.x-t*dx,pz-r.a.z-t*dz)-r.width*.68;
       assert.ok(margin>=0);
       if(margin<5)vergeCount++;
     }
   }
 }
 assert.ok(vergeCount>0);
});
