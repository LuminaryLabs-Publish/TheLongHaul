import assert from 'node:assert/strict';
import {candidateRoadSegments,roadIndex} from '../src/game/road-spatial-index.mjs';
import {createPlayableRoadV3Course,advancePlayableRoadV3Course} from '../src/game/road-v3-playable-course.mjs';

// Independent reference for the old radius search, including insertion order.
function reference(index,p){
  const ids=new Set(),x=Math.floor(p.x/192),z=Math.floor(p.z/192);
  for(let r=0;r<=3;r++){
    for(let i=x-r;i<=x+r;i++)for(let j=z-r;j<=z+r;j++)
      for(const id of index.cells.get(i+':'+j)??[])ids.add(id);
    const list=Array.from(ids,id=>index.segments[id]);
    if(r && list.some(({a,b})=>{
      const dx=b.x-a.x,dz=b.z-a.z;
      const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
      return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)<192*r;
    }))return list;
  }
  return index.segments;
}
const course=createPlayableRoadV3Course('haul-procedural-safe-1-3b5b5');
let count=0;
for(const distance of [0,4500,310]){
  const old=roadIndex(course);
  advancePlayableRoadV3Course(course,distance);
  const index=roadIndex(course);
  if(distance)assert.notEqual(index,old);
  for(let i=-20;i<=20;i++)for(const offset of [-.01,0,.01,191.99]){
    const p={x:(i%5)*192+offset,z:i*192-distance};
    const actual=candidateRoadSegments(course,p),expected=reference(index,p);
    assert.equal(actual.length,expected.length);
    assert.ok(actual.every((entry,j)=>entry===expected[j]));
    assert.ok(index.neighborhoods.size<=64);
    count++;
  }
}
console.log({orderedComparisons:count});
