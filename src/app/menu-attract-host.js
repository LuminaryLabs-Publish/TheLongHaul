/* Title/loading presentation of the canonical World. No preview generator,
 * cell map, worker, physics tick or save writer is owned by this host. */
(()=>{'use strict';
  let error=null, observed=null, lastFrame=null, elapsed=0, adoptedCount=0;
  const currentSeed=()=>menuWorld&&!menuWorld.failed&&menuWorld.checkpointIdentity===null?menuWorld.seed:newSeed();
  function ensureTitleWorld(){
    if(menuWorld&&menuWorld.quality!==settings.quality){clearWorld(true);observed=null;error=null;}
    if(menuWorld?.failed){error=menuWorld.error;clearWorld(true);return;}
    if(menuWorld||error||campaignLaunch?.course||!window.__longHaulBooted)return;
    // A checkpoint is read-only here. Its validated identity is compared again
    // when Start/Resume actually selects the journey.
    const saved=readFreightCheckpoint();
    prepareMenuWorld(saved?.journey.seed??`haul-comet-${newSeed()}`,saved);
  }
  function present(now){
    const view=currentScene();
    if(view==='title')ensureTitleWorld();
    if(window.LongHaulCometOpening?.ownsCamera?.()){
      const reservation=menuWorld;
      if(reservation?.ready&&(view==='title'||view==='generating')){
        cellRoot.visible=dynamicRoot.visible=horizonRoot.visible=true;
        if(view==='title')updateWorldStreaming();
        const observer=worldObserver();
        updateHorizonWorld();updateCloudLayers(observer,now);
      }
      return;
    }
    const reservation=menuWorld;
    const show=Boolean(reservation?.ready&&(view==='title'||view==='generating'));
    if(!show){lastFrame=null;if(view==='driving'){observed=null;error=null;document.body.classList.remove('preview-world-visible');}return;}
    if(observed!==reservation){observed=reservation;elapsed=0;lastFrame=null;}
    if(reservation.adopted&&!reservation.presentationCounted){reservation.presentationCounted=true;adoptedCount++;}
    const dt=lastFrame===null?0:Math.min(.05,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
    if(settings.motion&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)elapsed+=dt;
    document.body.classList.add('world-visible');
    // Until the shared world has visible coverage, keep the menu backdrop legible.
    const forestExpected=String(course.seed).startsWith('haul-procedural-safe-')&&course.generatorVersion===ROAD_V3_VERSION;
    const forest=window.LongHaulForest?.getState?.();
    if(cellHosts.size>=reservation.cells.length&&(!forestExpected||forest?.visible>0||forest?.status==='fallback'||!window.LongHaulForest))document.body.classList.add('preview-world-visible');
    cellRoot.visible=dynamicRoot.visible=horizonRoot.visible=true;
    // A stationary authored truck is observed by a subtle cinematic orbit.
    // The launch starts from this exact origin, not a teleported preview pose.
    const observer=reservation.observer,p=observer.position,heading=observer.heading;
    const fx=Math.sin(heading),fz=Math.cos(heading),rx=-fz,rz=fx;
    const sway=Math.sin(elapsed*.18),distance=18+1.5*sway,side=6+1.3*Math.sin(elapsed*.12);
    if(truckRig?.root){truckRig.root.position.set(p.x,terrainHeight(course,p.x,p.z)+.02,p.z);truckRig.root.rotation.set(0,heading,0);truckRig.root.visible=true;}
    const px=p.x-fx*distance+rx*side,pz=p.z-fz*distance+rz*side;
    camera.position.set(px,Math.max(p.y+5.8,terrainHeight(course,px,pz)+3.5),pz);
    camera.fov=58;camera.updateProjectionMatrix();camera.lookAt(p.x+fx*10+rx*4,p.y+2.4,p.z+fz*10+rz*4);
    // Only title advances shared spatial preparation. Generation already owns
    // its own incremental readiness steps; never run two streaming pumps.
    if(view==='title')updateWorldStreaming();
    updateHorizonWorld();updateCloudLayers(observer,now);
  }
  const oldFrame=arcadeVisualFrame;
  arcadeVisualFrame=function unifiedWorldMenuFrame(now){
    try{present(now)}catch(e){error=String(e);console.warn('Shared title world unavailable',e);if(currentScene()==='title'&&menuWorld&&!menuWorld.adopted)clearWorld(true);}
    oldFrame(now);
  };
  window.LongHaulTitleAttract={getLaunchSeed:currentSeed,getState:()=>({active:Boolean(menuWorld?.ready&&['title','generating'].includes(currentScene())),mode:currentScene(),status:menuWorld?.failed?'failed':menuWorld?.ready?'ready':menuWorld?'preparing':'inactive',seed:menuWorld?.seed??null,reservationId:menuWorld?.id??null,generatorVersion:menuWorld?.course?.generatorVersion??null,meshCount:cellHosts.size,workerPending:patchClient?.getState?.().pending??0,workers:patchClient?.getState?.().workers??0,sharedWorld:true,adopted:adoptedCount,saveWrites:0,error})};
})();
