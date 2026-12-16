    function spendCargoDamage(amount,reason){const multiplier=course&&!course.geography&&course.contractId==="fragile"?2:1;return meters.spend("cargo-condition",amount*multiplier,reason)}
    function spendTruckDamage(amount,reason){const armor=clamp(Number((arcadeCachedSave??=arcadeUpgradeState()).upgrades?.armor)||0,0,5),damage=Math.max(0,amount)*(1-armor*.08);meters.spend("truck-condition",damage,reason);return damage}
    function currentScene(){return engine.n.coreScene.getCurrentScene()?.id??"boot"}
    function surfaceAt(position){
      if(!course)return{surface:"off-road",grip:.38,road:null,height:0};
      const v3=course.generatorVersion===ROAD_V3_VERSION;
      const deck=v3?roadV3GroundContact(course,position,readDynamics().suspension.travel):null;
      const road=deck?.road??nearestRoad(course,position);
      if(v3&&course.endless)return RoadResponse.roadContact(road,!!deck,deck?.height??terrainHeight(course,position.x,position.z),RoadRescue.terrain());
      const onRoad=v3?Boolean(deck):Boolean(road&&road.distance<=road.edge.width*.55+1.4);
      const shoulder=Boolean(road&&!onRoad&&road.distance<=road.edge.width*.85+5);
      const material=road?.edge?.surface??(road?.edge?.type==="rough-shortcut"?"dirt":"paved");
      const roadGrip=material==="paved"?(road?.edge?.roadClass==="paved-highway"?1.06:1):material==="gravel"?.8:.64;
      return{surface:onRoad?"road":shoulder?"shoulder":"off-road",grip:onRoad?roadGrip:shoulder?.58:.36,
        road,height:deck?.height??terrainHeight(course,position.x,position.z),material,cellId:null};
    }
    function groundSample(position){
      const roadContact=roadV3GroundContact(course,position,readDynamics().suspension.travel);
      if(roadContact){
        const edge=roadContact.road.edge;
        if(course.endless){
          const hit=RoadResponse.roadContact(roadContact.road,true,roadContact.height);
          return {...hit,deck:edge.id,normal:roadContact.normal,grip:hit.grip*(1-arcadeWetness*.12)};
        }
        const dry=edge.surface==="gravel"?.8:edge.surface==="dirt"?.64:edge.roadClass==="paved-highway"?1.06:1;
        return{height:roadContact.height,normal:roadContact.normal,deck:edge.id,surface:"road",grip:dry*(1-arcadeWetness*.12)};
      }
      const e=.3,x=position.x,z=position.z,h=truckRenderedGroundHeight(x,z,position.y);
      const nx=truckRenderedGroundHeight(x-e,z,position.y)-truckRenderedGroundHeight(x+e,z,position.y);
      const nz=truckRenderedGroundHeight(x,z-e,position.y)-truckRenderedGroundHeight(x,z+e,position.y);
      const ny=e*2,length=Math.hypot(nx,ny,nz)||1;
      const ground=surfaceAt(position);
      const material=course.endless&&ground.surface==='off-road'?RoadRescue.terrain(ny/length):ground.material;
      return{road:ground.road,height:h,normal:{x:nx/length,y:ny/length,z:nz/length},material,surface:ground.surface,grip:ground.surface==='off-road'&&course.endless?RoadResponse.surfaces[material][0]:ground.grip};
    }
    const worldContactDiagnostics={frames:0,groundCorrections:0,propImpacts:0,lastImpact:null};
    window.LongHaulWorldContact={getState:()=>({...worldContactDiagnostics})};
    function applyWorldContact(previous,dt){
      if(!previous||!course)return;
      const truck=readTruck(),now=truck.position;
      const middle={x:(previous.x+now.x)*.5,z:(previous.z+now.z)*.5};
      const radius=Math.min(80,Math.hypot(now.x-previous.x,now.z-previous.z)+17);
      const collisionCandidates=[...obstacleCandidates(previous,radius),...obstacleCandidates(middle,radius),...obstacleCandidates(now,radius)];
      const obstacles=[...new Map(collisionCandidates.filter(o=>{
        if(o.kind==='roundabout-island')return false;
        if(o.id?.startsWith('authored:') || ['tree','rock'].includes(o.kind)){
          const near=nearestRoad(course,{x:o.x,z:o.z,y:o.y});
          if(near && near.distance<(near.edge?.width??0)*.5+(o.radius??0)+.4 &&
             (!Number.isFinite(o.y)||!Number.isFinite(near.y)||Math.abs(o.y-near.y)<2.5))return false;
        }
        return true;
      }).map(o=>[o.id,o])).values()];
      const result=resolveWorldContact(truck,previous,groundSample,obstacles,{dt,travel:readDynamics().suspension.travel??.92});
      worldContactDiagnostics.frames++;
      if(!result)return;
      engine.n.longHaulTruck.loadSnapshot({...engine.n.longHaulTruck.snapshot(),...result.state});
      if(result.groundHit)worldContactDiagnostics.groundCorrections++;
      if(result.impacts.length){
        worldContactDiagnostics.propImpacts+=result.impacts.length;
        worldContactDiagnostics.lastImpact=result.impacts[0].id;
      }
    }
    function preTickDriving(dt){
      if(skillMenuOpen()){
        if(consumeAction("upgrades")||consumeAction("pause"))closeSkillMenu();
        return surfaceAt(readTruck().position);
      }
      if(!arcadeGaragePanel.hidden){
        if(consumeAction("interact")||consumeAction("pause"))closeArcadeGarage();
        return surfaceAt(readTruck().position);
      }
      if(mapOpen){
        if(consumeAction("map")||consumeAction("pause")){mapOpen=false;updateMapPanel();releaseDrivingInput()}
        return surfaceAt(readTruck().position);
      }
      const state=readTruck(),run=readRun();
      const condition={fuel:meters.get("fuel")?.value??0,truck:meters.get("truck-condition")?.value??0,cargo:meters.get("cargo-condition")?.value??0};
      const center=groundSample(state.position);
      const surface=course.endless&&center.road?{...center}:surfaceAt(state.position);
      const support=course.endless?RoadPhysics.sampleRigSupport(state,center,groundSample,surface.grip):center;
      const ground=support;
      if(course.endless)RoadRescue.sample(state,ground,dt);
      // Resolve panel actions before any fuel use, abilities or driving events.
      if(consumeAction("upgrades")){openSkillMenu();return surface}
      if(consumeAction("pause")){pauseGame();return surface}
      if(consumeAction("map")){mapOpen=true;releaseDrivingInput();updateMapPanel();audio.click();return surface}
      if(consumeAction("retry")){retrySame();return surface}
      if(course.endless){
        if(RoadRescue.control(state,run,condition,surface,dt))return surfaceAt(readTruck().position);
      }else if(consumeAction("interact")){handleInteraction(state,run,condition,surface);if(simulationFrozen())return surface}
      const brake=heldAction(keys,"brake")?1:0,steer=(heldAction(keys,"steerLeft")?1:0)-(heldAction(keys,"steerRight")?1:0);
      const handbrake=heldAction(keys,"handbrake"),drift=heldAction(keys,"drift");
      const rush=forwardBoost.advance(dt,{cancel:Boolean(brake||handbrake||drift||condition.fuel<=0||state.tipped)});
      const power=globalThis.Highway?.effects()??{};
      if(course.endless)RoadRescue.traction(power,ground,state,dt);
      const throttle=heldAction(keys,"throttle")||heldAction(keys,"boost")||rush?1:0,boost=Boolean((rush||heldAction(keys,"boost")&&throttle)&&!brake&&!handbrake&&!drift&&condition.fuel>0),steeringScale=settings.steering/100;
      engine.n.coreInput.setIntent({throttle,brake,steer:steer*steeringScale,handbrake,drift,boost});
      engine.n.longHaulTruck.input({throttle:condition.fuel>0?throttle:0,brake,steer:steer*steeringScale,handbrake,drift,boost,rush,power,pitchControl:throttle-brake,steeringDamage:skillSteeringDamage,surface:ground.classification??surface.surface,wheelSupport:ground.wheels,surfaceGrip:(ground.grip??surface.grip)*(power.grip??1),roadClass:surface.road?.edge.roadClass,roadMaterial:surface.material,groundHeight:ground.height,groundNormal:ground.normal,barrierContacts:obstacleCandidates(state.position,60).filter(obstacle=>obstacle.kind==="roundabout-island"&&verticalContactOverlaps(state.position.y-.92,state.position.y+3.78,obstacle.y,Number.isFinite(obstacle.y)?obstacle.y+(obstacle.height??.75):undefined))});
      engine.n.longHaulCourse.sample(state.position);
      engine.n.longHaulRun.sample({position:state.position,speed:state.speed,surface:ground.classification??surface.surface,trying:Boolean(throttle||brake)});
      if(run.status==="running"&&condition.fuel>0)meters.spend("fuel",arcadeFuelCost(dt,state,throttle,boost)*(power.fuel??1),"truck-motion");
      if(consumeAction("camera")){cameraMode=(cameraMode+1)%2;engine.n.coreCamera.configure({mode:cameraMode?"hood":"chase"});audio.click()}
      updateCameraTarget(state,surface);return surface;
    }
    function preTickIdle(){engine.n.coreInput.setIntent({throttle:0,brake:0,steer:0,handbrake:false,boost:false});const state=readTruck(),ground=course?groundSample(state.position):{height:state.position.y,normal:{x:0,y:1,z:0}};engine.n.longHaulTruck.input({throttle:0,brake:0,steer:0,handbrake:false,boost:false,surface:"road",surfaceGrip:1,groundHeight:ground.height,groundNormal:ground.normal})}
    let roadViewHeight=null,roadViewRun=null,roadViewSpeed=0;
    function updateCameraTarget(state,surface){
      const slip=clamp(Math.atan2(state.lateralSpeed||0,Math.max(4,state.speed)),-1.12,1.12);
      const viewAngle=state.heading+(cameraMode===0&&settings.motion?slip*.48:0);
      if(roadViewRun!==runKey||roadViewHeight==null||Math.abs(roadViewHeight-state.position.y)>5){
        roadViewHeight=state.position.y;roadViewRun=runKey;roadViewSpeed=0;
      }
      const cameraDt=RoadPhysics.STEP;
      const targetHeight=state.position.y+(state.trailer?1.4:0);
      const stiffness=state.grounded?6.7:3.2;
      roadViewSpeed+=(stiffness*stiffness*(targetHeight-roadViewHeight)-2*stiffness*roadViewSpeed)*cameraDt;
      roadViewHeight+=clamp(roadViewSpeed,-9,9)*cameraDt;
      const forward={x:Math.sin(viewAngle),z:Math.cos(viewAngle)},right={x:forward.z,z:-forward.x};const speed=Math.hypot(state.velocity?.x??0,state.velocity?.z??0);let position,look,fov;if(cameraMode===0){let distance=(state.trailer?22:18.3)+Math.abs(slip)*2.3+clamp(speed/48,0,1)*.75;const sideOffset=.85,initialX=state.position.x-forward.x*distance+right.x*sideOffset,initialZ=state.position.z-forward.z*distance+right.z*sideOffset;for(const obstacle of obstacleCandidates(state.position)){const abx=initialX-state.position.x,abz=initialZ-state.position.z,length2=abx*abx+abz*abz||1,t=clamp(((obstacle.x-state.position.x)*abx+(obstacle.z-state.position.z)*abz)/length2,0,1),px=state.position.x+abx*t,pz=state.position.z+abz*t;if(t>.08&&t<.98&&Math.hypot(obstacle.x-px,obstacle.z-pz)<obstacle.radius+1.4)distance=Math.min(distance,Math.max(15,distance*t-3))}const px=state.position.x-forward.x*distance+right.x*sideOffset,pz=state.position.z-forward.z*distance+right.z*sideOffset;position=[px,Math.max(roadViewHeight+8.4,terrainHeight(course,px,pz)+6.5)+clamp(speed/38,0,1)*.45,pz];const reach=14+speed*.18;
      look=[state.position.x+forward.x*reach,roadViewHeight+1.1,state.position.z+forward.z*reach];
      if(surface.road?.edge&&!surface.road.edge.optional&&course.endless){
        const at=endlessHighwayProgress(course,state.position);
        const road=endlessHighwayPoint(course,at+reach);
        look[0]+=clamp(road.x-look[0],-6,6)*.29; look[2]+=clamp(road.z-look[2],-6,6)*.29;
        if(Number.isFinite(road.y))look[1]+=clamp(road.y-state.position.y,-3,3)*.42;
      }
      fov=(settings.fov||58)+clamp(speed/48,0,1)*(settings.motion?11:0)}else{position=[state.position.x-forward.x*13,state.position.y+6.8,state.position.z-forward.z*13];look=[state.position.x+forward.x*42,state.position.y+2.7,state.position.z+forward.z*42];fov=56}position[1]=Math.max(position[1],terrainHeight(course,position[0],position[2])+3.5);if(settings.motion&&surface.road?.edge.type==="rough-shortcut")position[1]+=Math.sin(skillVisualTime*18)*.1*clamp(speed/25,0,1);smoothing.setTarget("player-camera",{position,lookPoint:look,fov,mode:cameraMode?"hood":"chase"})}
    function handleInteraction(state,run,condition,surface){const needsRecovery=run.stuckSeconds>2.8||condition.fuel<=0.01||(surface.surface==="off-road"&&Math.abs(state.speed)<.8);if(needsRecovery&&!run.recoveryUsed){const result=applyLongHaulOperationOnce(engine,runKey,"recovery",()=>({seconds:30}));if(result.applied){forwardBoost.reset();const safe=state.lastSafe;engine.n.longHaulTruck.teleport({x:safe.x,y:safe.y,z:safe.z,heading:safe.heading,speed:0});engine.n.longHaulRun.recovery(safe);engine.n.longHaulRun.penalty({id:"recovery",kind:"recovery",label:"Roadside recovery",seconds:30,collision:false});meters.restore("fuel",16,"recovery");meters.restore("truck-condition",8,"recovery");toast("Roadside recovery · +30s","bad",2600);audio.tone(180,.2,"triangle",.08)}return}const nearest=nearestDepot(course,state.position);if(!nearest||nearest.distance>nearest.depot.radius+6){toast("No receiving gate in range","bad",1400);audio.wrong();return}if(Math.abs(state.speed)>1.1){toast("Stop the truck at the gate","bad",1600);audio.wrong();return}engine.n.longHaulDelivery.check(nearest.depot.id)}
