import data from './road-kit-data.mjs';
// Geometry and paint are immutable, shared across streamed cells and successive runs.
const kits=new WeakMap();
export function roadKit(THREE,kind){
 let cache=kits.get(THREE);
 if(!cache){cache=new Map();kits.set(THREE,cache)}
 if(!cache.has(kind)){
  const group=new THREE.Group(); group.name='Haul_'+kind;
  for(const [color,roughness,metalness,vertices] of data[kind]){
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
   geometry.computeVertexNormals();geometry.computeBoundingSphere();
   const paint=new THREE.MeshStandardMaterial({color,roughness,metalness,
    emissive:color===0xffaa27?0xff7f0b:color,emissiveIntensity:color===0xffaa27?.5:.13});
   const part=new THREE.Mesh(geometry,paint);
   part.receiveShadow=true;group.add(part);
  }
  cache.set(kind,group);
 }
 return cache.get(kind).clone();
}
