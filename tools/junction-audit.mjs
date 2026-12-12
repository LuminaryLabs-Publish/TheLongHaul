// Check real ribbon triangles. Equal centerline heights alone cannot prove overlap.
import {roadRibbonData} from '../src/game/road-surface.mjs';
const cross=(a,b,p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
const area=poly=>Math.abs(poly.reduce((sum,p,i)=>sum+cross(poly[0],p,poly[(i+1)%poly.length]),0))*.5;

function intersect(poly,distance){
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=distance(a),db=distance(b);
    if(da>=0)out.push(a);
    if((da>=0)!==(db>=0)){
      const t=da/(da-db);
      out.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,y:a.y+(b.y-a.y)*t});
    }
  }
  return out;
}

export function overlap(a,b,tolerance=.001){
  const det=cross(...b);
  if(Math.abs(det)<1e-9||area(a)<1e-9)return null;
  let poly=a;
  for(let i=0;i<3;i++)poly=intersect(poly,p=>Math.sign(det)*cross(b[i],b[(i+1)%3],p));
  if(area(poly)<1e-6)return null;
  const gap=p=>p.y-(cross(b[1],b[2],p)*b[0].y+cross(b[2],b[0],p)*b[1].y+cross(b[0],b[1],p)*b[2].y)/det;
  const gaps=poly.map(gap);
  const near=intersect(intersect(poly,p=>tolerance-gap(p)),p=>tolerance+gap(p));
  return {projected:area(poly),near:area(near),crosses:Math.min(...gaps)<-tolerance&&Math.max(...gaps)>tolerance};
}

function triangles(edge,point){
  const out=[];
  for(let i=1;i<edge.samples.length;i++){
    const a=edge.samples[i-1],b=edge.samples[i];
    if(a.structure==='bridge'&&b.structure==='bridge')continue;
    const r=Math.max(a.width,b.width)/2+2;
    if(point.x<Math.min(a.x,b.x)-r||point.x>Math.max(a.x,b.x)+r||
       point.z<Math.min(a.z,b.z)-r||point.z>Math.max(a.z,b.z)+r)continue;
    const {positions,indices}=roadRibbonData([{a,b}]);
    const vertices=indices.map(j=>({x:positions[j*3],y:positions[j*3+1],z:positions[j*3+2]}));
    out.push(vertices.slice(0,3),vertices.slice(3));
  }
  return out;
}

export function auditPair(course,point,ids){
  const [left,right]=ids.map(id=>triangles(course.edges.find(e=>e.id===id),point));
  let projected=0,near=0,crossings=0;
  for(const a of left)for(const b of right){
    const result=overlap(a,b);
    if(!result)continue;
    projected+=result.projected;
    near+=result.near;
    if(result.crosses)crossings++;
  }
  return {edgeIds:ids,x:point.x,z:point.z,projectedPairAreaM2:+projected.toFixed(5),
    within1mmPairAreaM2:+near.toFixed(5),crossingTrianglePairs:crossings};
}
