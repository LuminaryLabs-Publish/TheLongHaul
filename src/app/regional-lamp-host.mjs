import {lampParts} from '../game/interstate-lamp.mjs';
let shared;
export function addRegionalLamps(THREE,entry){
 const lamps=entry.patch.lamps;
 if(!lamps?.length)return;
 if(!shared){
  shared=Object.entries(lampParts).map(([role,data])=>{
   const geometry=new THREE.BufferGeometry();
   geometry.setAttribute('position',new THREE.Float32BufferAttribute(data,3));
   geometry.computeVertexNormals();
   const material=role==='lens'?new THREE.MeshBasicMaterial({color:0xffdc94}):
     new THREE.MeshStandardMaterial({color:0x525765,metalness:.48,roughness:.48});
   return {geometry,material};
  });
 }
 const matrix=new THREE.Matrix4();
 for(const {geometry,material} of shared){
  const batch=new THREE.InstancedMesh(geometry,material,lamps.length);
  lamps.forEach(({x,y,z},i)=>batch.setMatrixAt(i,matrix.makeTranslation(x,y,z)));
  batch.name='Regional highway lighting';
  entry.group.add(batch);
  (entry.owned.instances??=[]).push(batch);
 }
}
