// Snapshot actual game meshes and instance transforms. No simulation step.
import * as THREE from '../../vendor/three.module.js';
import {createHeroTruckMesh} from '../../src/game/hero-truck-authoring.mjs';
const colors={truckRed:0xea5937,truckCream:0xffdda0,truckDark:0x293a49,
  wood:0xa67b47,crate:0xd89c58,crateDark:0x765133};
const materials=Object.fromEntries(Object.entries(colors).map(([id,color])=>
  [id,new THREE.MeshToonMaterial({color})]));
const rig=createHeroTruckMesh({THREE,materials,createTruckGrounding:()=>null});
rig.root.updateMatrixWorld(true);
const meshes=[],parts=[],ids=new Map();
rig.root.traverseVisible(o=>{
  if(!o.isMesh)return;
  const geo=o.geometry,key=geo.uuid+o.material.uuid;
  if(!ids.has(key)){
    ids.set(key,meshes.length);
    meshes.push({positions:Array.from(geo.attributes.position.array),
      indices:geo.index?Array.from(geo.index.array):null,color:o.material.color.toArray()});
  }
  for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
    const world=o.matrixWorld.clone();
    if(o.isInstancedMesh){
      const local=new THREE.Matrix4();
      o.getMatrixAt(i,local);world.multiply(local);
    }
    parts.push({name:o.name,mesh:ids.get(key),matrix:world.elements});
  }
});
const wheels=rig.wheels.map(w=>({name:w.name,center:w.getWorldPosition(new THREE.Vector3()).toArray()}));
process.stdout.write(JSON.stringify({meshes,parts,wheels}));
