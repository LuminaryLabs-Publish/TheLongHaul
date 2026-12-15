    // Arcade Campaign and Endless enhancement layer. Both modes share the Nexus route and truck contracts.
    const arcadeCampaign=()=>Boolean(campaignLaunch?.route&&course?.geography);
    const arcadeRoadsideMode=()=>Boolean(course&&!arcadeCampaign());
    const arcadeFreshSave=freshCampaignSave;
    const arcadeUpgradeState=()=>{try{return readCampaignSave(localStorage.getItem("longhaul-campaign-v1")).save}catch{return arcadeFreshSave()}};
    function arcadeSaveWritable(){try{return readCampaignSave(localStorage.getItem("longhaul-campaign-v1")).readable}catch{return false}}
    let arcadeConfiguredRun="",arcadeSettledRun="";
    const arcadeTrafficRoot=new THREE.Group();dynamicRoot.add(arcadeTrafficRoot);
    const arcadeTrafficGeometry=new THREE.BoxGeometry(1,1,1);
    const arcadeTrafficMaterials=[0x4c91b7,0xc7c2ac,0xb64c3c,0x496c57,0xb69d57].map(color=>new THREE.MeshLambertMaterial({color}));
    const arcadeVehicles=[];let arcadeCachedSave=null,arcadeEdgeCache=null,arcadeGarageCourse=null,arcadeGarageStops=[],arcadeTrafficEdge=null,arcadeTrafficEdgeCandidate=null,arcadeTrafficEdgeWait=0;
    // Roadside Garage presentation is retired. Keep persisted economy fields
    // readable so existing freight/campaign checkpoints remain compatible.
    const arcadeGarageEnabled=false;
    const arcadeGarageRoot=new THREE.Group();dynamicRoot.add(arcadeGarageRoot);
    const arcadeGarageMaterials={paint:new THREE.MeshLambertMaterial({color:0x9c5a32}),roof:new THREE.MeshLambertMaterial({color:0x293a3e}),sign:new THREE.MeshLambertMaterial({color:0xe7b560}),dark:new THREE.MeshLambertMaterial({color:0x172329})};
    const arcadeGarageSignCanvas=document.createElement("canvas");arcadeGarageSignCanvas.width=256;arcadeGarageSignCanvas.height=96;const arcadeGarageSignContext=arcadeGarageSignCanvas.getContext("2d");arcadeGarageSignContext.fillStyle="#173a50";arcadeGarageSignContext.fillRect(0,0,256,96);arcadeGarageSignContext.fillStyle="#fff1d0";arcadeGarageSignContext.font="900 47px system-ui";arcadeGarageSignContext.textAlign="center";arcadeGarageSignContext.fillText("GARAGE",128,63);const arcadeGarageSignTexture=new THREE.CanvasTexture(arcadeGarageSignCanvas);arcadeGarageSignTexture.colorSpace=THREE.SRGBColorSpace;const arcadeGarageSignMaterial=new THREE.MeshBasicMaterial({map:arcadeGarageSignTexture,side:THREE.DoubleSide}),arcadeGarageSignGeometry=new THREE.PlaneGeometry(5.4,2);
    const arcadeWheelGeo=new THREE.CylinderGeometry(.5,.5,.36,12);
    const arcadeWheelMat=new THREE.MeshLambertMaterial({color:0x171c22});
    const arcadeGlassMat=new THREE.MeshLambertMaterial({color:0x75aec0});
    const arcadeLampMat=new THREE.MeshBasicMaterial({color:0xffdd99});
    const arcadeTailMat=new THREE.MeshBasicMaterial({color:0xc42f29});
    function arcadeMakeVehicle(index){
      const group=new THREE.Group(),kind=index%4,bodyLength=[4.7,5.8,7.5,11][kind],height=[1.35,1.8,2.5,3.15][kind],width=[1.9,2.18,2.28,2.55][kind],paint=arcadeTrafficMaterials[index%arcadeTrafficMaterials.length];
      function box(mat,w,h,d,x,y,z){const part=new THREE.Mesh(arcadeTrafficGeometry,mat);part.scale.set(w,h,d);part.position.set(x,y,z);group.add(part)}
      box(arcadeWheelMat,width,.35,bodyLength,0,.73,0);
      box(paint,width,height,bodyLength*(kind===3?.58:.86),0,1.15+height*.5,kind===3?-bodyLength*.18:0);
      if(kind!==2)box(paint,width*.92,kind===3?1.65:.85,kind===3?2.65:2.3,0,1.55+height*.65,kind===3?bodyLength*.32:bodyLength*.12);
      const front=kind===3?bodyLength*.47:bodyLength*.39;
      box(arcadeGlassMat,width*.77,.55,.08,0,1.45+height*.73,front);
      for(const side of [-1,1]){for(const z of [-bodyLength*.31,bodyLength*.31]){const wheel=new THREE.Mesh(arcadeWheelGeo,arcadeWheelMat);wheel.rotation.z=Math.PI/2;wheel.position.set(side*(width*.5+.08),.52,z);group.add(wheel)}
       box(arcadeLampMat,.25,.21,.12,side*width*.33,1.06,bodyLength*.49);box(arcadeTailMat,.27,.22,.12,side*width*.33,1.04,-bodyLength*.49)}
      group.visible=false;arcadeTrafficRoot.add(group);
      const collider=ARCADE_TRAFFIC_COLLIDERS[kind],collisionReach=(Math.hypot(LONG_HAUL_TRUCK_COLLIDER.width,LONG_HAUL_TRUCK_COLLIDER.length)+Math.hypot(collider.width,collider.length))*.5+Math.abs(LONG_HAUL_TRUCK_COLLIDER.offsetZ||0)+Math.abs(collider.offsetZ||0);
      return {group,kind,collider,collisionReach,progress:0,lane:0,hit:false,passed:false,near:false,active:false};
    }
    for(let i=0;i<14;i++)arcadeVehicles.push(arcadeMakeVehicle(i));
    const arcadeOriginalBuildTruck=buildTruck;
    buildTruck=function(){
      const rig=arcadeOriginalBuildTruck(),fleet=(arcadeCachedSave??=arcadeUpgradeState()).truck;
      if(!["box","semi","heavy"].includes(fleet))return rig;
      const cargo=new THREE.Group(),paint=fleet==="box"?materials.white:fleet==="semi"?materials.blue:materials.yellow;
      const add=(material,x,y,z,w,h,d)=>{const part=new THREE.Mesh(arcadeTrafficGeometry,material);part.position.set(x,y,z);part.scale.set(w,h,d);cargo.add(part)};
      add(paint,0,3.1,-1.65,3.05,2.4,4.2);
      add(materials.truckDark,0,1.95,-1.65,3.1,.2,4.25);
      if(fleet!=="box")for(const x of [-1.48,1.48])add(materials.chrome,x,3.1,-1.65,.08,2.35,4.15);
      if(fleet==="heavy")for(const z of [-3.35,-1.65,.05])add(materials.truckDark,0,4.35,z,3.1,.12,.15);
      rig.body.add(cargo);for(const crate of rig.crates)crate.visible=false;
      rig.grounding=createTruckGrounding(THREE,rig.body);return rig;
    };
    function arcadeEdgeData(edge){
      if(arcadeEdgeCache?.course!==course)arcadeEdgeCache={course,edges:new Map()};
      let data=arcadeEdgeCache.edges.get(edge);if(data)return data;
      const samples=edge?.samples??[],cumulative=[0];for(let i=1;i<samples.length;i++)cumulative.push(cumulative[i-1]+Math.hypot(samples[i].x-samples[i-1].x,samples[i].z-samples[i-1].z));
      data={samples,cumulative,total:cumulative.at(-1)||0};arcadeEdgeCache.edges.set(edge,data);return data;
    }
    function arcadeEdgePosition(edge,distance,lane=0){
      const {samples,cumulative,total}=arcadeEdgeData(edge);if(samples.length<2||distance<0||distance>total)return null;
      let lo=0,hi=cumulative.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(cumulative[mid]<distance)lo=mid+1;else hi=mid}
      const index=Math.max(1,lo),a=samples[index-1],b=samples[index],segment=Math.hypot(b.x-a.x,b.z-a.z)||1,t=clamp((distance-cumulative[index-1])/segment,0,1),dx=b.x-a.x,dz=b.z-a.z;
      return{x:lerp(a.x,b.x,t)-dz/segment*lane,z:lerp(a.z,b.z,t)+dx/segment*lane,heading:Math.atan2(dx,dz),laneWidth:Number(edge.laneWidth)||3.4,laneCount:Math.max(1,Number(edge.laneCount)||2),roadWidth:Number(edge.width)||17};
    }
    function arcadeRoadForward(road,truckHeading){return Math.cos(truckHeading-road.heading)>=0?1:-1}
    function arcadeNearestOnEdge(edge,point){
      const samples=edge?.samples??[];let best=null;
      for(let i=1;i<samples.length;i++){
        const a=samples[i-1],b=samples[i],dx=b.x-a.x,dz=b.z-a.z,length2=dx*dx+dz*dz||1,t=clamp(((point.x-a.x)*dx+(point.z-a.z)*dz)/length2,0,1),x=a.x+dx*t,z=a.z+dz*t,distance=Math.hypot(point.x-x,point.z-z);
        if(!best||distance<best.distance)best={edge,segmentIndex:i-1,t,x,z,distance,heading:Math.atan2(dx,dz)};
      }
      return best;
    }
    function arcadeStableTrafficRoad(nearest,position,dt){
      if(!nearest)return null;
      if(!arcadeTrafficEdge||nearest.edge===arcadeTrafficEdge){arcadeTrafficEdge=nearest.edge;arcadeTrafficEdgeCandidate=null;arcadeTrafficEdgeWait=0;return nearest}
      if(nearest.edge!==arcadeTrafficEdgeCandidate){arcadeTrafficEdgeCandidate=nearest.edge;arcadeTrafficEdgeWait=0}
      arcadeTrafficEdgeWait+=dt;
      const current=arcadeNearestOnEdge(arcadeTrafficEdge,position),stayDistance=(Number(arcadeTrafficEdge.width)||18)*.55+1.4;
      if(current&&current.distance<=stayDistance&&arcadeTrafficEdgeWait<.28)return current;
      arcadeTrafficEdge=nearest.edge;arcadeTrafficEdgeCandidate=null;arcadeTrafficEdgeWait=0;return nearest;
    }
    function arcadeTrafficLane(edge,index){
      const width=Number(edge?.laneWidth)||3.4,count=Math.max(1,Math.floor(Number(edge?.laneCount)||2));
      return width*(index%count-(count-1)/2);
    }
    let previousTrailerBox=null;
    function arcadeTrafficUpdate(dt){
      if(!course||currentScene()!=="driving"||launchIntro.active||readRun().status!=="running"){arcadeTrafficRoot.visible=false;return}
      ensureArcadeNetwork();arcadeTrafficRoot.visible=true;if(arcadeTrafficRoot.parent!==dynamicRoot)dynamicRoot.add(arcadeTrafficRoot);
      const truck=readTruck(),road=nearestRoad(course,truck.position),progress=arcadeRoadProgress(road,arcadeNetwork);
      if(!progress){for(const vehicle of arcadeVehicles)vehicle.group.visible=false;return}
      const direction=arcadeRoadForward(road,truck.heading),freightPacing=course.endless?(freightState?.difficulty??freightDifficulty(endlessHighwayProgress(course,truck.position))):null,difficulty=freightPacing?.level??Math.min(3,readRun().rawTime/75),nearEvent=arcadeEncounters.find(event=>event.path===progress.path&&event.distance-progress.distance>-55&&event.distance-progress.distance<200);
      const plannedCount=freightPacing?(Math.floor(Math.max(0,endlessHighwayProgress(course,truck.position))/960)%4===3?2:nearEvent&&nearEvent.kind!=="weave"?2:freightPacing.trafficLimit):(nearEvent?.kind==="weave"?6:nearEvent&&nearEvent.kind!=="breakables"?2:4+Math.floor(difficulty/2));
      const count=Math.min(arcadeVehicles.length,plannedCount+(globalThis.Highway?.density()??0));
      const roadAbilities=globalThis.Highway?.effects();
      const gapAssist=roadAbilities?.gap??0;
      const truckCollider=createVehicleCollider(truck.position,truck.heading,LONG_HAUL_TRUCK_COLLIDER);
      const trailer=truck.trailer;
      const trailerBox=trailer?createVehicleCollider(trailer,trailer.yaw,{width:2.96,length:6.88,height:3.5,groundOffsetY:-.92}):null;
      if(!comicPreviousTruckCollider)previousTrailerBox=null;
      engine.n.longHaulImpact.beginFrame();
      for(let i=0;i<arcadeVehicles.length;i++){
        const vehicle=arcadeVehicles[i];
        if(vehicle.comicFlight){
          advanceWreck(vehicle,dt,truck);continue;
        }
        const oldRelative=vehicle.path===progress.path?(vehicle.progress-progress.distance)*direction:Infinity;
        if(!vehicle.active||vehicle.path!==progress.path||oldRelative < -90||oldRelative>720){
          if(i>=count){vehicle.active=false;vehicle.group.visible=false;continue}
          // At least two seconds of closing room plus wet braking clearance.
          const delta=Math.max(0,Math.abs(truck.speed)-(freightPacing?.trafficSpeed??12));
          const clearance=freightPacing?clamp(2*delta+delta*delta/(22-4*arcadeWetness),110,340):110;
          vehicle.path=progress.path;vehicle.progress=progress.distance+direction*(clearance+i*(freightPacing?.minimumGap??46));vehicle.direction=direction;
          if(i===5&&progress.distance>800&&(!freightPacing||difficulty>=3))vehicle.direction=-direction;
          const spawn=arcadePathPoint(vehicle.path,vehicle.progress);if(!spawn||(course.endless&&freightProtectedProgress(endlessHighwayProgress(course,spawn)))){vehicle.active=false;vehicle.group.visible=false;continue}
          const laneCount=Math.max(2,Math.min(5,Math.floor((spawn.edge.width-5)/3.7))),laneIndex=i%laneCount;
          vehicle.lane=(laneIndex-(laneCount-1)/2)*3.7;
          const overlap=arcadeEncounters.find(event=>event.path===vehicle.path&&Math.abs(event.distance-vehicle.progress)<100);
          if(overlap?.kind==="ramp")vehicle.lane=-Math.sign(overlap.lane)*Math.min(5,spawn.edge.width*.22);
          if(overlap?.kind==="roadblock")vehicle.lane=overlap.safeLane;
          resetComicTrafficVehicle(vehicle);
          const climate=globalThis.Highway?.region()||0;
          const variant=hashText(String(course.seed)+':'+arcadeTrafficSerial)%47;
          vehicle.kind=globalThis.Highway?.trafficKind(variant,i)??vehicle.kind;
          vehicle.profileId=TrafficPhysics.chooseFleet(vehicle.kind,i,arcadeTrafficSerial,variant+climate);
          vehicle.collider=TrafficPhysics.spec(vehicle.profileId,TRAFFIC_FLEET_PROFILES);
          vehicle.collisionReach=Math.hypot(vehicle.collider.width,vehicle.collider.length)*.5+6;
          vehicle.group.quaternion.identity();vehicle.merge=null;vehicle.articulation=null;vehicle.previousRear=null;vehicle.think=0;vehicle.sampleTime=0;vehicle.turn=0;vehicle.wheels=null;
          vehicle.cruise=vehicle.speed=(freightPacing?.trafficSpeed??12)+vehicle.kind*2+(freightPacing?0:difficulty);vehicle.hit=false;vehicle.passed=false;vehicle.skillDisabled=0;vehicle.minClearance=Infinity;vehicle.nearSpeed=0;vehicle.active=true;vehicle.id=`traffic:${++arcadeTrafficSerial}`;engine.n.longHaulDestructibles.register(vehicle.id,vehicle.kind);
        }
        vehicle.distant=vehicle.distant?oldRelative>115:oldRelative>155;
        if(vehicle.distant&&oldRelative<700&&oldRelative>0){
          vehicle.progress+=vehicle.direction*vehicle.speed*dt;
          vehicle.think=(vehicle.think||0)-dt;
          if(vehicle.think>0)continue;
          vehicle.think=.09;
          const pos=arcadePathPoint(vehicle.path,vehicle.progress,vehicle.lane);
          if(!pos){vehicle.active=false;vehicle.group.visible=false;continue}
          vehicle.group.visible=oldRelative<540;
          vehicle.group.position.set(pos.x,pos.y??terrainHeight(course,pos.x,pos.z),pos.z);
          vehicle.group.rotation.set(0,pos.heading+(vehicle.direction<0?Math.PI:0),0);
          vehicle.previousCollider=null;continue;
        }
        if(["destroyed","retired"].includes(engine.n.longHaulDestructibles.get(vehicle.id)?.state)){vehicle.group.visible=false;continue;}
        // Traffic advances in road coordinates independently of the player.
        // Safe headway includes braking distance, upcoming curvature and rain.
        const preview=arcadePathPoint(vehicle.path,vehicle.progress+vehicle.direction*36,vehicle.lane);
        const here=arcadePathPoint(vehicle.path,vehicle.progress,vehicle.lane);
        const turn=preview&&here?Math.acos(clamp(Math.cos(preview.heading-here.heading),-1,1)):0;
        let target=(vehicle.cruise??vehicle.speed)*(1-.19*arcadeWetness)/(1+.65*turn);
        const follow=(gap,speed)=>{
          if(gap>0&&gap<12+vehicle.speed*(1.4+arcadeWetness))
            target=Math.min(target,Math.max(0,speed+(gap-10-vehicle.speed*1.25)*.62));
        };
        for(const other of arcadeVehicles)if(other!==vehicle&&other.active&&!other.comicFlight&&other.path===vehicle.path&&other.direction===vehicle.direction&&Math.abs(other.lane-vehicle.lane)<3.3)
          follow((other.progress-vehicle.progress)*vehicle.direction,other.speed);
        if(vehicle.direction===direction&&here&&Math.abs((truck.position.x-here.x)*Math.cos(here.heading)-(truck.position.z-here.z)*Math.sin(here.heading))<3.4)
          follow(-oldRelative,truck.speed);
        if(here){
          for(const wreck of arcadeVehicles)if(wreck.comicFlight&&wreck.active){
            const wp=wreck.group.position,delta=(wp.z-here.z)*Math.cos(here.heading)+(wp.x-here.x)*Math.sin(here.heading);
            const side=(wp.x-here.x)*Math.cos(here.heading)-(wp.z-here.z)*Math.sin(here.heading);
            if(Math.abs(side)<3.4&&Math.abs(wp.y-here.y)<3)follow(delta*vehicle.direction,0);
          }
          if(target<vehicle.speed-3&&vehicle.merge==null&&Math.abs(oldRelative)>45){
            const next=vehicle.lane+(vehicle.lane>0?-3.7:3.7);
            if(Math.abs(next)<here.edge.width*.5-1.5&&!arcadeVehicles.some(v=>v!==vehicle&&v.active&&Math.abs(v.progress-vehicle.progress)<40&&Math.abs(v.lane-next)<3.5))vehicle.merge=next;
          }
          const step=clamp((vehicle.merge??vehicle.lane)-vehicle.lane,-dt*1.9,dt*1.9);
          vehicle.lane+=step;if(vehicle.lane===vehicle.merge)vehicle.merge=null;
          vehicle.turn=clamp((preview?Math.sin(preview.heading-here.heading):0)+Math.sign(step)*.22,-.45,.45);
        }
        if(gapAssist&&Math.abs(oldRelative)<48)target=Math.max(1,target-gapAssist);
        vehicle.speed+=clamp(target-vehicle.speed,-8*dt*vehicle.collider.grip,2.8*dt);
        vehicle.skillDisabled=Math.max(0,(vehicle.skillDisabled||0)-dt);vehicle.progress+=vehicle.direction*vehicle.speed*dt*(vehicle.skillDisabled>0?.35:1);
        const pos=arcadePathPoint(vehicle.path,vehicle.progress,vehicle.lane);if(!pos){vehicle.active=false;vehicle.group.visible=false;continue}
        if(course.endless&&freightProtectedProgress(endlessHighwayProgress(course,pos))&&Math.hypot(pos.x-truck.position.x,pos.z-truck.position.z)>60){vehicle.active=false;vehicle.group.visible=false;continue}
        const relative=(vehicle.progress-progress.distance)*direction,vehicleHeading=pos.heading+(vehicle.direction<0?Math.PI:0),height=course?.generatorVersion===ROAD_V3_VERSION?pos.y+.05:terrainHeight(course,pos.x,pos.z)+.05;
        vehicle.group.visible=Math.abs(relative)<540;vehicle.group.position.set(pos.x,height,pos.z);vehicle.group.rotation.y=vehicleHeading;
        if(course?.generatorVersion===ROAD_V3_VERSION){
          const d=vehicle.direction<0?-1:1;
          vehicle.group.rotation.x=-Math.atan(pos.grade*d);vehicle.group.rotation.z=Math.atan(pos.bank*d);
        }else{vehicle.group.rotation.x=0;vehicle.group.rotation.z=0;}
        if(Math.abs(relative)<55 && (!vehicle.wheels||vehicle.sampleTime<=0)){
          vehicle.sampleTime=.055;
          const cs=Math.cos(vehicleHeading),sn=Math.sin(vehicleHeading);
          vehicle.wheels=[1,-1].flatMap(a=>[-1,1].map(b=>{
            const l=a*vehicle.collider.length*.32,w=b*vehicle.collider.width*.43;
            const y=height+(l*(pos.grade||0)+w*(pos.bank||0))*vehicle.direction;
            const deck=groundSample({x:pos.x+l*sn+w*cs,y,z:pos.z+l*cs-w*sn});
            return {compression:clamp(deck.height-y+.05,-.18,.18)};
          }));
        }else vehicle.sampleTime-=dt;
        const dx=pos.x-truck.position.x,dz=pos.z-truck.position.z,separation=Math.hypot(dx,dz);
        const collider=createVehicleCollider({...pos,y:height},vehicleHeading,vehicle.collider),verticalOverlap=verticalContactOverlaps(truckCollider.minY,truckCollider.maxY,collider.minY,collider.maxY),overlaps=verticalOverlap&&separation<=vehicle.collisionReach&&vehicleCollidersOverlap(truckCollider,collider);
        // Only promote a nearby actor to the multi-part narrow phase.
        const split=vehicle.profileId==='semi'?TrafficPhysics.semiPoses(vehicle.group.position,vehicleHeading,vehicle.collider,
          vehicle.articulation?.trailerYaw,dt,vehicle.speed):null;
        vehicle.articulation=split;
        const frontBox=split?createVehicleCollider(vehicle.group.position,vehicleHeading,split.tractor):collider;
        const rearBox=split?createVehicleCollider(split.pin,split.trailerYaw,split.trailer):null;
        let contact=null;
        if(separation<30){
          const parts=[['cab',comicPreviousTruckCollider,truckCollider],['front',vehicle.previousCollider,frontBox]];
          if(trailerBox)parts.push(['load',previousTrailerBox,trailerBox]);
          if(rearBox)parts.push(['rear',vehicle.previousRear,rearBox]);
          const pairs=N.detectBroadPhase(parts.map(([id,prev,box])=>TrafficPhysics.sweptProxy(id,prev,box))).pairs;
          const own=id=>id==='cab'||id==='load';
          for(const pair of pairs){
            if(own(pair.proxyAId)===own(pair.proxyBId))continue;
            const a=parts.find(p=>p[0]===(own(pair.proxyAId)?pair.proxyAId:pair.proxyBId));
            const b=parts.find(p=>p[0]===(own(pair.proxyAId)?pair.proxyBId:pair.proxyAId));
            const touch=sweptVehicleImpact(a[1]||a[2],a[2],b[1]||b[2],b[2]);
            if(touch&&(!contact||touch.time<contact.time))contact={...touch,loadContact:a[0]==='load'};
          }
        }
        vehicle.previousCollider=frontBox;vehicle.previousRear=rearBox;
        if(arcadeRecoveryGrace<=0&&contact){
          const targetVelocity={x:Math.sin(vehicleHeading)*vehicle.speed,z:Math.cos(vehicleHeading)*vehicle.speed};
          const event=engine.n.longHaulImpact.contact({targetId:vehicle.id,contact,truck,targetVelocity,targetMass:vehicle.collider.mass,seed:course.seed});
          if(event)applyComicTrafficImpact(vehicle,{...event,loadContact:contact.loadContact},targetVelocity);
        }
        const alignment=Math.cos(truck.heading-pos.heading)*direction;
        if(verticalOverlap&&!overlaps&&alignment>.85&&Math.abs(relative)<(LONG_HAUL_TRUCK_COLLIDER.length+vehicle.collider.length)*.5){
          const side=Math.abs(dx*Math.cos(pos.heading)-dz*Math.sin(pos.heading)),gap=side-(LONG_HAUL_TRUCK_COLLIDER.width+vehicle.collider.width)*.5;
          if(gap>0&&gap<vehicle.minClearance){vehicle.minClearance=gap;vehicle.nearSpeed=truck.speed}
        }
        if(!vehicle.passed&&relative<-(LONG_HAUL_TRUCK_COLLIDER.length+vehicle.collider.length)*.5){
          vehicle.passed=true;
          if(!vehicle.hit&&vehicle.minClearance<Infinity&&truck.speed>0&&alignment>.85)awardArcadeEvent({id:vehicle.id,kind:"near-miss",speed:Math.min(truck.speed,vehicle.nearSpeed),forward:true,clearance:vehicle.minClearance});
        }
      }
      engine.n.longHaulImpact.endFrame();comicPreviousTruckCollider=truckCollider;previousTrailerBox=trailerBox;
    }
    let arcadeBonuses=0,arcadeAttemptId="";
    const arcadeStartGeneration=startGeneration;
    startGeneration=function(...args){const sceneId=engine.n.coreScene.getCurrentScene()?.id;if(generation&&!generation.ready&&!generation.error||!["title","dispatch","paused","results","loss","driving"].includes(sceneId))return;arcadeAttemptId=globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random().toString(36).slice(2)}`;arcadeBonuses=0;arcadeConfiguredRun="";arcadeCachedSave=null;arcadeEdgeCache=null;arcadeGarageCourse=null;arcadeGarageStops=[];arcadeTrafficEdge=null;arcadeTrafficEdgeCandidate=null;arcadeTrafficEdgeWait=0;arcadeGaragePanel.hidden=true;$("#arcade-loss-payout")?.remove();for(const cell of $$("#arcade-endless-payout"))cell.remove();$("#loss-retry-btn").textContent="Retry Same Course";$("#loss-new-btn").textContent="New Course";$("#loss-title-btn").textContent="Title";$("#result-new-btn").textContent="New Course";$("#result-title-btn").textContent="Title";arcadeTrafficRoot.children.forEach(child=>child.visible=false);for(const v of arcadeVehicles)v.active=false;return arcadeStartGeneration(...args)};
    function arcadeApplyUpgrades(){
      if(!course||arcadeConfiguredRun===runKey)return;
      arcadeConfiguredRun=runKey;
      const save=arcadeCachedSave??=arcadeUpgradeState(),u=save.upgrades||{},fleet=save.truck||"delivery";
      const level=id=>Math.max(0,Math.min(5,Number(u[id])||0));
      const base=arcadeCampaign()?({delivery:[38,5.8],box:[40,6.05],semi:[42,6.3],heavy:[44,6.55]}[fleet]||[38,5.8]):({delivery:[36,5.4],box:[38,5.65],semi:[40,5.9],heavy:[42,6.15]}[fleet]||[36,5.4]);
      const campaign=arcadeCampaign();
      engine.n.longHaulTruckDynamicsProfile.configure({
        maximumForwardSpeed:base[0]+level("engine")*2.8+level("transmission")*1.7,
        engineAcceleration:base[1]+level("engine")*.7+level("transmission")*.28,
        brakeForce:(campaign?13:12)+level("brakes")*1.5,
        steering:{response:(campaign?9:8.6)+level("handling")*.65+level("tires")*.25},
        grip:{highway:(campaign?5.2:4.5)+level("tires")*.65,road:(campaign?4.3:3.8)+level("tires")*.55},
        suspension:{travel:.92+level("suspension")*.07},
        boost:{forceMultiplier:1.8+level("boost")*.19,speedMultiplier:1.24+level("boost")*.045}
      });
    }
    function arcadeFuelCost(dt,state,throttle,boost){
      const upgrades=(arcadeCachedSave??=arcadeUpgradeState()).upgrades||{};
      const efficiency=1/(1+(Number(upgrades.efficiency)||0)*.19+(Number(upgrades.fuel)||0)*.24);
      if(arcadeCampaign()){
        const distance=Math.max(1,Number(course.scoring?.parDistance)||1),cruiseSpeed=Math.max(1,readDynamics().maximumForwardSpeed*.65),expectedSeconds=Math.max(30,distance/cruiseSpeed);
        return 60/expectedSeconds*(.7+Math.max(0,throttle)*.3+(boost?.25:0))*dt*efficiency;
      }
      return (.014+Math.abs(state.speed)*.0018+throttle*.026)*dt*efficiency;
    }
    function arcadeSettleFailedRun(){
      if(!arcadeCampaign()||arcadeSettledRun===runKey)return;
      const run=readRun();if(run.status!=="failed")return;
      arcadeSettledRun=runKey;
      const route=campaignLaunch.route,attemptId=String(campaignLaunch.attemptId||runKey),save=arcadeUpgradeState();
      if(!Number.isFinite(Number(save.cash))){retireCampaignLaunch(attemptId);return;}
      const traveled=Math.max(0,run.distance||0),cash=(traveled>=150?Math.floor(Math.min(traveled,Number(course.scoring?.parDistance)||traveled)*.06):0)+arcadeBonuses;
      const receipts=Array.isArray(save.failedCampaignAttempts)?save.failedCampaignAttempts.filter(id=>typeof id==="string"):[],alreadyPaid=campaignAttemptWasSettled(save,attemptId);
      let saved=alreadyPaid;
      if(!alreadyPaid){
        save.cash+=cash;save.careerMiles=(Number(save.careerMiles)||0)+traveled/1609.344;
        save.attempts=(Number(save.attempts)||0)+1;
        save.bestArcadeDistance=Math.max(Number(save.bestArcadeDistance)||0,traveled);
        save.failedCampaignAttempts=[...receipts,attemptId].slice(-128);
        try{if(!arcadeSaveWritable())throw Error("Save unavailable");localStorage.setItem("longhaul-campaign-v1",JSON.stringify(save));saved=true}catch{}
      }
      retireCampaignLaunch(attemptId);
      const loss=$("#loss-screen .result-card");
      if(loss){
        let payout=$("#arcade-loss-payout");
        if(!payout){payout=document.createElement("div");payout.id="arcade-loss-payout";payout.className="score-grid";loss.insertBefore(payout,loss.querySelector(".panel-footer"))}
        payout.textContent="";
        for(const [label,value] of [["Distance",formatDistance(traveled)],["Driving bonuses","$"+arcadeBonuses],["Cash earned",alreadyPaid?"Already paid":saved?"$"+cash:"Save unavailable"],["Best run",formatDistance(save.bestArcadeDistance)]]){const cell=document.createElement("div");cell.className="score-cell";const a=document.createElement("span"),b=document.createElement("b");a.textContent=label;b.textContent=value;cell.append(a,b);payout.append(cell)}
      }
      $("#loss-retry-btn").textContent="RETRY HIGHWAY";
      $("#loss-new-btn").textContent="GARAGF · UPGRADE";
      $("#loss-title-btn").textContent="CAMPAIGN MAP";
    }
    function arcadeSettleRoadsideRun(){
      if(course?.endless)return;
      if(!arcadeRoadsideMode()||arcadeSettledRun===runKey)return;
      const run=readRun();if(run.status!=="completed"&&run.status!=="failed")return;
      arcadeSettledRun=runKey;
      const save=arcadeUpgradeState(),traveled=Math.max(0,run.distance||0),delivered=run.status==="completed";
      const contractMultiplier=course.contractId==="express"?1.5:course.contractId==="fragile"?1.25:1;
      const destination=course.depots.find(depot=>depot.id===course.validDepotId),branch=course.branches.find(item=>item.id===destination?.branchId),trunkDistance=course.edges.filter(edge=>edge.branchId==="trunk").reduce((sum,edge)=>sum+(Number(edge.length)||0),0),plannedDistance=trunkDistance+(Number(branch?.length)||0);
      const paidDistance=plannedDistance>0?plannedDistance:Number(course.scoring?.parDistance)||0;
      const deliveryPay=delivered?Math.round(Math.max(150,paidDistance*.16)*contractMultiplier):(traveled>=150?Math.floor(Math.min(traveled,paidDistance||traveled)*.06):0);
      const parTime=Number(run.result?.parTime),adjustedTime=Number(run.result?.adjustedTime);
      const timeBonus=delivered&&Number.isFinite(parTime)&&Number.isFinite(adjustedTime)?Math.round(Math.max(0,parTime-adjustedTime)*1.5):0;
      const cash=deliveryPay+timeBonus+arcadeBonuses,attemptId=arcadeAttemptId,receipts=Array.isArray(save.completedRoadsideAttempts)?save.completedRoadsideAttempts:[];
      if(receipts.includes(attemptId))return;save.completedRoadsideAttempts=[...receipts,attemptId].slice(-128);
      save.cash=(Number(save.cash)||0)+cash;save.attempts=(Number(save.attempts)||0)+1;
      save.bestArcadeDistance=Math.max(Number(save.bestArcadeDistance)||0,traveled);
      let saved=false;try{if(!arcadeSaveWritable())throw Error("Save unavailable");localStorage.setItem("longhaul-campaign-v1",JSON.stringify(save));arcadeCachedSave=save;saved=true}catch{}
      const host=delivered?$("#score-grid"):$("#loss-screen .result-card");if(!host)return;
      let cell=host.querySelector("#arcade-endless-payout");if(!cell){cell=document.createElement("div");cell.id="arcade-endless-payout";cell.className="score-cell major";const footer=host.querySelector(".panel-footer");if(footer)host.insertBefore(cell,footer);else host.append(cell)}
      cell.replaceChildren();const label=document.createElement("span"),amount=document.createElement("b");label.textContent=delivered?`Delivery $${deliveryPay} · time bonus $${timeBonus} · driving bonuses $${arcadeBonuses}`:`Run pay $${deliveryPay} · driving bonuses $${arcadeBonuses}`;amount.textContent=saved?`$${cash} · Garage balance $${save.cash.toLocaleString()}`:`$${cash} · Save unavailable`;cell.append(label,amount);
    }
    const arcadeOriginalPostTick=postTickGameplay;
    const arcadeGarageCatalog=[
      {id:"fuel",label:"EXTENDED TANK",description:"Adds 24% effective tank range per level",base:230,max:5},
      {id:"efficiency",label:"ECO TUNE",description:"Adds 19% effective fuel range per level",base:260,max:5},
      {id:"transmission",label:"GEARBOX",description:"Adds 1.7 m/s gearing range and 0.28 m/s² acceleration per level",base:380,max:5},
      {id:"tires",label:"HIGHWAY TIRES",description:"Adds highway and road grip per level",base:260,max:5},
      {id:"suspension",label:"SUSPENSION",description:"Adds 0.07 m suspension travel per level",base:290,max:5},
      {id:"armor",label:"CRASH GUARD",description:"Reduces truck impact damage by 8% per level",base:300,max:5},
      {id:"boost",label:"NITRO SYSTEM",description:"Adds thrust under boost",base:420,max:5},
      {id:"engine",label:"TURBO DIESEL",description:"Adds 2.8 m/s gearing range and 0.7 m/s² acceleration per level",base:650,max:5},
      {id:"brakes",label:"ROAD BRAKES",description:"Adds 1.5 m/s² braking force per level",base:480,max:5},
      {id:"handling",label:"STABILITY KIT",description:"Increases steering response per level",base:550,max:5}
    ];
    const arcadeGaragePanel=document.createElement("div");arcadeGaragePanel.id="arcade-garage-panel";arcadeGaragePanel.setAttribute("aria-label","Roadside garage upgrades");arcadeGaragePanel.setAttribute("role","region");arcadeGaragePanel.tabIndex=-1;arcadeGaragePanel.hidden=true;document.getElementById("game-stage").append(arcadeGaragePanel);
    const arcadeGarageStyle=document.createElement("style");arcadeGarageStyle.textContent="#arcade-garage-panel{position:absolute;z-index:30;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,calc(100% - 28px));max-height:80%;overflow:auto;padding:18px;background:#101b20f2;border:1px solid #d7a85f;color:#f8f1df;box-shadow:0 14px 55px #000b;font:14px system-ui}#arcade-garage-panel h2{margin:0 0 5px;font-size:22px}#arcade-garage-panel p{margin:0 0 12px;color:#c5d0cc}#arcade-garage-panel .garage-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid #ffffff26}#arcade-garage-panel small{display:block;color:#bdc9c5}#arcade-garage-panel button{padding:8px 10px;border:1px solid #d3aa68;background:#27383c;color:#fff;cursor:pointer}#arcade-garage-panel button:disabled{opacity:.45;cursor:default}";document.head.append(arcadeGarageStyle);
    function arcadeGaragePosition(edge,distance,lane=0){const p=arcadeEdgePosition(edge,distance,lane);if(!p)return null;return{...p,y:terrainHeight(course,p.x,p.z)}}
    function arcadeLabelGarage(group,lane){const label=new THREE.Mesh(arcadeGarageSignGeometry,arcadeGarageSignMaterial);label.position.set(Math.sign(lane)*4.27,4.6,0);label.rotation.y=Math.sign(lane)*Math.PI/2;group.add(label)}
    function arcadeGarageSite(edge,fraction,preferredSide){
      const total=arcadeEdgeData(edge).total;
      for(const offset of [0,.12,-.12,.24,-.24])for(const side of [preferredSide,-preferredSide]){
        const progress=total*clamp(fraction+offset,.15,.85),lane=side*((Number(edge.width)||17)*.5+9),pos=arcadeGaragePosition(edge,progress,lane);
        if(!pos)continue;
        // A garage must have an accessible ground-level approach; V3 bridges
        // and steep cuts cannot host the existing roadside garage prefab.
        if(course?.generatorVersion===ROAD_V3_VERSION){
          const deck=arcadeEdgePosition(edge,progress,0);
          const land=terrainHeight(course,deck.x,deck.z);
          if(!Number.isFinite(deck?.y)||Math.abs(deck.y-land)>2.5||Math.abs(deck.grade)>.06)continue;
        }
        const blocked=(course.edges??[]).some(other=>{const nearest=arcadeNearestOnEdge(other,pos);return nearest&&nearest.distance<(Number(other.width)||17)*.5+5.5})||
          (course.depots??[]).some(depot=>Math.hypot(pos.x-depot.x,pos.z-depot.z)<depot.radius+12)||
          (course.roundabouts??[]).some(junction=>junction.center&&Math.hypot(pos.x-junction.center.x,pos.z-junction.center.z)<junction.radius+10);
        if(!blocked)return{progress,lane,pos};
      }
      return null;
    }
    function arcadeBuildGarages(){
      if(!arcadeGarageEnabled||!arcadeRoadsideMode()||arcadeGarageCourse===course)return;
      arcadeGarageCourse=course;arcadeGarageStops=[];arcadeGarageRoot.clear();if(arcadeGarageRoot.parent!==dynamicRoot)dynamicRoot.add(arcadeGarageRoot);
      const eligibleEdges=(course.edges??[]).filter(edge=>edge.surface==="paved"&&edge.type!=="roundabout"&&!String(edge.type||"").includes("ramp")&&Number(edge.width||0)<=32);
      for(let index=0;index<eligibleEdges.length;index++){
        const edge=eligibleEdges[index],seed=hashText(`${course.seed}:roadside-garage:${edge.id}`);if(course.endless?(edge.optional||edge.sectionIndex<0||edge.sectionIndex%3!==2):(edge.id!=="trunk-edge-1"&&seed%6!==0))continue;
        const data=arcadeEdgeData(edge);if(data.total<100)continue;
        const site=arcadeGarageSite(edge,course.endless?.72:.24+((seed>>>8)%520)/1000,(seed>>>19)&1?1:-1);if(!site)continue;const {progress,lane,pos}=site;
        const group=new THREE.Group(),{paint,roof,sign,dark}=arcadeGarageMaterials;
        const add=(mat,w,h,d,x,y,z)=>{const mesh=new THREE.Mesh(arcadeTrafficGeometry,mat);mesh.scale.set(w,h,d);mesh.position.set(x,y,z);group.add(mesh)};
        add(paint,8,3.6,6,0,2,0);add(roof,8.5,.45,6.5,0,4,0);add(dark,2.4,2.5,.2,-2,1.45,3.08);add(dark,2.4,2.5,.2,2,1.45,3.08);add(sign,4.8,.7,.2,0,4.9,3.25);
        arcadeLabelGarage(group,lane);group.position.set(pos.x,pos.y,pos.z);group.rotation.y=pos.heading;group.visible=false;arcadeGarageRoot.add(group);arcadeGarageStops.push({id:`roadside-garage:${edge.id}`,edge,progress,lane,x:pos.x,z:pos.z,group});
      }
      // An authored detached garage is a legitimate roadside service stop.
      // Reuse the existing garage UI and transaction rules; the GLB supplies
      // the actual building, so no duplicate primitive shop is rendered.
      if(course.endless)for(const town of course.towns??[]){
        const parcel=town.parcels.find(p=>p.assetId==='Garage_Detached');
        if(!parcel)continue;
        const group=new THREE.Group();group.name=`LH_TOWN_GARAGE_${town.id}`;
        group.position.set(parcel.x,parcel.y,parcel.z);group.visible=false;
        arcadeGarageRoot.add(group);
        arcadeGarageStops.push({id:`town-garage:${town.id}`,edge:course.edges.find(e=>e.id===town.roadIds[1]),
          progress:parcel.progress,lane:0,x:parcel.x,z:parcel.z,group});
      }
      if(!arcadeGarageStops.length&&!course.endless){
        const edges=eligibleEdges,start=hashText(`${course.seed}:roadside-garage:fallback`)%Math.max(1,edges.length);
        for(let step=0;step<edges.length&&!arcadeGarageStops.length;step++){
          const edge=edges[(start+step)%edges.length],data=arcadeEdgeData(edge);if(data.total<100)continue;
          const site=arcadeGarageSite(edge,.5,1);if(!site)continue;const {progress,lane,pos}=site;
          const group=new THREE.Group(),{paint,roof,sign,dark}=arcadeGarageMaterials;
          const add=(mat,w,h,d,x,y,z)=>{const mesh=new THREE.Mesh(arcadeTrafficGeometry,mat);mesh.scale.set(w,h,d);mesh.position.set(x,y,z);group.add(mesh)};
          add(paint,8,3.6,6,0,2,0);add(roof,8.5,.45,6.5,0,4,0);add(dark,2.4,2.5,.2,-2,1.45,3.08);add(dark,2.4,2.5,.2,2,1.45,3.08);add(sign,4.8,.7,.2,0,4.9,3.25);
          arcadeLabelGarage(group,lane);group.position.set(pos.x,pos.y,pos.z);group.rotation.y=pos.heading;group.visible=false;arcadeGarageRoot.add(group);arcadeGarageStops.push({id:`roadside-garage:${edge.id}`,edge,progress,lane,x:pos.x,z:pos.z,group});
        }
      }
    }
    function arcadeNearestGarage(position){if(!arcadeGarageEnabled)return null;let nearest=null;for(const stop of arcadeGarageStops){const distance=Math.hypot(position.x-stop.x,position.z-stop.z);if(distance<18&&(!nearest||distance<nearest.distance))nearest={stop,distance}}return nearest}
    let arcadeLastGarageCull=-Infinity;
    function arcadeCullGarages(now){if(now-arcadeLastGarageCull<250)return;arcadeLastGarageCull=now;const position=readTruck().position;for(const stop of arcadeGarageStops){const dx=stop.x-position.x,dz=stop.z-position.z;stop.group.visible=dx*dx+dz*dz<650*650}}
    function arcadeShowGarage(focusItem=null){
      // Physical garage spawning remains disabled. The paused workshop uses the same catalog.
      if(!arcadeGarageEnabled&&!isContinuousFreight())return;
      const wasHidden=arcadeGaragePanel.hidden,restoreFocus=wasHidden||arcadeGaragePanel.contains(document.activeElement),scrollTop=arcadeGaragePanel.scrollTop;
      if(wasHidden){releaseDrivingInput();forwardBoost.clearTaps();arcadeScore.tick(0,{active:false})}
      const save=arcadeUpgradeState(),upgrades=save.upgrades||{},cash=Number(save.cash)||0,saveAvailable=arcadeSaveWritable()&&!freightStorageConflict;
      arcadeGaragePanel.innerHTML="";const title=document.createElement("h2");title.textContent="ROADSIDE GARAGE";const summary=document.createElement("p");summary.textContent=saveAvailable?`Available cash $${cash.toLocaleString()} · Driving is paused while you shop.`:"Save unavailable · Upgrades cannot be purchased. Driving is paused.";arcadeGaragePanel.append(title,summary);
      for(const item of arcadeGarageCatalog){const level=Math.max(0,Number(upgrades[item.id])||0),cost=Math.round(item.base*Math.pow(1.65,level)),row=document.createElement("div");row.className="garage-row";const info=document.createElement("div"),name=document.createElement("b"),description=document.createElement("small"),button=document.createElement("button");name.textContent=`${item.label} · LEVEL ${level}/${item.max}`;description.textContent=item.description;info.append(name,description);button.dataset.upgrade=item.id;button.textContent=level>=item.max?"MAX":`UPGRADE $${cost}`;button.disabled=!saveAvailable||freightStorageConflict||level>=item.max||cash<cost;button.addEventListener("click",()=>{const latest=arcadeUpgradeState(),nextCash=Number(latest.cash)||0,nextLevel=Number(latest.upgrades?.[item.id])||0;if(freightStorageConflict||isContinuousFreight()&&(latest.freightLedger?.revision??0)!==freightRevision||nextLevel!==level||nextCash<cost){arcadeShowGarage(item.id);return}if(nextLevel>=item.max)return;latest.cash=nextCash-cost;latest.upgrades={...(latest.upgrades||{}),[item.id]:nextLevel+1};try{if(!arcadeSaveWritable())throw Error("Save unavailable");localStorage.setItem("longhaul-campaign-v1",JSON.stringify(latest));arcadeCachedSave=latest;arcadeConfiguredRun="";arcadeApplyUpgrades();arcadeShowGarage(item.id)}catch{toast("Garage save unavailable","bad",1600)}});row.append(info,button);arcadeGaragePanel.append(row)}
      const close=document.createElement("button");close.textContent="CLOSE · F TO DRIVE";close.addEventListener("click",closeArcadeGarage);arcadeGaragePanel.append(close);arcadeGaragePanel.hidden=false;arcadeGaragePanel.scrollTop=scrollTop;if(restoreFocus){const target=focusItem?arcadeGaragePanel.querySelector(`button[data-upgrade="${focusItem}"]:not(:disabled)`):arcadeGaragePanel;(target||close).focus({preventScroll:true})}
    }
    const arcadeOriginalInteractionPrompt=interactionPrompt;
    interactionPrompt=function(){const base=arcadeOriginalInteractionPrompt();if(!arcadeRoadsideMode()||currentScene()!=="driving")return base;const state=readTruck(),run=readRun(),garage=arcadeNearestGarage(state.position),depot=nearestDepot(course,state.position);if(!garage||depot&&depot.distance<=depot.depot.radius+6||(state.tipped||(meters.get("fuel")?.value??0)<=.01||run.stuckSeconds>2.8))return base;return Math.abs(state.speed)>1.1?"Brake to a full stop at the garage":arcadeGaragePanel.hidden?"F · Open roadside garage":"F · Close roadside garage"};
    const arcadeOriginalHandleInteraction=handleInteraction;
    handleInteraction=function(state,run,condition,surface){if(arcadeRoadsideMode()){const garage=arcadeNearestGarage(state.position),depot=nearestDepot(course,state.position),atDepot=depot&&depot.distance<=depot.depot.radius+6,needsRecovery=(state.tipped||condition.fuel<=.01||run.stuckSeconds>2.8);if(garage&&!atDepot&&!needsRecovery){if(Math.abs(state.speed)>1.1){toast("Stop at the garage to upgrade","bad",1500);return}if(arcadeGaragePanel.hidden)arcadeShowGarage();else closeArcadeGarage();audio.click();return}}arcadeOriginalHandleInteraction(state,run,condition,surface)};
    postTickGameplay=function(surface,dt){
      if(course){arcadeApplyUpgrades();const delivery=readDelivery(),deliveryCheckPending=delivery.lastCheck&&delivery.lastCheck.sequence!==lastDeliverySequence,run=readRun();if(run.status==="running"&&!deliveryCheckPending&&(course.geography||(meters.get("remaining-time")?.value??1)>0))arcadeTrafficUpdate(dt);else arcadeTrafficRoot.visible=false;arcadeBuildGarages()}
      if(!arcadeGaragePanel.hidden&&!isContinuousFreight()&&Math.abs(readTruck().speed)>1.1)arcadeGaragePanel.hidden=true;
      arcadeOriginalPostTick(surface);
      arcadeSettleFailedRun();
      arcadeSettleRoadsideRun();
    };

    // Visual-first arcade display and procedural title vehicle.
    const arcadeOverlay=document.createElement("div");arcadeOverlay.id="arcade-overlay";arcadeOverlay.innerHTML='<div class="arcade-stat">⛽ <b id="arcade-fuel">100%</b></div><div class="arcade-stat">⚡ <b id="arcade-boost">W ×2 / ↑ ×2</b></div><div class="arcade-stat">↗ <b id="arcade-distance">0 mi</b></div><div class="arcade-stat">＄ <b id="arcade-earnings">$0</b></div><div id="arcade-flash" aria-live="polite"></div>';document.getElementById("game-stage").append(arcadeOverlay);
    function arcadeFlashBonus(message){if(window.LongHaulRoadtrip?.notify(message,2000))return;const el=document.getElementById("arcade-flash");el.textContent=message;el.classList.remove("active");void el.offsetWidth;el.classList.add("active")}
    // Title/Loading visuals belong to the canonical Presentation preview host.
    let arcadeLastHud=0;
    function arcadeVisualFrame(now){
      const view=currentScene();
      if(view!=="driving")arcadeGaragePanel.hidden=true;
      const playing=view==="driving"&&!launchIntro.active;arcadeOverlay.classList.toggle("active",playing);
      if(playing&&now-arcadeLastHud>=66){arcadeLastHud=now;const run=readRun(),fuel=meters.get("fuel")?.value??0,intent=engine.n.coreInput.getIntent(),distance=run.distance||0;
        document.getElementById("arcade-fuel").textContent=Math.ceil(fuel)+"%";
        document.getElementById("arcade-boost").textContent=forwardBoost.remaining>0?`${forwardBoost.remaining.toFixed(1)}s`:forwardBoost.cooldown>0?`RECHARGE ${forwardBoost.cooldown.toFixed(1)}s`:intent.boost?"ACTIVE":"W ×2 / SPACE";
        document.getElementById("arcade-distance").textContent=(distance/1609.344).toFixed(2)+" mi";
        document.getElementById("arcade-earnings").textContent="$"+arcadeBonuses}
    }
