// Trim only shared ground within a millimeter of the selected owner.
// Inputs are unmodified triangle ribbons. Keep UVs on the original plane.
const cross=(a,b,p)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
const area=poly=>Math.abs(poly.reduce((sum,p,i)=>sum+cross(poly[0],p,poly[(i+1)%poly.length]),0))*.5;

function split(poly,dist){
  const inside=[],outside=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=dist(a),db=dist(b);
    (da>=0?inside:outside).push(a);
    if((da>=0)!==(db>=0)){
      const t=da/(da-db);
      const p={};
      for(const key of ['x','y','z','u','v'])p[key]=a[key]+(b[key]-a[key])*t;
      inside.push(p);outside.push(p);
    }
  }
  return [inside,outside];
}

export function trimSharedGround(triangle,owner,tolerance=.001){
  const det=cross(...owner);
  if(Math.abs(det)<1e-9)return [triangle];
  const [a,b,c]=owner;
  const gap=p=>p.y-(cross(b,c,p)*a.y+cross(c,a,p)*b.y+cross(a,b,p)*c.y)/det;
  const planes=owner.map((q,i)=>p=>Math.sign(det)*cross(q,owner[(i+1)%3],p));
  planes.push(p=>tolerance-gap(p),p=>tolerance+gap(p));
  let remainder=triangle;
  const pieces=[];
  for(const plane of planes){
    const [inside,outside]=split(remainder,plane);
    if(area(inside)<1e-8)return [triangle];
    if(area(outside)>1e-10)pieces.push(outside);
    remainder=inside;
  }
  const triangles=[];
  for(const polygon of pieces)for(let i=1;i<polygon.length-1;i++){
    if(Math.abs(cross(polygon[0],polygon[i],polygon[i+1]))>1e-10)
      triangles.push([polygon[0],polygon[i],polygon[i+1]]);
  }
  return triangles;
}

// Candidate geometry only. Both branches must be in this batch so eviction
// cannot remove a supporting polygon from a neighboring cell.
export function trimLoadingJunctions(raw,roads){
  if(!roads.some(s=>s.type==='loading-shortcut'))return raw;
  const {positions,indices,uvs}=raw;
  const bounds=roads.map((s,i)=>{
    const xs=[],zs=[];
    for(let k=4*i;k<4*i+4;k++){xs.push(positions[k*3]);zs.push(positions[k*3+2]);}
    return {x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs),
      ground:s.a.structure!=='bridge'&&s.b.structure!=='bridge'};
  });
  const face=start=>indices.slice(start,start+3).map(i=>({i,x:positions[3*i],y:positions[3*i+1],
    z:positions[3*i+2],u:uvs[2*i],v:uvs[2*i+1]}));
  const next=[];
  const emit=p=>{
    if(p.i===undefined){
      p.i=positions.length/3;
      positions.push(p.x,p.y,p.z);uvs.push(p.u,p.v);
    }
    next.push(p.i);
  };
  const main=roads.map((s,i)=>s.type==='endless-highway'&&bounds[i].ground?i:-1).filter(i=>i>=0);
  for(let i=0;i<roads.length;i++){
    const a=bounds[i];
    if(roads[i].type!=='loading-shortcut'||!a.ground){
      next.push(...indices.slice(6*i,6*i+6));
      continue;
    }
    let faces=[face(6*i),face(6*i+3)];
    for(const j of main){
      const b=bounds[j];
      if(b.x1<=a.x0||b.x0>=a.x1||b.z1<=a.z0||b.z0>=a.z1)continue;
      for(const owner of [face(6*j),face(6*j+3)]){
        faces=faces.flatMap(t=>trimSharedGround(t,owner));
      }
    }
    for(const t of faces)t.forEach(emit);
  }
  return {positions,indices:next,uvs};
}

// Each cell can see the other deck through the course index even when the two
// meshes have different streaming owners. Only cut the visual shoulder.
export function shoulderProjection(raw,roads,nearby){
  const {positions,uvs,indices}=raw;
  const owners=[];
  const ground=({a,b})=>a.structure!=='bridge'&&b.structure!=='bridge';
  for(const {a,b,edge} of nearby){
    if(!ground({a,b})||!['endless-highway','loading-shortcut'].includes(edge.type))continue;
    const points=[a,b].flatMap(p=>[-1,1].map(side=>{
      const d=p.width*.5*side;
      return {x:p.x+d*p.nx,y:p.y+d*p.bank,z:p.z+d*p.nz};
    }));
    if(points.some(p=>!Number.isFinite(p.x+p.y+p.z)))continue;
    const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
    owners.push({type:edge.type,minX:Math.min(...xs),maxX:Math.max(...xs),
      minZ:Math.min(...zs),maxZ:Math.max(...zs),points});
  }
  const output={positions:positions.slice(),uvs:uvs.slice(),indices:[]};
  for(let k=0;k<indices.length;k+=3){
    const ids=indices.slice(k,k+3),road=roads[Math.floor(ids[0]/4)];
    if(!ground(road)||!['endless-highway','loading-shortcut'].includes(road.type)){
      output.indices.push(...ids);continue;
    }
    const face=ids.map(i=>({i,x:positions[i*3],y:positions[i*3+1],z:positions[i*3+2],u:uvs[i*2],v:uvs[i*2+1]}));
    const xs=face.map(p=>p.x),zs=face.map(p=>p.z);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs);
    let faces=[face];
    for(const owner of owners){
      if(owner.type===road.type||owner.maxX<=left||owner.minX>=right||owner.maxZ<=top||owner.minZ>=bottom)continue;
      const [a,b,c,d]=owner.points;
      for(const deck of [[a,c,b],[b,c,d]])faces=faces.flatMap(t=>trimSharedGround(t,deck,2));
      if(!faces.length)break;
    }
    for(const triangle of faces)for(const p of triangle){
      if(p.i===undefined){
        p.i=output.positions.length/3;
        output.positions.push(p.x,p.y,p.z);output.uvs.push(p.u,p.v);
      }
      output.indices.push(p.i);
    }
  }
  return output;
}
