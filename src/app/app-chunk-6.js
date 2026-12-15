    function packagePayload(value){return{schema:"long-haul.course-package/1",packageId:value.packageId,seed:value.seed,generatorVersion:value.generatorVersion,routeField:{origin:value.origin,hub:value.hub,nodes:value.nodes,markers:[...value.nodes.map(node=>({id:node.id,kind:node.id==="origin"?"origin":"route-node",x:node.x,z:node.z})),...value.depots.map(depot=>({id:depot.id,kind:"depot",x:depot.x,z:depot.z,radius:depot.radius,metadata:{name:depot.name,branchId:depot.branchId}}))],corridors:value.edges,branches:value.branches,optionalRoads:value.optionalRoads??[],roundabouts:value.roundabouts??[],routeChoices:value.routeChoices??[],signs:value.signs},world:{cellSize:CELL_SIZE,activeRadius:ACTIVE_RADIUS,extent:"infinite",bounds:{mode:"infinite"},courseBounds:value.bounds,recipes:{wildlife:value.wildlife},initialPatches:[]},delivery:{candidateDepotIds:value.depots.map(d=>d.id),validDepotId:value.validDepotId},scoring:{parTimeSeconds:value.scoring.parTimeSeconds,parDistance:value.scoring.parDistance}}}
    function campaignAttemptWasSettled(save,attemptId){return typeof attemptId==="string"&&["completedCampaignAttempts","failedCampaignAttempts"].some(key=>Array.isArray(save?.[key])&&save[key].includes(attemptId))}
    const CAMPAIGN_ACTIVE_SESSION_KEY="longhaul-active-campaign",CAMPAIGN_RETIRED_SESSION_KEY="longhaul-retired-campaign-attempt";
    let campaignLaunch=null;
    function campaignUrl(active){
      try{const url=new URL(location.href);if(active)url.searchParams.set("campaign","1");else url.searchParams.delete("campaign");history.replaceState(history.state,"",url.pathname+url.search+url.hash)}catch{}
    }
    function activateCampaignLaunch(){
      if(!campaignLaunch?.route)return false;
      try{sessionStorage.setItem(CAMPAIGN_ACTIVE_SESSION_KEY,JSON.stringify(campaignLaunch));}catch{}
      campaignUrl(true);return true;
    }
    // Terminal attempts are retired even when durable campaign storage is unavailable.
    function retireCampaignLaunch(attemptId=campaignLaunch?.attemptId){
      if(typeof attemptId!=="string"||!attemptId)return false;
      let active=null;try{active=JSON.parse(sessionStorage.getItem(CAMPAIGN_ACTIVE_SESSION_KEY)||"null")}catch{}
      const matches=!active?.attemptId||active.attemptId===attemptId;
      try{sessionStorage.setItem(CAMPAIGN_RETIRED_SESSION_KEY,attemptId)}catch{}
      if(matches){try{sessionStorage.removeItem(CAMPAIGN_ACTIVE_SESSION_KEY)}catch{}campaignUrl(false)}
      return matches;
    }
    if(new URLSearchParams(location.search).get("campaign")==="1"){
      try{campaignLaunch=JSON.parse(sessionStorage.getItem(CAMPAIGN_ACTIVE_SESSION_KEY)||"null")}catch{}
      if(!campaignLaunch?.route){campaignLaunch=null;try{sessionStorage.removeItem(CAMPAIGN_ACTIVE_SESSION_KEY)}catch{}campaignUrl(false)}
    }
    if(campaignLaunch?.attemptId){
      let retired=false,settled=false;
      try{retired=sessionStorage.getItem(CAMPAIGN_RETIRED_SESSION_KEY)===campaignLaunch.attemptId}catch{}
      try{const save=JSON.parse(localStorage.getItem("longhaul-campaign-v1")||"null");settled=campaignAttemptWasSettled(save,campaignLaunch.attemptId)}catch{}
      if(retired||settled){const attemptId=campaignLaunch.attemptId;retireCampaignLaunch(attemptId);campaignLaunch=null}
    }
    if(campaignLaunch?.route&&(typeof campaignLaunch.attemptId!=="string"||!campaignLaunch.attemptId)){campaignLaunch.attemptId=globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random().toString(36).slice(2)}`;activateCampaignLaunch()}
    let campaignAutoStarted=false;
    const phases=["Choosing course","Building roads","Placing depots","Shaping terrain","Growing forests","Adding wildlife","Preparing truck","Checking course","Ready"];
    $("#phase-list").innerHTML=phases.map(phase=>`<div class="phase" data-phase="${phase}">${phase}</div>`).join("");
    // Title observes the same world composition without owning gameplay state.
    let menuWorld=null, menuWorldSerial=0;
    function menuCheckpointIdentity(saved){return saved?JSON.stringify(saved):null}
    function worldObserver(){return menuWorld&&menuWorld.course===course&&menuWorld.observer?menuWorld.observer:readTruck()}
    function worldPresentationActive(){const view=currentScene();return Boolean(course&&truckRig&&engine.n.coreWorld.getWorldDefinition(WORLD_ID)&&(view==='driving'||view==='generating'||view==='title'&&menuWorld?.ready))}
    function menuWorldMatches(seed,saved){return Boolean(menuWorld&&menuWorld.course===course&&menuWorld.seed===seed&&menuWorld.quality===settings.quality&&!menuWorld.failed&&menuWorld.client===patchClient&&menuWorld.checkpointIdentity===menuCheckpointIdentity(saved)&&!campaignLaunch?.course)}
    function startGeneration(seed,reuseCourse=false,exitId="start"){if(generation&&!generation.ready&&!generation.error)return;const current=engine.n.coreScene.getCurrentScene()?.id;if(!["title","dispatch","paused","results","loss","driving"].includes(current))return;const adoptedWorld=current==="title"&&menuWorldMatches(seed,freightResumeCheckpoint)?menuWorld:null;if(!adoptedWorld)clearWorld(false);window.LongHaulAsyncLoading?.begin({kind:"course"});resultTransitioned=false;lossTransitioned=false;lastDeliverySequence=0;lastPenaltyCount=0;activeContacts.clear();runSerial+=1;runKey=`${seed}:${runSerial}`;transition(exitId,{seed});generation={seed,reuseCourse:reuseCourse&&course,adoptedWorld,phaseIndex:0,initialCells:[],cursor:0,error:null};if(adoptedWorld){adoptedWorld.adopted=true;generation.generatedCourse=adoptedWorld.course}else if(generation.reuseCourse)generation.generatedCourse=course;$("#course-code").textContent=`Course ${seedCode(seed)}`;updateLoadingUi()}
    let patchClient=null;
    // The same preparation owner and World registration are used for title and play.
    function initialWorldCells(value){const cells=[],cx=Math.floor(value.origin.x/CELL_SIZE),cz=Math.floor(value.origin.z/CELL_SIZE);for(let z=-ACTIVE_RADIUS;z<=ACTIVE_RADIUS;z++)for(let x=-ACTIVE_RADIUS;x<=ACTIVE_RADIUS;x++)cells.push(cellFromCoordinates(cx+x,cz+z));return cells}
    function prepareWorldComposition(value){if(patchClient||preparation)throw Error('World composition already exists');const client=patchClient=createPatchWorkerClient(value,{quality:settings.quality});preparation=createLongHaulPatchPreparation(N,{id:`long-haul-${value.packageId}`,patchSize:CELL_SIZE,retainRadius:ACTIVE_RADIUS+4,prefetchDistance:0,cacheLimit:104,generationBudget:1,activationBudget:1,generatorVersion:value.generatorVersion,settingsHash:value.seed,generatePatch(request){return client.prepare(cellFromCoordinates(request.x,request.z)).then(patch=>{if(patchClient===client)cellTargetsDirty=true;return patch})}});return client}
    function activatePreparedWorld(value,cells,patches){if(engine.n.coreWorld.getWorldDefinition(WORLD_ID))throw Error('World already registered');preloadedRouteCells=[];for(const patch of patches){const [x,z]=patch.coordinates;preparation.prime({id:patch.cellId,x,z},patch)}engine.n.coreWorld.registerWorld({id:WORLD_ID,seed:value.seed,partition:N.createUniformGridPartition({cellSize:CELL_SIZE,radius:ACTIVE_RADIUS}),surface:N.createFlatWorldSurface(),providers:[createProvider()]});engine.n.coreWorld.setFocus(WORLD_ID,{position:{x:value.origin.x,y:0,z:value.origin.z}});engine.n.coreWorld.updateWorld(WORLD_ID);refreshActiveWorldCells();setCellStreamingTargets(cells);reconcileCells(cells.length);lastCellKey=`${Math.floor(value.origin.x/CELL_SIZE)}:${Math.floor(value.origin.z/CELL_SIZE)}`;registerHorizonWorld()}
    function prepareMenuWorld(seed,saved=null){
      if(menuWorld||course||patchClient||preparation)throw Error('Existing world must be retired before preview');
      const value=generateEndlessCourse(seed,saved),origin=value.origin;
      const reservation={id:++menuWorldSerial,seed,course:value,checkpointIdentity:menuCheckpointIdentity(saved),quality:settings.quality,observer:{position:{x:origin.x,y:terrainHeight(value,origin.x,origin.z)+.85,z:origin.z},heading:origin.heading??Math.PI,velocity:{x:0,y:0,z:0},speed:0},ready:false,failed:false,adopted:false};
      course=value;menuWorld=reservation;
      reservation.cells=initialWorldCells(value);
      reservation.client=prepareWorldComposition(value);
      reservation.promise=(async()=>{
        // Bounded batches share the existing worker pool; no second scheduler.
        const patches=[];for(let i=0;i<reservation.cells.length;i+=4){patches.push(...await Promise.all(reservation.cells.slice(i,i+4).map(cell=>reservation.client.prepare(cell))));if(menuWorld!==reservation||patchClient!==reservation.client)return false}
        reservation.patches=patches;
        activatePreparedWorld(value,reservation.cells,patches);
        buildTruck();
        reservation.ready=true;document.body.classList.add('world-visible');return true;
      })().catch(error=>{reservation.failed=true;reservation.error=String(error);return false});
      return reservation;
    }

    function createResolvedCoursePatch(cell){return createCourseCellDescriptor(course,cell,course?.geography?{terrainSegments:12}:{terrainSegments:16})}
    function createRouteCells(value){const coordinates=new Set();for(const edge of value.edges??[]){for(const sample of edge.samples??[]){const cx=Math.floor(sample.x/CELL_SIZE),cz=Math.floor(sample.z/CELL_SIZE);for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)coordinates.add(`${cx+x}:${cz+z}`)}}return [...coordinates].map(key=>{const [x,z]=key.split(":").map(Number);return cellFromCoordinates(x,z)})}
    function buildGenerationSteps(){const windowSize=(ACTIVE_RADIUS*2+1)**2;return[
      {phase:"Choosing course",async run(){const current=generation,adopted=current.adoptedWorld;if(adopted){if(await adopted.promise&&menuWorld===adopted&&patchClient===adopted.client){current.initialCells=adopted.cells;current.initialPatches=adopted.patches;return}if(generation!==current)return false;clearWorld(false);current.adoptedWorld=null;}if(!current.generatedCourse)current.generatedCourse=(campaignLaunch?.course&&current.seed===campaignLaunch.course.seed)?campaignLaunch.course:generateEndlessCourse(current.seed);course=current.generatedCourse}},
      {phase:"Building roads",run(){const payload=packagePayload(course);courseEnvelope=createLongHaulCourseEnvelope(engine,payload,{game:"The Long Haul"});verifyLongHaulCourseEnvelope(engine,courseEnvelope)}},
      {phase:"Placing depots",run(){engine.n.longHaulCourse.load(course);engine.n.longHaulDelivery.load(course.depots.map(d=>d.id),course.validDepotId)}},
      {phase:"Shaping terrain",run(){if(generation.adoptedWorld)return;prepareWorldComposition(course);generation.initialCells=initialWorldCells(course);generation.initialCursor=0}},
      ...Array.from({length:windowSize},(_,index)=>({phase:index<Math.floor(windowSize*.45)?"Shaping terrain":"Growing forests",run(){const current=generation;if(current.adoptedWorld)return;const client=patchClient,cell=current.initialCells[current.initialCursor++];current.initialPatches??=[];return client.prepare(cell).then(patch=>{if(generation===current)current.initialPatches.push(patch)})}})),
      {phase:"Adding wildlife",run(){engine.n.longHaulWildlife.load(course.wildlife)}},
      {phase:"Preparing truck",run(){const deck=course.seed?.includes('-geo2-')?roadV3GroundContact(course,{x:course.origin.x,z:course.origin.z}):null;
        const ground=deck?.height??terrainHeight(course,course.origin.x,course.origin.z);
        engine.n.longHaulTruck.reset({x:course.origin.x,y:ground+(deck ? .92 : .85),z:course.origin.z,heading:course.endless?course.origin.heading:course.geography?Math.atan2(course.edges[0].samples[1].x-course.origin.x,course.edges[0].samples[1].z-course.origin.z):Math.PI});if(!generation.adoptedWorld||!truckRig)buildTruck();meters.reset();if(!course.geography){const contract=["standard","fragile","express"].includes(window.longHaulContract)?window.longHaulContract:"standard";course.contractId=contract;meters.spend("remaining-time",contract==="fragile"?30:contract==="express"?120:0,"contract-time-limit",{allowLockedOverride:true})}engine.n.longHaulRun.reset();arcadeApplyUpgrades()}},
      {phase:"Checking course",run(){if(generation.adoptedWorld)return;activatePreparedWorld(course,generation.initialCells,generation.initialPatches)}},
      ...Array.from({length:windowSize},()=>({phase:"Checking course",run(){reconcileCells(1)}})),
      {phase:"Checking course",run(){const expected=(ACTIVE_RADIUS*2+1)**2;if(activeWorldCells.length!==expected||cellHosts.size<expected){reconcileCells(9);return false}lastCellKey=`${Math.floor(course.origin.x/CELL_SIZE)}:${Math.floor(course.origin.z/CELL_SIZE)}`;buildWildlife()}},
      {phase:"Checking course",run(){const warm=new THREE.Group(),geometry=geometries.box.clone();geometry.setAttribute("color",new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*3).fill(.5),3));for(const material of [...Object.values(materials),_lhUnifiedHorizonMaterial,_lhMarkerMaterial,_lhMarkerReflectorMaterial,_lhAsphaltMaterial,_lhWhiteLineMaterial,_lhYellowLineMaterial]){warm.add(new THREE.Mesh(geometry,material),new THREE.InstancedMesh(geometry,material,1))}const owned={geometries:[],materials:[],textures:[]};warm.add(createSign({x:0,z:0,heading:0,title:"",subtitle:"",color:"#fff"},owned));scene.add(warm);return renderer.compileAsync(scene,camera).finally(()=>{warm.removeFromParent();warm.traverse(o=>{if(o.isInstancedMesh)o.dispose()});geometry.dispose();for(const key of ["materials","textures","geometries"])for(const value of owned[key])value.dispose()})}},
      {phase:"Ready",run(){
        const complete=()=>{
          document.body.classList.add("world-visible");
          meters.setLocked("remaining-time",true,"cinematic");
          generation.reusedMenuWorld=Boolean(generation.adoptedWorld);
          generation.adoptedWorld=null;generation.initialPatches=[];
          menuWorld=null; // actual player pose and simulation take ownership now
          beginLaunchIntro();
          // A newer NexusEngine Scene Kit may supply the native async API.
          // The currently pinned kit uses its existing transition contract.
          const scenes=engine.n.coreScene;
          const advance=typeof scenes.loadScene==="function"
            ? scenes.loadScene("driving",{
                transitionId:"long-haul-load-"+runSerial,
                hostBinding:{id:"long-haul-three",
                  canLoad:scene=>scene?.kind==="web-three-scene",
                  load:async t=>({mounted:true,sceneId:t.toSceneId}),
                  unload:()=>({unloaded:true}),
                  discard:()=>({discarded:true})
                }
              })
            : transition("ready",{packageId:course.packageId});
          return Promise.resolve(advance).then(()=>{generation.ready=true;});
        };
        // Keep CoreScene authoritative: asynchronous preparation and the
        // minimum-duration trailer reveal finish before requesting its
        // established scene transition. Keep the legacy transition fallback.
        const loader=window.LongHaulAsyncLoading;
        return loader?.getState().kind==="course"
          ? loader.finish({commit:complete,phaseText:"ROAD READY"})
          : complete();
      }}
    ]}
    function stepGeneration(){
      if(!generation||generation.error||generation.ready||generation.pending)return;
      const current=generation;if(!current.steps)current.steps=buildGenerationSteps();const unit=current.steps[current.cursor];if(!unit)return;
      const finish=value=>{if(generation!==current||value===false)return;current.cursor++;current.phaseIndex=phases.indexOf(unit.phase);updateLoadingUi()};
      try{const value=unit.run();if(value?.then){current.pending=true;value.then(finish).catch(error=>{if(generation===current){current.error=error;showBootError(error)}}).finally(()=>{current.pending=false})}else finish(value)}catch(error){current.error=error;showBootError(error)}
    }
    function updateLoadingUi(){const total=generation?.steps?.length||20;const done=generation?.cursor||0;const ratio=clamp(done/total,0,1);window.LongHaulAsyncLoading?.report?.(undefined,{progress:ratio,phase:generation?.steps?.[generation.cursor]?.phase||"Ready"});$("#progress-fill").style.width=`${Math.round(ratio*100)}%`;$("#progress-percent").textContent=`${Math.round(ratio*100)}%`;const phase=generation?.steps?.[generation.cursor]?.phase||"Ready";$("#phase-detail").textContent=phase;for(const element of $$(".phase")){const index=phases.indexOf(element.dataset.phase);element.classList.toggle("done",index<generation.phaseIndex||phase==="Ready");element.classList.toggle("active",element.dataset.phase===phase)}}

    function clearWorld(clearCourse=true){menuWorld=null;resetArcadeOverhaul();forwardBoost.reset();resetScrapeSparks();patchClient?.dispose();patchClient=null;activeContacts.clear();clearHorizonWorld?.();try{if(engine.n.coreWorld.getWorldDefinition(WORLD_ID))engine.n.coreWorld.removeWorld(WORLD_ID)}catch{}for(const id of [...cellHosts.keys()])releaseCell(id);resetCellStreamingQueues();cellRoot.clear();dynamicRoot.clear();for(const id of ["tree-trunks","tree-crowns-a","tree-crowns-b","grass"]){try{batches.retainCells(id,[]);flushBatch(id)}catch{}}truckRig=null;wildlifeRig=null;preparation=null;preloadedRouteCells=[];lastCellKey="";mapOpen=false;updateMapPanel();document.body.classList.remove("world-visible","preview-world-visible","driving","final-minute");if(clearCourse){course=null;courseEnvelope=null}engine.n.longHaulCourse.reset();engine.n.longHaulDelivery.reset();engine.n.longHaulWildlife.reset();engine.n.longHaulRun.reset();meters.reset()}

    const keys=Object.create(null),pressed=new Set(),forwardBoost=createForwardBoost();window.addEventListener("keydown",event=>{if(currentScene()!=="driving"&&currentScene()!=="paused")return;
      if(event.target instanceof Element&&(event.target.closest("input,select,textarea,[contenteditable=true]")||(["Space","Enter"].includes(event.code)&&event.target.closest("button,a[href]"))))return;
      if(Object.values(LONG_HAUL_BINDINGS).some(codes=>codes.includes(event.code)))event.preventDefault();
      setDrivingControl(event.code,true,{repeat:event.repeat});
    },{passive:false});
    window.addEventListener("keyup",event=>setDrivingControl(event.code,false));
    function consume(code){if(!pressed.has(code))return false;pressed.delete(code);return true}
