/* Title/loading presentation of the canonical World. No preview generator,
 * cell map, worker, physics tick or save writer is owned by this host. */
(()=>{'use strict';
  let framed=false;
  let error=null, observed=null, lastFrame=null, elapsed=0, adoptedCount=0;
  const currentSeed=()=>menuWorld&&!menuWorld.failed&&menuWorld.checkpointIdentity===null?menuWorld.seed:newSeed();
  function ensureTitleWorld(){
    if(menuWorld&&menuWorld.quality!==settings.quality){clearWorld(true);observed=null;error=null;}
    if(menuWorld?.failed){error=menuWorld.error;clearWorld(true);return;}
    if(menuWorld||error||campaignLaunch?.course||!window.__longHaulBooted)return;
    // A checkpoint is read-only here. Its validated identity is compared again
    // when Start/Resume actually selects the journey.
    const saved=readFreightCheckpoint();
    prepareMenuWorld(saved?.journey.seed??newSeed(),saved);
  }
  function present(now){
    const view=currentScene();
    if(view==='title')ensureTitleWorld();
    const reservation=menuWorld;
    const show=Boolean(reservation?.ready&&(view==='title'||view==='generating'));
    if(!show&&framed){camera.clearViewOffset();framed=false;}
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
    const sway=Math.sin(elapsed*.18),distance=8+3*sway,side=12+1.3*Math.sin(elapsed*.24);
    if(truckRig?.root){
      const root=truckRig.root;
      root.position.set(p.x,p.y,p.z);root.rotation.set(0,heading,0);root.visible=true;
      // The V3 pavement sits above the terrain fill. Frame the hero on the
      // actual deck with the same tire contact solver used during driving.
      if(truckRig.settleOnDeck){
        // Match the launch deck query. The observer's terrain-relative Y
        // is a camera reference and can reject the pavement as unreachable.
        const deck=course.seed?.includes('-geo2-')?roadV3GroundContact(course,{x:p.x,z:p.z}):null;
        const {height,normal}=deck??groundSample(p);
        root.position.y=height+.22;
        root.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0,1,0),new THREE.Vector3(normal.x,normal.y,normal.z).normalize()));
        truckRig.settleOnDeck({position:p,grounded:true,groundHeight:height,groundNormal:normal});
      }
    }
    // Move the principal point, not the orbit target. The menu occupies
    // the right side in landscape and the bottom of the image in portrait.
    const aspect=camera.aspect||1,wide=aspect>1;
    const pullback=Math.max(1,wide?1.68/aspect:1.12/aspect);
    const px=p.x+(-fx*distance+rx*side)*pullback,pz=p.z+(-fz*distance+rz*side)*pullback;
    camera.position.set(px,Math.max(p.y+4.15,terrainHeight(course,px,pz)+3.5),pz);
    camera.fov=49;camera.updateProjectionMatrix();
    camera.lookAt(p.x,p.y+2.1,p.z);
    if(camera.setViewOffset){
      camera.setViewOffset(aspect,1,wide?.215*aspect:0,wide?-.123:.095,aspect,1);
      framed=true;
    }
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
