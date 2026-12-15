    function postTickGameplay(surface){if(course?.endless)return;const state=readTruck();const run=readRun();const delivery=readDelivery();const wildlife=readWildlife();const condition={fuel:meters.get("fuel")?.value??0,truck:meters.get("truck-condition")?.value??0,cargo:meters.get("cargo-condition")?.value??0,time:meters.get("remaining-time")?.value??0};
      if(delivery.lastCheck&&delivery.lastCheck.sequence!==lastDeliverySequence){lastDeliverySequence=delivery.lastCheck.sequence;if(delivery.lastCheck.accepted&&run.status==="running"&&(course?.geography||condition.time>0)&&condition.cargo>0&&condition.truck>0&&(!run.recoveryUsed||(!state.tipped&&condition.fuel>0&&run.stuckSeconds<=10))){bankArcadeScore("DELIVERY");const op="delivery:complete";const result=applyLongHaulOperationOnce(engine,runKey,op,()=>buildRunResult(course,run,delivery,meters));if(result.applied){const finalResult=result.result??result.value??buildRunResult(course,run,delivery,meters);engine.n.longHaulTruck.teleport({x:state.position.x,z:state.position.z,heading:state.heading,speed:0});engine.n.longHaulRun.complete(finalResult);meters.setLocked("remaining-time",true,"delivery-complete");toast("Delivery accepted","good",2800);audio.good()}}else if(delivery.lastCheck.accepted){/* The run has already expired or failed; do not award a delivery. */}else if(delivery.lastCheck.duplicate){toast("This yard already rejected the load","bad",1800)}else{const op=`depot:${delivery.lastCheck.depotId}:check`;const result=applyLongHaulOperationOnce(engine,runKey,op,()=>({seconds:20}));if(result.applied){engine.n.longHaulRun.penalty({id:op,kind:"wrong-depot",label:"Wrong yard",seconds:20,collision:false});toast("Wrong yard · +20s","bad",2600);audio.wrong()}}}
      const latestRun=readRun();if(latestRun.status==="completed"&&latestRun.result&&!resultTransitioned){resultTransitioned=true;bankArcadeScore("DELIVERY");mapOpen=false;updateMapPanel();transition("complete",{result:latestRun.result});showResults(latestRun.result)}if(latestRun.status==="running"){if(!course?.geography&&condition.time<=0)engine.n.longHaulRun.fail("Time ran out before the freight reached its yard.");else if(condition.cargo<=0)engine.n.longHaulRun.fail("The freight was destroyed before delivery.");else if(condition.truck<=0)engine.n.longHaulRun.fail("The truck could not continue after the damage.");else if(condition.fuel<=0&&latestRun.recoveryUsed)engine.n.longHaulRun.fail("The truck ran dry after roadside recovery.");}const finalRun=readRun();if(finalRun.status==="failed"&&!lossTransitioned){lossTransitioned=true;resetArcadeCombo("RUN ENDED");engine.n.longHaulTruck.teleport({x:state.position.x,z:state.position.z,heading:state.heading,speed:0});meters.setLocked("remaining-time",true,"run-failed");mapOpen=false;updateMapPanel();transition("fail",{reason:finalRun.failureReason});$("#loss-reason").textContent=finalRun.failureReason;audio.wrong()}}

    let lastStreamingPlanKey="",lastTerrainCoverageKey="",streamingQueued=0;
    function updateWorldStreaming(){
      if(!course||!preparation||!engine.n.coreWorld.getWorldDefinition(WORLD_ID))return;
      const state=worldObserver(),cx=Math.floor(state.position.x/CELL_SIZE),cz=Math.floor(state.position.z/CELL_SIZE),direction=Math.round(state.heading/(Math.PI/4)),pace=Math.min(4,Math.floor(Math.abs(state.speed||0)/25)),planKey=`${pace}:${cx}:${cz}:${direction}:${settings.quality}`;
      if(planKey!==lastStreamingPlanKey){
        lastStreamingPlanKey=planKey;const plan=createCellStreamingPlan({position:state.position,heading:state.heading,cellSize:CELL_SIZE,activeRadius:ACTIVE_RADIUS,quality:settings.quality});
        // Reorder the bounded frontier along the future road, including blind bends.
        if(pace>=2&&course.endless){
          const s=endlessHighwayProgress(course,state.position);
          const target=endlessHighwayPoint(course,s+pace*127);
          const dist=([x,z])=>(x+.5-target.x/CELL_SIZE)**2+(z+.5-target.z/CELL_SIZE)**2;
          plan.frontierCoordinates.sort((a,b)=>Math.min(5,dist(a))-Math.min(5,dist(b)));
        }
        const desired=plan.desiredCoordinates.map(([x,z])=>cellFromCoordinates(x,z)),frontier=plan.frontierCoordinates.map(([x,z])=>cellFromCoordinates(x,z));
        preparation.setFocus({position:state.position,velocity:state.velocity,forward:plan.forward});
        const targets=[...desired.map(cell=>({id:cell.id,x:cell.coordinates[0],z:cell.coordinates[1],priority:0,reason:"active"})),...frontier.map((cell,i)=>({id:cell.id,x:cell.coordinates[0],z:cell.coordinates[1],priority:20+i,reason:"visual-ring"}))];
        streamingQueued=preparation.updateDesired(targets).queued;setCellStreamingTargets([...desired,...frontier]);
      }
      if(streamingQueued&&patchClient.getState().pending<2)streamingQueued=preparation.pump({maximum:1}).queued;
      const key=`${cx}:${cz}`;
      if(key!==lastCellKey){const desired=[];for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)desired.push(cellFromCoordinates(cx+x,cz+z));
        if(desired.every(cell=>preparation.hasPatch(cell.id))){engine.n.coreWorld.setFocus(WORLD_ID,{position:state.position});engine.n.coreWorld.updateWorld(WORLD_ID);refreshActiveWorldCells();lastCellKey=key;}}
      const reconciled=reconcileCells(3);if(reconciled.realized||reconciled.released||key!==lastTerrainCoverageKey){updateNearTerrainBounds();lastTerrainCoverageKey=key}
    }
