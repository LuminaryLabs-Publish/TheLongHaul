/* Product presentation leaf for World-owned forest placements. Real authored
 * alpha-mask GLBs, five LODs, fixed bounded instancing; no Core mutation. */
(()=>{'use strict';
 const base=new URL('../../assets/trees/forest/',document.currentScript.src),root=new THREE.Group(),batches=new Map(),previous=new Map(),dummy=new THREE.Object3D();root.name='LH_STREAMED_FOREST';
 const state={status:'loading',ready:false,population:0,visible:0,triangles:0,batches:0,levels:[0,0,0,0,0],cells:0,errors:[],workers:0};
 const exposed=window.LongHaulForest={ready:false,getState:()=>({...state,levels:[...state.levels],errors:[...state.errors]})};
 const tint=new THREE.Color();
 const cap=[512,1500,3500,9000,20000],previousBatches=new Map();
 async function load(){const staged=[];try{
  for(const species of FOREST_SPECIES){const parsed=await Promise.all(Array.from({length:5},async(_,lod)=>{const response=await fetch(new URL(`${species.id}_LOD${lod}.glb`,base));if(!response.ok)throw Error('Forest asset HTTP '+response.status);return parsePrebuiltTreeGlb(await response.arrayBuffer())}));
   const models=[];for(let lod=0;lod<5;lod++){const model=await createPrebuiltTreeMeshes(THREE,parsed[lod],lod===1||lod===2?models[0].materials:lod===4?models[3].materials:null);models.push(model);staged.push(model);if(lod&&model.triangles>=models[lod-1].triangles)throw Error('Nondecreasing forest LOD');
    // The atlas already contains the original hero's lit silhouette; prevent
    // double-lighting far baked views. Opaque alpha test + depth remains enabled.
    for(const part of model.parts){let mat=part.material;
     if(lod>=3&&mat.alphaTest>0){mat=new THREE.MeshBasicMaterial({map:mat.map,alphaTest:.43,side:THREE.DoubleSide,transparent:false,depthWrite:true});mat.userData.noCelShading=true;staged.push({extraMaterial:mat});}
     const mesh=new THREE.InstancedMesh(part.geometry,mat,cap[lod]);mesh.name=`LH_FOREST_${species.id}_LOD${lod}_${part.role}`;mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=lod<=2;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.userData.prebuiltTrees=true;root.add(mesh);part.forestMesh=mesh;}
    batches.set(`${species.id}:${lod}`,model);}
  }
  cellRoot.add(root);state.ready=exposed.ready=true;state.status='ready';return true;
 }catch(e){state.errors.push(String(e));state.status='fallback';for(const m of root.children)m.dispose?.();root.clear();for(const m of staged){m.extraMaterial?.dispose?.();for(const g of m.geometries??[])g.dispose?.();for(const mat of m.materials??[]){mat.map?.dispose?.();mat.dispose?.()}}batches.clear();return false;}}
 exposed.readyPromise=load();
 let last=-Infinity,priorSeed=null;
 function rebuild(t){if(!state.ready||!course||!String(course.seed).startsWith('haul-procedural-safe-')||!(typeof worldPresentationActive==='function'?worldPresentationActive():currentScene()==='driving')){for(const m of root.children)m.count=0;state.population=state.visible=state.triangles=0;state.levels=[0,0,0,0,0];return;}
  if(priorSeed!==course.seed){previous.clear();previousBatches.clear();priorSeed=course.seed;}if(root.parent!==cellRoot)cellRoot.add(root);
  const truck=(typeof worldObserver==='function'?worldObserver():readTruck()).position,quality=settings.quality!==false;const thresholds=quality?FOREST_POLICY.distances:FOREST_POLICY.lowDistances;const buckets=new Map([...batches.keys()].map(k=>[k,[]]));const live=new Set();let population=0,cells=0,triangles=0,visible=0;const levels=[0,0,0,0,0];
  const candidates=[];const observer=camera.position;const fwd=camera.getWorldDirection(new THREE.Vector3());
  for(const e of cellHosts.values()){const trees=e.patch?.forestTrees??[];if(!trees.length)continue;cells++;population+=trees.length;for(const tree of trees){if(live.has(tree.id))continue;live.add(tree.id);
   // Keep the authored roadside corridor clear even when adjacent patches
   // update or are regenerated. The worker already rejected road/depots.
   const dx=tree.x-truck.x,dz=tree.z-truck.z,d2=dx*dx+dz*dz;if(d2>thresholds[4]*thresholds[4])continue;const d=Math.sqrt(d2);
   const tx=tree.x-observer.x,tz=tree.z-observer.z,cd=Math.hypot(tx,tz);if(cd>80&&(tx*fwd.x+tz*fwd.z)<cd*.25)continue;
   let lod=forestLod(d,quality,previous.get(tree.id));candidates.push({tree,d,lod});}}
  candidates.sort((a,b)=>a.d-b.d||a.tree.id.localeCompare(b.tree.id));
  for(const {tree,lod} of candidates.slice(0,FOREST_POLICY.maxPopulation)){const group=buckets.get(`${tree.species}:${lod}`);if(!group||group.length>=cap[lod])continue;group.push(tree);previous.set(tree.id,lod);levels[lod]++;visible++;}
  for(const id of previous.keys())if(!live.has(id))previous.delete(id);
  let drawBatches=0;for(const [key,model] of batches){const list=buckets.get(key),[species,level]=key.split(':'),lod=Number(level),height=FOREST_SPECIES.find(x=>x.id===species).height;triangles+=model.triangles*list.length;
   const lastBatch=previousBatches.get(key),billboardMoved=lod===4&&
     (!lastBatch||lastBatch.x!==observer.x||lastBatch.z!==observer.z);
   const dirty=[];
   for(let i=0;i<list.length;i++){
     const tree=list[i],old=lastBatch?.list[i];
     if(!billboardMoved&&old&&old.id===tree.id&&old.x===tree.x&&old.y===tree.y&&old.z===tree.z&&
       old.height===tree.height&&old.width===tree.width&&old.rotation===tree.rotation)continue;
     dirty.push(i);
   }
   // Bark, branches and leaves share the same placement and billboard yaw.
   for(const i of dirty){
     const tree=list[i],s=tree.height/height;
     dummy.position.set(tree.x,tree.y,tree.z);
     dummy.rotation.set(0,lod===4?Math.atan2(observer.x-tree.x,observer.z-tree.z):tree.rotation,0);
     dummy.scale.set(s*tree.width,s,s*tree.width);
     dummy.updateMatrix();
     // Stable across LOD transitions and batch reordering.
     const grove=Math.sin(tree.x*.024+tree.z*.019)*.5+.5;
     const leaf=Math.sin(tree.rotation*31.2+tree.height)*.5+.5;
     const fall=tree.species==='oak'?Math.max(tree.autumn??0,globalThis.LongHaulEnvironment?.chosen.season==='autumn'?1:0):0;
     tint.setRGB(.74+.43*grove+.11*leaf,.85+.2*leaf+.08*grove,1.03-.29*grove);
     if(fall){tint.r*=1+fall*(.68+leaf*.86);tint.g*=1-.38*fall;tint.b*=1-.59*fall;}
     if(course.seed.startsWith('haul-procedural-safe-pass1-')){
       tint.multiplyScalar(.67+.27*grove);
       tint.b*=1.18;
     }
     for(const part of model.parts){
       part.forestMesh.setMatrixAt(i,dummy.matrix);
       part.forestMesh.setColorAt(i,tint);
     }
   }
   for(const part of model.parts){
     const mesh=part.forestMesh;mesh.count=list.length;if(list.length)drawBatches++;
     if(dirty.length){
       // BufferAttribute ranges accumulate safely if an upload is deferred.
       mesh.instanceMatrix.addUpdateRange(dirty[0]*16,(dirty.at(-1)-dirty[0]+1)*16);
       mesh.instanceMatrix.needsUpdate=true;
       mesh.instanceColor.addUpdateRange(dirty[0]*3,(dirty.at(-1)-dirty[0]+1)*3);
       mesh.instanceColor.needsUpdate=true;
     }
   }
   if(list.length)previousBatches.set(key,{list,x:observer.x,z:observer.z});
   else previousBatches.delete(key);
  }
  Object.assign(state,{status:'active',population,visible,triangles,batches:drawBatches,levels,cells,workers:patchClient?.getState?.().workers??0});
 }
 const original=updateCloudLayers;updateCloudLayers=function forestFrame(s,t){const r=original(s,t);if(t<last||t-last>=400){last=t;try{rebuild(t)}catch(e){if(state.errors.length<8)state.errors.push(String(e));state.status='degraded';for(const m of root.children)m.count=0;}}return r};
 const clear=clearWorld;clearWorld=function forestClear(...args){previous.clear();previousBatches.clear();last=-Infinity;for(const m of root.children)m.count=0;state.population=state.visible=state.triangles=0;state.levels=[0,0,0,0,0];return clear(...args)};
})();
