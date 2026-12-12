import assert from 'node:assert/strict';
import {createPlayableRoadV3Course} from '../src/game/road-v3-playable-course.mjs';
import {roadRibbonData} from '../src/game/road-surface.mjs';
import {trimSharedGround} from '../src/game/junction-trim.mjs';
import {overlap} from '../tools/junction-audit.mjs';
const course=createPlayableRoadV3Course('haul-procedural-safe-1-3b5b5',{progress:1700});
function surface(id){
  const samples=course.edges.find(e=>e.id===id).samples;
  const roads=samples.slice(1,6).map((b,i)=>({a:samples[i],b}));
  const {positions,uvs,indices}=roadRibbonData(roads);
  const vertices=indices.map(i=>({x:positions[3*i],y:positions[3*i+1],z:positions[3*i+2],u:uvs[2*i],v:uvs[2*i+1]}));
  return Array.from({length:indices.length/3},(_,i)=>vertices.slice(3*i,3*i+3));
}
const owners=surface('endless:highway:1'),branch=surface('endless:station:0:shortcut');
const total=faces=>faces.reduce((sum,a)=>sum+owners.reduce((n,b)=>n+(overlap(a,b)?.near??0),0),0);
const project=(face,p)=>{
  const [a,b,c]=face;
  const side=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
  const det=side(a,b,c);
  if(Math.abs(det)<1e-10)return;
  const u=side(b,c,p)/det,v=side(c,a,p)/det,w=1-u-v;
  if(Math.min(u,v,w)<-1e-7)return;
  return a.y*u+b.y*v+c.y*w;
};
const original=total(branch);
const trimmed=owners.reduce((faces,b)=>faces.flatMap(a=>trimSharedGround(a,b)),branch);
assert.ok(original>0);
assert.ok(total(trimmed)<.0001);
assert.ok(trimmed.flat().every(p=>Object.values(p).every(Number.isFinite)));
let probes=0;
for(const face of branch){
  for(let i=0;i<=32;i++)for(let j=0;j<=32-i;j++){
    const mix=key=>(face[0][key]*i+face[1][key]*j+face[2][key]*(32-i-j))/32;
    const point={x:mix('x'),z:mix('z')};
    assert.ok([...owners,...trimmed].some(t=>Math.abs(project(t,point)-mix('y'))<=.001001));
    probes++;
  }
}
const bridge=owners[0].map(p=>({...p,y:p.y+5}));
assert.deepEqual(trimSharedGround(bridge,owners[0]),[bridge]);
console.log({original,remaining:total(trimmed),probes,triangles:trimmed.length});
const segments=course.edges.slice(0,1).concat(course.edges.find(e=>e.type==='loading-shortcut'))
  .flatMap(e=>e.samples.slice(1,6).map((b,i)=>({a:e.samples[i],b,type:e.type})));
const mesh=roadRibbonData(segments,1,0,true);
assert.equal(mesh.indices.length,(owners.length+trimmed.length)*3);
assert.ok(mesh.positions.every(Number.isFinite)&&mesh.uvs.every(Number.isFinite));
assert.deepEqual(roadRibbonData(segments,1.36,.055,true),roadRibbonData(segments,1.36,.055));
assert.deepEqual(roadRibbonData(segments.slice(5),1,0,true),roadRibbonData(segments.slice(5)));

import * as THREE from '../vendor/three.module.js';
import {createCourseCellDescriptor} from '../src/game/cell-descriptor.mjs';
import {indexDriveSurface,sampleDriveSurface} from '../src/game/truck-presentation.mjs';
function index(data){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));
  geometry.setIndex(data.indices);
  return indexDriveSurface(geometry);
}
const patch=createCourseCellDescriptor(course,{id:'0:-3',coordinates:[0,-3],
  bounds:{minX:0,maxX:160,minZ:-480,maxZ:-320}},{terrainSegments:16});
const paved=patch.roads.filter(s=>s.surface==='paved');
const old=index(roadRibbonData(paved,1,.12));
const updated=index(roadRibbonData(paved,1,.12,true));
assert.notEqual(old.length,updated.length);
let checks=0,maxError=0;
for(let x=45;x<108;x+=.25)for(let z=-320;z>=-361;z-=.25){
  const y=sampleDriveSurface(old,x,z,-Infinity);
  if(!Number.isFinite(y))continue;
  const after=sampleDriveSurface(updated,x,z,-Infinity);
  assert.ok(Number.isFinite(after));
  maxError=Math.max(maxError,Math.abs(y-after));
  checks++;
}
assert.ok(checks>10000&&maxError<.0011);
console.log({checks,maxError});

// A shortcut may stream separately. Hide only the part over the highway.
import {projectFreightShoulders} from '../src/game/road-surface.mjs';
const section=(x,z,y=0)=>({x,y,z,width:10,nx:1,nz:0,bank:0,progress:z});
const mainRoad={type:'endless-highway',samples:[section(0,0),section(0,10)]};
const shortcut={type:'loading-shortcut',a:section(7,0,.5),b:section(7,10,.5)};
const raw=roadRibbonData([shortcut],1.36,.055);
const originalData=structuredClone(raw);
const clipped=projectFreightShoulders({edges:[mainRoad,{type:shortcut.type,samples:[shortcut.a,shortcut.b]}]},[shortcut],raw);
assert.deepEqual(raw,originalData);
assert.ok(clipped.indices.length>0);
assert.ok(clipped.indices.every(i=>clipped.positions[i*3]>=5-1e-8));
assert.ok(clipped.uvs.every(Number.isFinite));
for(const sample of mainRoad.samples)sample.structure='bridge';
assert.deepEqual(projectFreightShoulders({edges:[mainRoad]},[shortcut],raw),raw);

// Measure both shoulder directions across the first 25 m of the real fork.
// Use the actual host datum (-.12 on samples, +.055 for shoulders).
for(const [id,decks] of [['endless:station:0:shortcut',owners],['endless:highway:1',branch]]){
  const edge=course.edges.find(e=>e.id===id);
  const points=edge.samples.slice(0,6).map(p=>({...p,y:p.y-.12}));
  const spans=points.slice(1).map((b,i)=>({type:edge.type,a:points[i],b}));
  const data=roadRibbonData(spans,1.36,.055);
  const visible=projectFreightShoulders(course,spans,data);
  function sharedArea({positions,indices}){
    let sum=0;
    for(let i=0;i<indices.length;i+=3){
      const face=indices.slice(i,i+3).map(j=>({x:positions[3*j],y:positions[3*j+1],z:positions[3*j+2]}));
      for(const deck of decks)sum+=overlap(face,deck,2)?.near??0;
    }
    return sum;
  }
  const beforeArea=sharedArea(data),afterArea=sharedArea(visible);
  console.log({id,beforeArea,afterArea});
  assert.ok(beforeArea>1 && afterArea<.0001);
  assert.ok(visible.positions.every(Number.isFinite));
}
