// Product-owned forest placements carried by the existing Nexus World patch.
// Stable global lattice, regional habitat, road/depot exclusion, terrain-triangle contact.
// This module has no renderer or gameplay state authority.
import {hashText} from './shared.mjs';
import {ROAD_V3_VERSION} from './road-v3-geometry.mjs';
import {roadSegmentsNear} from './road-spatial-index.mjs';
import {locate,value} from './environment-profiles.mjs';
import {sampleTerrainTriangle} from './world-contact.mjs';
export const FOREST_SPECIES=Object.freeze([{id:'conifer',height:16},{id:'oak',height:14},{id:'palm',height:13}].map(Object.freeze));
export const FOREST_POLICY=Object.freeze({version:'long-haul.forest/1',cellMeters:160,spacing:10,jitter:3.1,roadClearance:43,depotClearance:92,maxPerCell:256,maxPopulation:20000,distances:Object.freeze([85,140,230,390,1050]),lowDistances:Object.freeze([70,110,175,300,750])});
const unit=(s,k)=>{
 let h=hashText(`${s}:forest-v1:${k}`);
 // Finalize neighbouring lattice keys separately so x/z jitter and crown
 // heights do not correlate. Retain legacy and fixture seed layouts.
 if(s.includes('-geo2-')){
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  h^=h>>>16;
 }
 return (h>>>0)/4294967296;
};
const smooth=t=>t*t*(3-2*t),mix=(a,b,t)=>a+(b-a)*t;
function field(seed,x,z,scale,salt){let gx=x/scale,gz=z/scale,a=Math.floor(gx),b=Math.floor(gz),u=smooth(gx-a),v=smooth(gz-b);return mix(mix(unit(seed,`${salt}:${a}:${b}`),unit(seed,`${salt}:${a+1}:${b}`),u),mix(unit(seed,`${salt}:${a}:${b+1}`),unit(seed,`${salt}:${a+1}:${b+1}`),u),v)}
function distanceSq(x,z,a,b){const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));return [(x-a.x-dx*t)**2+(z-a.z-dz*t)**2,t]}
const densities={'new-england':.98,'high-pines':.96,'alpine':.74,'golden-hills':.72,farmland:.33,badlands:.10,'high-desert':.13,canyon:.14,coastal:.78,wetlands:.58};
export function forestLod(distance,quality=true,previous=null){const thresholds=quality?FOREST_POLICY.distances:FOREST_POLICY.lowDistances;let lod=thresholds.findIndex(d=>distance<d);if(lod<0)lod=4;if(Number.isInteger(previous)&&previous>=0&&previous<=4){const min=previous?thresholds[previous-1]*.90:0,max=thresholds[previous]*1.10;if(distance>=min&&distance<max)return previous}return lod;}
export function planForestCell(course,patch,{biome=null}={}){
 if(course?.generatorVersion!==ROAD_V3_VERSION||!String(course?.seed).startsWith('haul-procedural-safe-')||course.freightTerminal)return [];
 const b=patch.bounds;if(!b||![b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)||b.maxX-b.minX!==160||b.maxZ-b.minZ!==160)throw TypeError('Forest needs canonical 160m World cell');
 const s=course.seed,sample={};if(biome!==null&&densities[biome]===undefined)throw Error('Unknown forest biome '+biome);
 const halo=80,roads=roadSegmentsNear(course,{minX:b.minX-halo,maxX:b.maxX+halo,minZ:b.minZ-halo,maxZ:b.maxZ+halo});
 const a=Math.floor(b.minX/10),c=Math.floor(b.minZ/10),out=[];
 for(let iz=c;iz<c+16;iz++)for(let ix=a;ix<a+16;ix++){
  const k=`${ix}:${iz}`,x=(ix+.5)*10+(unit(s,k+':x')-.5)*6.2,z=(iz+.5)*10+(unit(s,k+':z')-.5)*6.2;
  // Continuous habitat patches across storage boundaries. Leave clearings, not random rows.
  const r=locate(s,x,z,sample),density=biome?densities[biome]:value(r,'vegetation.trees');
  const roll=unit(s,k+':occupancy');
  if(roll>=density)continue;
  const region=biome??(unit(s,k+':region')<r.t?r.b:r.a).id;
  const habitat=field(s,x,z,95,'habitat'),regional=field(s,x,z,320,'regional');
  const clearing=biome?0:Math.max(0,value(r,'vegetation.clearings')-.2);
  const grove=s.includes('-geo2-')?smooth(Math.min(1,Math.max(0,(habitat-.23)*2.7))):1;
  const desert=!biome&&s.includes('-geo2-')?mix(Number(r.a.family==='desert'),Number(r.b.family==='desert'),r.t):0;
  const thinning=s.startsWith('haul-procedural-safe-pass1-')?.64+.24*habitat:1;
  const canopy=biome?1:thinning*(1-desert*.84)*(.9+.12*value(r,'vegetation.canopy'))*(.14+.86*grove);
  if(roll>=density*(.54+.46*habitat)*(.80+.20*regional)*canopy*(1-clearing*(1-habitat)))continue;
  if(roads.some(({a,b,edge})=>{const [d,t]=distanceSq(x,z,a,b),w=mix(a.width??edge.width??28,b.width??edge.width??28,t);return d<(w*.5+FOREST_POLICY.roadClearance)**2}))continue;
  if((course.depots??[]).some(d=>(x-d.x)**2+(z-d.z)**2<FOREST_POLICY.depotClearance**2))continue;
  if((course.signs??[]).some(d=>(x-d.x)**2+(z-d.z)**2<18**2))continue;
  const terrain=sampleTerrainTriangle(patch,x,z);if(!terrain||terrain.normal.y<.72)continue;
  const speciesSelector=field(s,x,z,210,'species')*.73+unit(s,k+':species')*.27;
  let species=region==='coastal'&&terrain.height<55&&speciesSelector>.39?'palm':region==='alpine'||region==='high-pines'||speciesSelector<.46?'conifer':'oak';
  if(!biome)species=terrain.height<55&&unit(s,k+':palm')<value(r,'vegetation.palm')?'palm':
    speciesSelector<value(r,'vegetation.pine')?'conifer':'oak';
  // Palms belong to warm coastal pockets; no palms in alpine and northern forests.
  if(s.startsWith('haul-procedural-safe-pass1-')&&species==='oak'&&
     unit(s,k+':subalpine')<.24+.43*regional)species='conifer';
  const stature=species==='palm'?8.8+unit(s,k+':height')*6:species==='oak'?9+unit(s,k+':height')*7:11+unit(s,k+':height')*8;
  out.push({id:`${s}:forest:${ix}:${iz}`,x,y:terrain.height,z,species,autumn:value(r,'vegetation.autumn'),height:stature*(.78+.4*value(r,'vegetation.height'))*(s.includes('-geo2-')?.6+.6*grove+.25*unit(s,k+':crown'):1),rotation:unit(s,k+':yaw')*Math.PI*2,width:.63+.4*value(r,'vegetation.width')+unit(s,k+':width')*.26,biome:region});
 }
 if(out.length>FOREST_POLICY.maxPerCell)throw Error('Forest budget exceeded');return out;
}

// Bounded, visual-only blades on the same triangles as the near terrain.
// Preserve the existing grass instance pool and leave the collision layer alone.
export function planHighwayVerge(course,patch,blockedByRoad){
  if(course.generatorVersion!==ROAD_V3_VERSION||course.freightTerminal)return [];
  const roads=patch.roads.filter(r=>r.modular&&r.surface==='paved'&&r.laneCount===5);
  if(!roads.length)return [];
  const out=[],bounds=patch.bounds;
  for(let i=0;i<96;i++){
    const {a,b,width,id}=roads[i%roads.length];
    const random=key=>unit(course.seed,id+':verge:'+i+':'+key);
    const t=random('t'),offset=(random('side')<.5?-1:1)*(width*.7+1.35+random('d')**2*6);
    const x=mix(a.x,b.x,t)+a.nx*offset,z=mix(a.z,b.z,t)+a.nz*offset;
    if(!Number.isFinite(x+z)||x<bounds.minX||x>=bounds.maxX||z<bounds.minZ||z>=bounds.maxZ)continue;
    if(blockedByRoad(x,z,1)||course.depots.some(d=>Math.hypot(x-d.x,z-d.z)<60))continue;
    const r=locate(course.seed,x,z);
    if(random('cover')>Math.min(1,.04+value(r,'vegetation.grassCover')+.24*value(r,'detail.weeds')+.12*value(r,'vegetation.understory')))continue;
    const contact=sampleTerrainTriangle(patch,x,z);
    if(!contact)continue;
    const size=.75+random('size');
    out.push({id:patch.cellId+':verge:'+i,position:[x,contact.height-.04,z],
      scale:[size,(.25+.38*random('height'))*(.55+value(r,'vegetation.grassHeight')),size],rotation:random('angle')*Math.PI*2});
  }
  return out;
}
