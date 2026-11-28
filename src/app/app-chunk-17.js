    const _lhAsphaltMaterial=new THREE.MeshStandardMaterial({color:0x3f4548,roughness:.9,metalness:.02});
    const _lhGravelMaterial=new THREE.MeshStandardMaterial({color:0x8c8375,roughness:1});
    const _lhDirtMaterial=new THREE.MeshStandardMaterial({color:0x73533c,roughness:1});
    const _lhPavedShoulderMaterial=new THREE.MeshStandardMaterial({color:0x77766f,roughness:1});
    const _lhGravelShoulderMaterial=new THREE.MeshStandardMaterial({color:0x796f61,roughness:1});
    const _lhDirtShoulderMaterial=new THREE.MeshStandardMaterial({color:0x806048,roughness:1});
    const _lhWhiteLineMaterial=new THREE.MeshStandardMaterial({color:0xf3eee0,roughness:.72});
    const _lhYellowLineMaterial=new THREE.MeshStandardMaterial({color:0xe6b747,roughness:.72});
    const _lhMarkerMaterial=new THREE.MeshStandardMaterial({color:0xf0eee6,roughness:.8});
    const _lhMarkerReflectorMaterial=new THREE.MeshStandardMaterial({color:0xe7a93e,emissive:0x7a3d08,emissiveIntensity:.55});
    const _lhRoundaboutIslandMaterial=new THREE.MeshStandardMaterial({color:0x52743b,roughness:1});
    const _lhRoundaboutCurbMaterial=new THREE.MeshStandardMaterial({color:0xaaa99f,roughness:.92});

    signTexture=function(title,subtitle,color,arrow="↑"){const canvas=document.createElement("canvas");canvas.width=768;canvas.height=384;const ctx=canvas.getContext("2d");ctx.fillStyle="#1f422d";ctx.fillRect(0,0,768,384);ctx.strokeStyle="#f3eee0";ctx.lineWidth=16;ctx.strokeRect(16,16,736,352);ctx.fillStyle="#f7f4e8";ctx.font="900 70px system-ui";ctx.textAlign="center";ctx.fillText(String(title).toUpperCase().slice(0,20),384,116);ctx.fillStyle=color||"#e6b747";ctx.font="800 34px system-ui";ctx.fillText(String(subtitle).toUpperCase().slice(0,40),384,190);ctx.fillStyle="#f7f4e8";ctx.font="900 92px system-ui";ctx.fillText(arrow,384,306);ctx.font="700 23px system-ui";ctx.fillText("FREIGHT ROUTE",384,350);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return texture};
    createSign=function(sign,owned){const group=new THREE.Group();group.position.set(sign.x,terrainHeight(course,sign.x,sign.z),sign.z);group.rotation.y=sign.heading;for(const x of [-2.25,2.25])group.add(mesh(geometries.box,materials.trunk,{x,y:2.6,z:-.12},{x:.22,y:5.2,z:.22}));const texture=signTexture(sign.title,sign.subtitle,sign.color,sign.arrow);owned.textures.push(texture);const faceMaterial=new THREE.MeshBasicMaterial({map:texture,side:THREE.FrontSide});owned.materials.push(faceMaterial);const back=mesh(geometries.box,materials.truckDark,{y:5.4,z:-.1},{x:8.8,y:4.4,z:.22});group.add(back);const board=new THREE.Mesh(geometries.plane,faceMaterial);board.position.set(0,5.4,.03);board.scale.set(8.6,4.3,1);group.add(board);return group};

    surfaceAt=function(position){if(!course)return{surface:"off-road",grip:.38,road:null,height:0};const road=nearestRoad(course,position),deckContact=course?.generatorVersion===ROAD_V3_VERSION?roadV3GroundContact(course,position):null,onRoad=Boolean(road&&road.distance<=road.edge.width*.55+1.4&&(course?.generatorVersion!==ROAD_V3_VERSION||deckContact)),height=onRoad&&deckContact?deckContact.height:terrainHeight(course,position.x,position.z),shoulder=Boolean(road&&!onRoad&&road.distance<=road.edge.width*.85+5),roadSurface=road?.edge?.surface??(road?.edge?.type==="rough-shortcut"?"dirt":"paved");const roadGrip=roadSurface==="paved"?(road?.edge?.roadClass==="paved-highway"?1.06:1):roadSurface==="gravel"?.8:.64;return{surface:onRoad?"road":shoulder?"shoulder":"off-road",grip:onRoad?roadGrip:shoulder?.58:.36,road,height,material:roadSurface,cellId:null}};

    function _lhRoadMesh(group,owned,roads,roadMaterial,shoulderMaterial){if(!roads.length)return;const shoulderGeometry=ribbonGeometry(roads,1.36,.055),roadGeometry=ribbonGeometry(roads,1,.12);owned.geometries.push(shoulderGeometry,roadGeometry);group.userData.driveSurface??=[];group.userData.driveSurface.push(...indexDriveSurface(shoulderGeometry),...indexDriveSurface(roadGeometry));const shoulder=new THREE.Mesh(shoulderGeometry,shoulderMaterial),road=new THREE.Mesh(roadGeometry,roadMaterial);shoulder.receiveShadow=road.receiveShadow=true;group.add(shoulder,road)}
    function _lhRoadLine(group,segment,offset,width,material,dashed=false){if(dashed&&(hashText(segment.id)&1)!==0)return;const dx=segment.b.x-segment.a.x,dz=segment.b.z-segment.a.z,length=Math.hypot(dx,dz)||1,nx=-dz/length,nz=dx/length,x=(segment.a.x+segment.b.x)*.5+nx*offset,z=(segment.a.z+segment.b.z)*.5+nz*offset,y=(segment.a.y+segment.b.y)*.5+.19;const line=mesh(geometries.box,material,{x,y,z},{x:width,y:.035,z:dashed?Math.min(7,length*.32):length*.98});line.rotation.y=Math.atan2(dx,dz);group.add(line)}
    function _lhAddRoundaboutIsland(group,owned,island){const radius=Math.max(1,island.radius),segments=48,ground=terrainHeight(course,island.x,island.z),curbGeometry=new THREE.CylinderGeometry(radius+.38,radius+.38,.34,segments),islandGeometry=new THREE.CylinderGeometry(Math.max(.5,radius-.72),Math.max(.5,radius-.72),.62,segments);curbGeometry.computeVertexNormals();islandGeometry.computeVertexNormals();owned.geometries.push(curbGeometry,islandGeometry);const curb=new THREE.Mesh(curbGeometry,_lhRoundaboutCurbMaterial),solidIsland=new THREE.Mesh(islandGeometry,_lhRoundaboutIslandMaterial);curb.position.set(island.x,ground+.17,island.z);solidIsland.position.set(island.x,ground+.44,island.z);curb.receiveShadow=solidIsland.receiveShadow=true;group.add(curb,solidIsland)}
    function _lhAddYieldMarkings(group,owned,marking){const bar=mesh(geometries.box,_lhWhiteLineMaterial,{x:marking.x,y:marking.y,z:marking.z},{x:marking.width*.92,y:.045,z:.32},{y:marking.heading});group.add(bar);const shape=new THREE.Shape();shape.moveTo(0,.9);shape.lineTo(-.58,-.48);shape.lineTo(.58,-.48);shape.closePath();const geometry=new THREE.ShapeGeometry(shape);geometry.rotateX(-Math.PI/2);owned.geometries.push(geometry);for(const offset of [-.28,0,.28]){const tooth=new THREE.Mesh(geometry,_lhWhiteLineMaterial);const lateralX=Math.cos(marking.heading)*offset*marking.width,lateralZ=-Math.sin(marking.heading)*offset*marking.width;tooth.position.set(marking.x+lateralX,marking.y+.025,marking.z+lateralZ);tooth.rotation.y=marking.heading;group.add(tooth)}}
    function _lhAddRoadside(group,item){if(item.kind==="road-marker"){const post=mesh(geometries.box,_lhMarkerMaterial,{x:item.x,y:item.y+.72,z:item.z},{x:.12,y:1.44,z:.12});const reflector=mesh(geometries.box,_lhMarkerReflectorMaterial,{x:item.x,y:item.y+1.15,z:item.z},{x:.18,y:.2,z:.08});group.add(post,reflector)}else if(item.kind==="utility-pole"){const pole=mesh(geometries.cylinder,materials.trunk,{x:item.x,y:item.y+4.8,z:item.z},{x:.13,y:4.8,z:.13});const arm=mesh(geometries.box,materials.trunk,{x:item.x,y:item.y+9.15,z:item.z},{x:2.6,y:.12,z:.12});arm.rotation.y=item.heading;group.add(pole,arm)}else if(item.kind==="roadside-boulder"){const stone=mesh(geometries.sphere,materials.rock,{x:item.x,y:item.y+.85,z:item.z},{x:1.8,y:.95,z:1.45},{y:(hashText(item.id)%628)/100});stone.castShadow=true;group.add(stone)}}
    function batchCellStatics(entry){
      const groups=new Map();for(const child of entry.group.children){if(!child.isMesh||child.material.transparent||child.geometry.attributes.color||child.geometry.attributes.uv?.count>2000)continue;const list=groups.get(child.material)||[];list.push(child);groups.set(child.material,list)}
      for(const [material,parts] of groups){if(parts.length<2)continue;const instanced=new Map();for(const part of parts){const list=instanced.get(part.geometry)||[];list.push(part);instanced.set(part.geometry,list)}
        for(const [geometry,items] of instanced){if(items.length<2)continue;const batch=new THREE.InstancedMesh(geometry,material,items.length);for(let i=0;i<items.length;i++){items[i].updateMatrix();batch.setMatrixAt(i,items[i].matrix);entry.group.remove(items[i])}batch.computeBoundingSphere();entry.group.add(batch);entry.owned.instances??=[];entry.owned.instances.push(batch)}
      }
    }
    const _lhRoadClassRealizeBase=realizeCell;
    realizeCell=function(patch,options={}){_lhRoadClassRealizeBase({...patch,roads:[],scenery:[]},options);const entry=cellHosts.get(patch.cellId);if(!entry)return;/* The draw-only projection above must not replace the authoritative streamed cell descriptor. */if(course?.generatorVersion===ROAD_V3_VERSION)entry.patch=patch;const paved=patch.roads.filter(road=>road.surface==="paved"),gravel=patch.roads.filter(road=>road.surface==="gravel"),dirt=patch.roads.filter(road=>road.surface==="dirt");_lhRoadMesh(entry.group,entry.owned,paved,_lhAsphaltMaterial,_lhPavedShoulderMaterial);_lhRoadMesh(entry.group,entry.owned,gravel,_lhGravelMaterial,_lhGravelShoulderMaterial);_lhRoadMesh(entry.group,entry.owned,dirt,_lhDirtMaterial,_lhDirtShoulderMaterial);for(const segment of paved){if(segment.laneCount===5){const laneWidth=segment.laneWidth||segment.width/5;for(let i=1;i<5;i++)_lhRoadLine(entry.group,segment,(i-2.5)*laneWidth,.12,_lhWhiteLineMaterial,true);_lhRoadLine(entry.group,segment,2.5*laneWidth,.1,_lhWhiteLineMaterial);_lhRoadLine(entry.group,segment,-2.5*laneWidth,.1,_lhWhiteLineMaterial)}else{if(segment.type!=="roundabout")_lhRoadLine(entry.group,segment,0,.16,_lhYellowLineMaterial,true);_lhRoadLine(entry.group,segment,segment.width*.43,.1,_lhWhiteLineMaterial);_lhRoadLine(entry.group,segment,-segment.width*.43,.1,_lhWhiteLineMaterial)}}let addedIslandObstacle=false;for(const roundabout of patch.roundabouts??[]){if(roundabout.island){_lhAddRoundaboutIsland(entry.group,entry.owned,roundabout.island);if(!options.visualOnly){entry.obstacles.push({id:`${roundabout.id}:center-island`,x:roundabout.island.x,z:roundabout.island.z,y:terrainHeight(course,roundabout.island.x,roundabout.island.z),height:.75,radius:roundabout.island.radius,kind:"roundabout-island"});addedIslandObstacle=true}}for(const marking of roundabout.yields??[])_lhAddYieldMarkings(entry.group,entry.owned,marking)}if(!options.visualOnly)for(const item of patch.scenery??[]){_lhAddRoadside(entry.group,item);if(item.kind==="roadside-boulder"||item.kind==="utility-pole"){entry.obstacles.push({id:item.id,x:item.x,z:item.z,y:item.y,radius:item.kind==="roadside-boulder"?1.45:.18,height:item.kind==="roadside-boulder"?1.8:9.6,kind:item.kind});addedIslandObstacle=true}}_lhAddLaneHazards(patch,options);if(addedIslandObstacle)refreshObstacles();batchCellStatics(entry)};

    const _lhImpactGameplayBase=postTickGameplay;
    let impactSerial=0;
    postTickGameplay=function(surface){
      const state=readTruck(),speed=Math.abs(state.speed),truckCollider=createVehicleCollider(state.position,state.heading,LONG_HAUL_TRUCK_COLLIDER),touching=new Set();
      for(const obstacle of obstacleCandidates(state.position,50)){
        if(obstacle.kind==="roundabout-island"){const key=`obstacle:${obstacle.id}`;if(activeContacts.has(key)&&vehicleColliderOverlapsCircle(truckCollider,obstacle.x,obstacle.z,obstacle.radius+.5))touching.add(key);continue}
        const distance=Math.hypot(state.position.x-obstacle.x,state.position.z-obstacle.z),key=`obstacle:${obstacle.id}`;
        const overlaps=arcadeRecoveryGrace<=0&&distance<obstacle.radius+5&&vehicleColliderOverlapsCircle(truckCollider,obstacle.x,obstacle.z,obstacle.radius,{minY:obstacle.y,maxY:Number.isFinite(obstacle.y)?obstacle.y+(obstacle.height??4):undefined});if(overlaps)touching.add(key);
        if(overlaps&&Math.max(speed,obstacle.speed||0)>3&&!activeContacts.has(key)){
          activeContacts.add(key);
          const severity=clamp((Math.max(speed,obstacle.speed||0)-3)/24,0,1),seconds=Math.round(8+severity*10),heavy=obstacle.kind==="tree",roadHazard=obstacle.kind==="lane-hazard",yardTruck=obstacle.kind==="terminal-moving-truck",truckDamage=(heavy?14:roadHazard?7:10)+severity*(heavy?22:roadHazard?12:18),cargoDamage=(roadHazard?3:5)+severity*(roadHazard?8:15),comicEvent=comicObstacleEvent(state,obstacle),result=applyLongHaulOperationOnce(engine,runKey,`${key}:${++impactSerial}`,()=>({seconds}));
          if(result.applied){engine.n.longHaulRun.penalty({id:key,kind:"collision",label:yardTruck?"Freight yard truck collision":heavy?"Heavy tree collision":roadHazard?"Road hazard collision":"Boulder collision",seconds,collision:true});const appliedDamage=spendComicTruckDamage(truckDamage,"major-impact",comicEvent);spendCargoDamage(cargoDamage,"major-impact");if(comicEvent){queueComicImpulse(state,comicEvent.response.impulse);presentComicImpact(comicEvent);}toast(`${yardTruck?"Freight truck":heavy?"Tree":roadHazard?"Road hazard":"Boulder"} collision · ${Math.round(appliedDamage)}% truck damage`,`bad`,2600);audio.hit()}
        }
      }
      for(const contact of state.roundaboutContacts??[]){
        const key=`obstacle:${contact.id}`,impactSpeed=contact.impactSpeed??0;
        touching.add(key);
        if(impactSpeed<=3||activeContacts.has(key))continue;
        activeContacts.add(key);
        const severity=clamp((impactSpeed-3)/24,0,1),seconds=Math.round(8+severity*10),truckDamage=10+severity*18,cargoDamage=5+severity*15,result=applyLongHaulOperationOnce(engine,runKey,`${key}:${++impactSerial}`,()=>({seconds}));
        if(result.applied){engine.n.longHaulRun.penalty({id:key,kind:"collision",label:"Roundabout island collision",seconds,collision:true});const appliedDamage=spendTruckDamage(truckDamage,"major-impact");spendCargoDamage(cargoDamage,"major-impact");toast(`Roundabout island collision · ${Math.round(appliedDamage)}% truck damage`,`bad`,2600);audio.hit()}
      }
      for(const hazard of readWildlife().hazards){
        const distance=Math.hypot(state.position.x-hazard.x,state.position.z-hazard.z),key=`wildlife:${hazard.id}`;
        const overlaps=arcadeRecoveryGrace<=0&&distance<hazard.radius+5&&vehicleColliderOverlapsCircle(truckCollider,hazard.x,hazard.z,hazard.radius,{minY:terrainHeight(course,hazard.x,hazard.z),maxY:terrainHeight(course,hazard.x,hazard.z)+(hazard.kind==="elk"?3:2)});if(overlaps)touching.add(key);
        if(overlaps&&speed>2.5&&!activeContacts.has(key)){
          activeContacts.add(key);
          const severity=clamp((speed-2.5)/22,0,1),seconds=Math.round(7+severity*9),side=hazard.direction||1,result=applyLongHaulOperationOnce(engine,runKey,`${key}:${++impactSerial}`,()=>({seconds}));
          if(result.applied){engine.n.longHaulRun.penalty({id:key,kind:"wildlife",label:hazard.kind==="elk"?"Severe elk collision":"Wildlife collision",seconds,collision:true});spendTruckDamage(hazard.damage+severity*12,"wildlife-impact");spendCargoDamage(hazard.damage*.7+severity*8,"wildlife-impact");engine.n.longHaulTruck.impulse({speedDelta:-state.speed*(.55+severity*.2),headingDelta:side*(.1+severity*.1),rollDelta:side*(.4+severity*.9),y:severity*.7});toast(`${hazard.kind==="elk"?"Elk":"Deer"} collision · freight damaged`,`bad`,2400);audio.hit()}
        }
      }
      for(const key of activeContacts)if(!touching.has(key))activeContacts.delete(key);
      _lhImpactGameplayBase(surface);
      const after=readTruck();
      if(after.tipped){const tip=applyLongHaulOperationOnce(engine,runKey,"truck-tip",()=>({seconds:15}));if(tip.applied){engine.n.longHaulRun.penalty({id:"truck-tip",kind:"tip",label:"Truck rollover",seconds:15,collision:true});spendTruckDamage(18,"rollover");spendCargoDamage(12,"rollover");toast("Truck rolled · F to recover and build again","bad",2400);audio.wrong()}}
    };

    interactionPrompt=function(){
      const state=readTruck(),run=readRun(),fuel=meters.get("fuel")?.value??0,surface=surfaceAt(state.position),nearest=nearestDepot(course,state.position),atDepot=nearest&&nearest.distance<=nearest.depot.radius+6;
      const needsRecovery=state.tipped||run.stuckSeconds>2.8||fuel<=.01||(!atDepot&&surface.surface==="off-road"&&Math.abs(state.speed)<.8);
      if(needsRecovery){const wait=Math.max(0,8-(run.rawTime-(run.lastRecoveryTime??-100)));return wait>0?`Recovery ready in ${Math.ceil(wait)}s`:state.tipped?"F · Right the rig · combo lost":"F · Roadside recovery · time penalty"}
      if(atDepot)return Math.abs(state.speed)>1.1?"Brake to a full stop":`F · Deliver to ${nearest.depot.name}`;
      return "";
    };
    handleInteraction=function(state,run,condition,surface){
      const nearest=nearestDepot(course,state.position),atDepot=nearest&&nearest.distance<=nearest.depot.radius+6;
      const needsRecovery=state.tipped||run.stuckSeconds>2.8||condition.fuel<=.01||(!atDepot&&surface.surface==="off-road"&&Math.abs(state.speed)<.8);
      if(needsRecovery){
        if(run.rawTime-(run.lastRecoveryTime??-100)<8){toast("Recovery crew is resetting","",1000);return}
        const count=run.recoveryCount??0,seconds=12+Math.min(count,4)*5;
        const receipt=applyLongHaulOperationOnce(engine,runKey,`recovery:${count}`,()=>({seconds}));
        if(receipt.applied){
          forwardBoost.reset({preserveCooldown:true});releaseDrivingInput();
          const safe=state.lastSafe,ground=groundSample(safe),safeSurface=surfaceAt(safe),barriers=obstacleCandidates(safe,60).filter(obstacle=>obstacle.kind==="roundabout-island"&&verticalContactOverlaps(safe.y-.92,safe.y+3.78,obstacle.y,Number.isFinite(obstacle.y)?obstacle.y+(obstacle.height??.75):undefined));
          engine.n.longHaulTruck.teleport({x:safe.x,y:ground.height+readDynamics().suspension.travel,z:safe.z,heading:safe.heading,speed:0,groundHeight:ground.height,groundNormal:ground.normal,surface:safeSurface.surface,surfaceGrip:safeSurface.grip,roadClass:safeSurface.road?.edge.roadClass,roadMaterial:safeSurface.material,barrierContacts:barriers});
          engine.n.longHaulRun.recovery(safe);engine.n.longHaulRun.penalty({id:`recovery:${count}`,kind:"recovery",label:"Roadside recovery",seconds,collision:false});
          if(!count&&condition.fuel<=.01)meters.restore("fuel",14,"emergency-fuel");
          spendCargoDamage(2,"recovery");resetArcadeCombo("RECOVERED · BUILD AGAIN");arcadeRecoveryGrace=1.5;
          toast(`Back on the road · +${seconds}s`,"",1600);audio.tone(180,.12,"triangle",.08);
        }
        return;
      }
      if(!atDepot){toast("No receiving gate in range","",1000);return}
      if(Math.abs(state.speed)>1.1){toast("Stop at the receiving gate","",1200);return}
      engine.n.longHaulDelivery.check(nearest.depot.id);
    };
