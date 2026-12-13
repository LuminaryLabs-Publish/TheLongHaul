import {locate,value} from './environment-profiles.mjs';
import {hashText} from './shared.mjs';
import {sampleTerrainTriangle} from './world-contact.mjs';

// A single owner per pole even when the carriageway crosses a cell boundary.
export function regionalLamps(course,patch,nearby,blocked){
 const out=[],seen=new Set(),b=patch.bounds;
 for(const r of nearby){
  if(!r.modular||r.laneCount!==5||r.surface!=='paved'||r.a.z===r.b.z)continue;
  const lo=Math.min(r.a.z,r.b.z),hi=Math.max(r.a.z,r.b.z);
  for(let z=64*Math.ceil(lo/64);z<hi;z+=64){
   const t=(z-r.a.z)/(r.b.z-r.a.z),center=r.a.x+(r.b.x-r.a.x)*t;
   const env=locate(course.seed,center,z);
   const density=value(env,'infrastructure.lamp');
   for(const side of [-1,1]){
    const id='lamp:'+z+':'+side;
    if(seen.has(id)||hashText(course.seed+':'+id)/4294967296>=density)continue;
    const x=center+side*(r.width*.7+4);
    if(x<b.minX||x>=b.maxX||z<b.minZ||z>=b.maxZ||blocked(x,z,1))continue;
    if(course.signs.some(q=>Math.hypot(x-q.x,z-q.z)<12)||course.depots.some(q=>Math.hypot(x-q.x,z-q.z)<40))continue;
    const surface=sampleTerrainTriangle(patch,x,z);
    if(!surface||surface.normal.y<.86||Math.abs(surface.height-r.a.y)>6)continue;
    seen.add(id);out.push({id,x,y:surface.height,z});
   }
  }
 }
 return out;
}
