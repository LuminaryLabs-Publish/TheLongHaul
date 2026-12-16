// Dry friction, steering lock multiplier and coasting resistance (m/s²).
export const surfaces={
 paved:[1,1,.48],paint:[.96,1,.48],shoulder:[.92,1,.72],gravel:[.82,1,1.1],
 dirt:[.78,1,1.25],grass:[.75,.95,1.45],rock:[.84,.95,1.8],sand:[.65,.9,2.3],
 snow:[.58,.9,1.55],mud:[.55,.85,3],ice:[.32,.75,.25]
};
export function terrainMaterial(settings={},wet=0,slope=1){
 if(slope<.83||settings['ground.scree']>.65)return 'rock';
 if(settings['ground.snow']>.45||settings['weather.frost']>.72)return wet>.6?'ice':'snow';
 if(settings['ground.sand']>.49||settings['terrain.dunes']>.6)return 'sand';
 if(settings['ground.mud']>.55||wet>.75&&settings['ground.moisture']>.45)return 'mud';
 if(settings['geology.gravel']>.55)return 'gravel';
 return settings['ground.soil']>Math.max(.42,settings['ground.grass'])?'dirt':'grass';
}
export function roadContact(road,onDeck,height,terrain){
 const edge=road?.edge;
 const half=(road?.width??edge?.width??0)/2;
 const gap=(road?.distance??Infinity)-half;
 const shoulder=!onDeck&&gap>=-.25&&gap<=(edge?.shoulderWidth??half*.36)&&Math.abs((road?.y??height)-height)<1.3;
 const surface=onDeck?'road':shoulder?'shoulder':'off-road';
 let material=onDeck?(edge?.surface||'paved'):shoulder?'shoulder':terrain;
 if(onDeck&&material==='paved'){
   const a=edge.samples?.[road.segmentIndex],b=edge.samples?.[road.segmentIndex+1];
   const distance=Math.abs(road.lateral??road.distance);
   const stripe=Math.floor(((a?.progress??0)+.01)/10)%2===0;
   const five=edge.laneCount===5,lane=edge.laneWidth||3.4;
   const factor=(a?.laneFactor??5)*(1-road.t||0)+(b?.laneFactor??5)*(road.t||0);
   const outer=five?factor*lane*.5:half*.86;
   const dashed=five?Math.min(Math.abs(distance-lane*.5),factor>3?Math.abs(distance-lane*1.5):Infinity):distance;
   if(Math.abs(distance-outer)<.085||stripe&&dashed<(five?.102:.136))material='paint';
 }
 const [grip]=surfaces[material]??surfaces.paved;
 return {surface,material,grip,road,height,gap};
}
export function steeringLimit(speed){
 const mph=Math.abs(speed)/.44704;
 const a=[10,20,40,60,80,100],b=[38,32,24,17,13,10];
 for(let i=1;i<a.length;i++)if(mph<=a[i])return (b[i-1]+(b[i]-b[i-1])*Math.max(0,(mph-a[i-1])/(a[i]-a[i-1])))*Math.PI/180;
 return Math.PI/18;
}
export function previewDistance(speed){return Math.min(42,Math.max(3,Math.abs(speed)*.62))}
export function clearPath(p,other,vx=0,vz=0){
 if(!other||Math.abs(other.y-p.y)>5)return true;
 const dx=other.x-p.x,dz=other.z-p.z;
 const t=Math.max(0,Math.min(1.6,-(dx*vx+dz*vz)/(vx*vx+vz*vz||1)));
 return Math.hypot(dx+t*vx,dz+t*vz)>5.5;
}
export function gesture(){
 let elapsed=0,used=false;
 return (down,edge,dt)=>{
   if(edge&&!used)elapsed=0;
   if(!down){
     const tap=!used&&(elapsed>0||edge);
     elapsed=0;used=false;return tap?'tap':'';
   }
   elapsed+=dt;
   if(!used&&elapsed>=1-1e-8){used=true;return 'hold'}
   return '';
 };
}
