// Long Haul V3 road prototype. Pure geometry: no world writes, rendering or legacy overrides.
import { hashText } from './shared.mjs';
import { roadSegmentsNear } from './road-spatial-index.mjs';

export const ROAD_V3_VERSION = 'long-haul-endless-v3';
export const ROAD_V3_LIMITS = Object.freeze({
  width: 16, sampleCount: 320, maxGrade: 0.12, maxCurvature: 0.05,
  crossingClearance: 9, bridgeApproach: 35, terrainShoulder: 14
});
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const unit = (seed,key) => hashText(seed+':road-v3:'+key)/4294967295;

function crossing2D(a,b,c,d) {
  const rx=b.x-a.x, rz=b.z-a.z, sx=d.x-c.x, sz=d.z-c.z;
  const det=rx*sz-rz*sx;
  if(Math.abs(det)<1e-8)return null;
  const qx=c.x-a.x, qz=c.z-a.z;
  const t=(qx*sz-qz*sx)/det, u=(qx*rz-qz*rx)/det;
  if(t< -1e-7||t>1+1e-7||u< -1e-7||u>1+1e-7)return null;
  return {t:clamp(t,0,1),u:clamp(u,0,1),x:a.x+rx*t,z:a.z+rz*t};
}
const lerp=(a,b,t)=>a+(b-a)*t;
const planar=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const pointOn=(a,b,t)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),z:lerp(a.z,b.z,t),progress:lerp(a.progress,b.progress,t)});

export function roadV3Crossings(samples, clearance=ROAD_V3_LIMITS.crossingClearance) {
  const seen=new Set(), crossings=[];
  for(let i=1;i<samples.length;i++)for(let j=i+25;j<samples.length;j++){
    const q=crossing2D(samples[i-1],samples[i],samples[j-1],samples[j]);
    if(!q)continue;
    const p=pointOn(samples[i-1],samples[i],q.t);
    const later=pointOn(samples[j-1],samples[j],q.u);
    if(Math.abs(p.progress-later.progress)<80||p.progress<80||later.progress>samples.at(-1).progress-80)continue;
    const key=Math.round(q.x/3)+':'+Math.round(q.z/3);
    if(seen.has(key))continue;
    seen.add(key);
    const height=Math.abs(later.y-p.y);
    crossings.push({id:'v3:crossing:'+crossings.length,x:q.x,z:q.z,
      lowerProgress:Math.min(p.progress,later.progress),
      upperProgress:Math.max(p.progress,later.progress),
      clearance:height,kind:height>=clearance?'bridge':'blocked'});
  }
  return crossings;
}

function mountainSamples(seed,rise) {
  const radius=138+unit(seed,'radius')*18;
  const aspect=0.57+unit(seed,'aspect')*.10;
  const rotation=(unit(seed,'rotation')-.5)*1.3;
  const flip=unit(seed,'turn')<.5?-1:1;
  const ca=Math.cos(rotation),sa=Math.sin(rotation);
  const samples=[];
  for(let i=0;i<=ROAD_V3_LIMITS.sampleCount;i++){
    const t=-Math.PI/2+1.75*Math.PI*i/ROAD_V3_LIMITS.sampleCount;
    const a=flip*radius*Math.sin(t),b=radius*aspect*Math.sin(2*t);
    const x=a*ca-b*sa,z=a*sa+b*ca;
    const prev=samples[samples.length-1];
    const progress=prev?prev.progress+Math.hypot(x-prev.x,z-prev.z):0;
    samples.push({x,z,y:6+rise*i/ROAD_V3_LIMITS.sampleCount,progress});
  }
  for(let i=0;i<samples.length;i++){
    const a=samples[Math.max(0,i-1)],b=samples[Math.min(samples.length-1,i+1)];
    const dx=b.x-a.x,dz=b.z-a.z;
    const heading=Math.atan2(dx,dz),length=Math.hypot(dx,dz);
    const sample=samples[i];
    sample.heading=heading;sample.nx=dz/length;sample.nz=-dx/length;
    sample.width=ROAD_V3_LIMITS.width;
    sample.grade=(b.y-a.y)/length;
    sample.bank=0;sample.structure=null;
  }
  return samples;
}

export function generateRoadV3(seed,{rise=24,maxRise=56}={}) {
  if(typeof seed!=='string'||!seed)throw new TypeError('Road V3 requires a seed');
  if(!Number.isFinite(rise)||!Number.isFinite(maxRise)||rise<0||maxRise<rise)throw new RangeError('Invalid elevation budget');
  // Resolve a new overpass by elevating the uncommitted candidate, never an existing road.
  for(let elevation=rise;elevation<=maxRise;elevation+=8){
    const samples=mountainSamples(seed,elevation);
    const crossings=roadV3Crossings(samples);
    if(!crossings.length||crossings.some(c=>c.kind==='blocked'))continue;
    let safe=true;
    for(let i=1;i<samples.length;i++){
      if(Math.abs(samples[i].grade)>ROAD_V3_LIMITS.maxGrade){safe=false;break;}
      if(i>1){
        const a=samples[i-1].heading,b=samples[i].heading;
        const bend=Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)))/planar(samples[i-1],samples[i]);
        if(bend>ROAD_V3_LIMITS.maxCurvature){safe=false;break;}
      }
    }
    if(!safe)continue;
    for(const c of crossings)for(const s of samples)
      if(Math.abs(s.progress-c.upperProgress)<=ROAD_V3_LIMITS.bridgeApproach)s.structure='bridge';
    const edge={id:'v3:mountain:main',from:'v3:start',to:'v3:end',roadClass:'country-road',
      surface:'paved',width:ROAD_V3_LIMITS.width,route:'main',samples,length:samples.at(-1).progress};
    return {generatorVersion:ROAD_V3_VERSION,seed,revision:1,
      nodes:[{id:edge.from,...samples[0]},{id:edge.to,...samples.at(-1)}],
      edges:[edge],crossings,description:'seeded mountain loops and grade-separated crossing'};
  }
  throw new RangeError('No safe V3 road under elevation/curvature limits');
}

// Returns *all* overlapping road surfaces, never just the nearest X/Z surface.
export function roadV3SurfacesAt(graph,point,radius=16) {
  if(!graph?.edges||![point?.x,point?.z].every(Number.isFinite))return [];
  if(!Number.isFinite(radius)||radius<0)throw new RangeError('Invalid V3 surface radius');
  const hits=[];
  // Shared World spatial index bounds the work to nearby segments and keeps
  // *all* road elevations at the same X/Z position.
  for(const {a,b,edge,segmentIndex} of roadSegmentsNear(graph,{
    minX:point.x-radius,maxX:point.x+radius,minZ:point.z-radius,maxZ:point.z+radius
  })){
    const dx=b.x-a.x,dz=b.z-a.z;
    const t=clamp(((point.x-a.x)*dx+(point.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
    const x=lerp(a.x,b.x,t),z=lerp(a.z,b.z,t),dist=Math.hypot(point.x-x,point.z-z);
    if(dist>radius)continue;
    hits.push({edgeId:edge.id,segmentIndex,x,z,y:lerp(a.y,b.y,t),distance:dist,
      nx:lerp(a.nx,b.nx,t),nz:lerp(a.nz,b.nz,t),bank:lerp(a.bank??0,b.bank??0,t),
      width:lerp(a.width??edge.width,b.width??edge.width,t),
      progress:lerp(a.progress,b.progress,t),structure:a.structure==='bridge'||b.structure==='bridge'?'bridge':null});
  }
  // Ground deformation has X/Z but no known height: choose the nearest
  // horizontal road, not the lowest elevation in the search radius. A truck
  // query with Y still prefers its physical road deck at multilevel crossings.
  hits.sort((a,b)=>Number.isFinite(point.y)
    ? (Math.abs(a.y-point.y)-Math.abs(b.y-point.y)||a.distance-b.distance)
    : (a.distance-b.distance||a.y-b.y));
  const distinct=[];
  for(const hit of hits)if(!distinct.some(s=>s.edgeId===hit.edgeId&&Math.abs(s.progress-hit.progress)<12))distinct.push(hit);
  return distinct;
}

// Only a ground-level road modifies terrain. Bridge deck geometry remains independent.
export function roadV3TerrainHeight(naturalHeight,graph,point) {
  if(!Number.isFinite(naturalHeight))throw new TypeError('Invalid natural terrain height');
  // Terrain modification follows construction geometry: deep cut/fill needs
  // a broader side slope, not a 40m vertical wall squeezed into a 14m verge.
  // The cap keeps the World cell lookups spatially bounded and deterministic.
  const maxShoulder=110;
  const influence=(graph?.maxRoadWidth??ROAD_V3_LIMITS.width)/2+maxShoulder;
  const surfaces=roadV3SurfacesAt(graph,point,influence);
  const candidates=surfaces.filter(s=>s.structure!=='bridge');
  let finalHeight=naturalHeight;
  if(candidates.length){
    // A narrow slip road must not own the fill beneath a wider highway.
    // Compare actual pavement edges, with an order-independent tie break.
    const closest=candidates.reduce((a,b)=>{
      const gap=(a.distance-a.width/2)-(b.distance-b.width/2);
      if(gap!==0)return gap<0?a:b;
      return a.y!==b.y?(a.y<b.y?a:b):(a.edgeId<b.edgeId?a:b);
    });
    const side=(point.x-closest.x)*closest.nx+(point.z-closest.z)*closest.nz;
    const roadY=closest.y+closest.bank*side;
    const gradeDifference=Math.abs(roadY-naturalHeight);
    const shoulder=clamp(ROAD_V3_LIMITS.terrainShoulder+gradeDifference*1.8,
      ROAD_V3_LIMITS.terrainShoulder,maxShoulder);
    const t=clamp((closest.distance-closest.width/2)/shoulder,0,1);
    const blend=t*t*(3-2*t);
    finalHeight=lerp(roadY-.4,naturalHeight,blend);
    if(graph.seed?.startsWith('haul-procedural-safe-pass1-')){
      // Match the natural field at the query boundary. Alternate rock cuts
      // and open shoulders outside the entire paved/mesh-clearance envelope.
      const u=clamp((closest.distance-closest.width/2-16)/54,0,1);
      const v=clamp((110-closest.distance+closest.width/2)/43,0,1);
      const wall=u*u*(3-2*u)*v*v*(3-2*v);
      const rib=Math.sin(point.z*.073+point.x*.093)+.46*Math.cos(point.x*.19-point.z*.13);
      const ridge=Math.sin(point.x*.019+point.z*.012);
      const portal=clamp((150-Math.abs(closest.progress%3840-1710))/75,0,1);
      finalHeight+=wall*(21+ridge*14+rib*6+portal*30);
    }
  }
  // A junction has more than one road surface at the same X/Z. The nearest
  // *centerline* can belong to an upper approach, leaving an earth triangle
  // that rises through the lower road. Excavate beneath EVERY ground-level
  // driving footprint and use the lowest valid pavement plane at a crossing.
  // Intentional bridge decks are independent support surfaces, never earth.
  // The triangle grid spans a finite area around each sample. At junction
  // cells, also lower the vertices one mesh diagonal *outside* the pavement
  // footprint so interpolation cannot reintroduce soil above the road.
  const meshPad=Math.max(.8,Math.min(16,Number(point.meshClearancePad)||0));
  const inRoad=surfaces.filter(s=>s.structure!=='bridge' && s.distance<=s.width/2+meshPad);
  if(inRoad.length){
    let lowest=Infinity;
    for(const road of inRoad){
      const side=(point.x-road.x)*road.nx+(point.z-road.z)*road.nz;
      lowest=Math.min(lowest,road.y+road.bank*side);
    }
    finalHeight=Math.min(finalHeight,lowest-.55);
  }
  // Keep the existing shallow bridge cut too: otherwise a hill that lies
  // just above a valid elevated span can protrude through its pavement.
  // The lower road excavation above already wins where the spans intersect.
  for(const deck of surfaces){
    if(deck.structure!=='bridge'||deck.distance>deck.width/2+meshPad)continue;
    if(graph.seed?.startsWith('haul-procedural-safe-pass1-')){
      // Cut a tapered valley even when natural noise rises above the viaduct.
      const u=deck.progress%3840;
      const depth=clamp(Math.min(u-1090,1230-u)/32,0,1);
      finalHeight=Math.min(finalHeight,deck.y-1.5-22*depth);
      continue;
    }
    if(deck.distance>deck.width/2)continue;
    const side=(point.x-deck.x)*deck.nx+(point.z-deck.z)*deck.nz;
    const deckY=deck.y+deck.bank*side;
    if(finalHeight>deckY-.4&&finalHeight<deckY+2)
      finalHeight=Math.min(finalHeight,deckY-.4);
  }
  return finalHeight;
}
