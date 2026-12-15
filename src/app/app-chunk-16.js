    const nearTerrainBounds={value:new THREE.Vector4(-160,-160,160,160)};
    const _lhUnifiedHorizonMaterial=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.FrontSide,depthWrite:true,depthTest:true,transparent:false});
    _lhUnifiedHorizonMaterial.onBeforeCompile=shader=>{shader.uniforms.nearTerrainBounds=nearTerrainBounds;shader.vertexShader='varying vec2 longHaulXZ;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nlongHaulXZ=(modelMatrix*vec4(transformed,1.0)).xz;');shader.fragmentShader='uniform vec4 nearTerrainBounds;varying vec2 longHaulXZ;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(longHaulXZ.x>=nearTerrainBounds.x&&longHaulXZ.y>=nearTerrainBounds.y&&longHaulXZ.x<=nearTerrainBounds.z&&longHaulXZ.y<=nearTerrainBounds.w)discard;')};
    function updateNearTerrainBounds(){
      // When the observer crosses a corner, the previous square may still
      // be resident on one side while the opposite frontier is being built.
      // Keep the largest complete rectangle containing the observer, so a
      // single missing frontier cell cannot expose the horizon on the road.
      const {position}=worldObserver(),cx=Math.floor(position.x/CELL_SIZE),cz=Math.floor(position.z/CELL_SIZE);
      const limit=settings.quality?4:3;
      const rows=[];
      for(let dz=-limit;dz<=limit;dz++){
        const has=dx=>cellHosts.has(cellFromCoordinates(cx+dx,cz+dz).id);
        if(!has(0)){rows.push(null);continue}
        let left=0,right=0;
        while(left>-limit&&has(left-1))left--;
        while(right<limit&&has(right+1))right++;
        rows.push({left,right});
      }
      let best=0;
      nearTerrainBounds.value.set(0,0,0,0);
      for(let start=limit;start>=0&&rows[start];start--){
        let left=-limit,right=limit;
        for(let end=start;end<rows.length&&rows[end];end++){
          left=Math.max(left,rows[end].left);right=Math.min(right,rows[end].right);
          const area=(right-left+1)*(end-start+1);
          if(end<limit||area<=best)continue;
          best=area;
          nearTerrainBounds.value.set((cx+left)*CELL_SIZE,(cz+start-limit)*CELL_SIZE,
            (cx+right+1)*CELL_SIZE,(cz+end-limit+1)*CELL_SIZE);
        }
      }
    }
    buildHorizonPatch=function(cell,focus){const profile=engine.n.longHaulWorldProfile.getState(),policy=engine.n.longHaulHorizonLodPolicy.describeLevel(cell.lod),segments=Math.max(3,Math.min(8,policy.terrainResolution||5)),bounds=cell.bounds,width=bounds.maxX-bounds.minX,depth=bounds.maxZ-bounds.minZ,positions=[],colors=[],baseHeights=[],settlements=[],forestMasses=[],seed=course?.seed||profile.worldSeed,sectors=new Map();const sectorAt=(x,z)=>{const key=x+":"+z;let sector=sectors.get(key);if(!sector){sector=generateMacroSector(profile,x,z,seed);sectors.set(key,sector)}return sector};for(let iz=0;iz<=segments;iz++)for(let ix=0;ix<=segments;ix++){const x=bounds.minX+ix/segments*width,z=bounds.minZ+iz/segments*depth;const base=terrainHeight(course,x,z);const sector=sectorAt(Math.floor(x/profile.macroSectorSize),Math.floor(z/profile.macroSectorSize)),distance=Math.hypot(x-focus.x,z-focus.z),y=base-horizonDrop(distance,profile);positions.push(x,y,z);baseHeights.push(base);colors.push(..._lhColorAt(x,z,base,seed,sector.forestDensity))}const step=Math.max(1,2**Math.max(0,(cell.lod||0)-2)),minSX=Math.floor(bounds.minX/profile.macroSectorSize),maxSX=Math.floor((bounds.maxX-1)/profile.macroSectorSize),minSZ=Math.floor(bounds.minZ/profile.macroSectorSize),maxSZ=Math.floor((bounds.maxZ-1)/profile.macroSectorSize);for(let sz=minSZ;sz<=maxSZ;sz+=step)for(let sx=minSX;sx<=maxSX;sx+=step){const sector=sectorAt(sx,sz);if(policy.settlementMode!=="none")settlements.push(...sector.settlements);if(policy.forestMode!=="none"&&sector.forestDensity>.34){const count=policy.forestMode==="cluster-instances"?4:policy.forestMode==="canopy-clumps"?3:2;for(let i=0;i<count;i++){const u=(hashText(`${sector.id}:forest:${i}:x`)&0xffff)/0xffff,v=(hashText(`${sector.id}:forest:${i}:z`)&0xffff)/0xffff;forestMasses.push({id:`${sector.id}:forest:${i}`,x:sector.bounds.minX+profile.macroSectorSize*(.16+u*.68),z:sector.bounds.minZ+profile.macroSectorSize*(.16+v*.68),scale:10+sector.forestDensity*18+(i%2)*5})}}}return{cellId:cell.id,level:cell.level,lod:cell.lod,bounds,segments,positions,baseHeights,colors,roads:[],settlements,forestMasses,focus:clone(focus)}};
    _lhBuildHorizonGeometry=function(patch){const positions=[...patch.positions],colors=[...patch.colors],indices=[],segments=patch.segments,nearRadius=CELL_SIZE*(settings.quality?3.8:2.8),fadeRadius=nearRadius+CELL_SIZE*.9,vertex=(x,z)=>z*(segments+1)+x;for(let z=0;z<segments;z++)for(let x=0;x<segments;x++){const a=vertex(x,z),b=vertex(x+1,z),c=vertex(x,z+1),d=vertex(x+1,z+1),cx=(positions[a*3]+positions[b*3]+positions[c*3]+positions[d*3])*.25,cz=(positions[a*3+2]+positions[b*3+2]+positions[c*3+2]+positions[d*3+2])*.25,distance=Math.hypot(cx-patch.focus.x,cz-patch.focus.z);indices.push(a,c,b,b,c,d);if(distance<fadeRadius){const factor=clamp((distance-nearRadius)/(fadeRadius-nearRadius),0,1);for(const index of [a,b,c,d]){colors[index*3]*=.82+.18*factor;colors[index*3+1]*=.82+.18*factor;colors[index*3+2]*=.82+.18*factor}}}const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();return geometry};
    realizeHorizonCell=function(patch){const geometry=_lhBuildHorizonGeometry(patch),group=new THREE.Group(),terrain=new THREE.Mesh(geometry,_lhUnifiedHorizonMaterial);terrain.receiveShadow=false;terrain.renderOrder=-5;group.add(terrain);for(const mass of patch.forestMasses??[]){const distance=Math.hypot(mass.x-patch.focus.x,mass.z-patch.focus.z);if(distance<CELL_SIZE*(ACTIVE_RADIUS+2.1)||distance>1250)continue;const base=terrainHeight(course,mass.x,mass.z)-horizonDrop(distance,engine.n.longHaulWorldProfile.getState());for(let i=0;i<3;i++){const tree=mesh(geometries.cone,_lhHorizonForestMaterial,{x:mass.x+(i-1)*mass.scale*.42,y:base+mass.scale*.42,z:mass.z+((i%2)-.5)*mass.scale*.36},{x:mass.scale*.34,y:mass.scale*.84,z:mass.scale*.34});group.add(tree)}}for(const town of patch.settlements??[]){const distance=Math.hypot(town.x-patch.focus.x,town.z-patch.focus.z);if(distance<CELL_SIZE*(ACTIVE_RADIUS+2.1)||distance>1250)continue;const base=terrainHeight(course,town.x,town.z)-horizonDrop(distance,engine.n.longHaulWorldProfile.getState());for(let i=0;i<4;i++){const block=mesh(geometries.box,_lhHorizonTownMaterial,{x:town.x+(i%2)*8-4,y:base+3+(i%3),z:town.z+Math.floor(i/2)*8-4},{x:7,y:6+(i%3)*2,z:7});group.add(block)}}horizonRoot.add(group);horizonHosts.set(patch.cellId,{group,geometry,patch})};
    releaseHorizonCell=function(id){const entry=horizonHosts.get(id);if(!entry)return;entry.group.parent?.remove(entry.group);entry.geometry?.dispose();horizonHosts.delete(id)};
