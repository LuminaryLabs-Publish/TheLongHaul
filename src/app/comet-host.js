// Shared fresh-start and wreck sequence. Simulation stays frozen until handoff.
(()=>{
 'use strict';
 const {makeEarth,makeComet,makeStars,landingBoost,createCometOpeningTimeline}=CometKit;
 const space=new THREE.Scene(),eye=new THREE.PerspectiveCamera(58,1,.1,1200);
 const rock=makeComet(THREE),earth=makeEarth(THREE),sun=new THREE.DirectionalLight(0xffdeb8,3);
 sun.position.set(-3,5,2);
 space.background=new THREE.Color(0x020617);
 space.add(sun,new THREE.AmbientLight(0x94caff,1.2),earth,makeStars(THREE),rock);
 const fx=new THREE.Group(),parts=new THREE.Group();
 const glow=(geometry,color)=>new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
   color,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending
 }));
 const ring=glow(new THREE.RingGeometry(.88,1,48),0xffbd63);
 const flame=makeComet(THREE);
 ring.rotation.x=-Math.PI/2;fx.add(ring,flame);fx.visible=parts.visible=false;
 scene.add(fx,parts);
 const panel=document.createElement('div');
 panel.style.cssText='position:absolute;inset:0;display:none;z-index:95;text-align:center;color:white;font:bold 16px system-ui;text-shadow:0 2px 5px black;touch-action:none';
 panel.innerHTML='<button style="position:absolute;right:3%;top:4%">Skip</button><div style="position:absolute;bottom:5%;width:100%"><strong></strong><br><progress max="1" style="accent-color:#ffae40;width:min(60%,380px)"></progress><div><button>Hold GO</button> <button>Boost</button></div></div>';
 $('#game-stage').append(panel);
 const [skip,go,turbo]=panel.querySelectorAll('button'),label=panel.querySelector('strong'),bar=panel.querySelector('progress');
 for(const b of [skip,go,turbo])b.style.cssText+=';padding:12px 18px;background:#141925;color:white;border:1px solid #ffae40;border-radius:8px;touch-action:none';
 label.style.cssText='background:#111a29df;border-radius:5px;padding:4px 8px;display:inline-block';
 const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
 go.parentElement.hidden=!touch;
 let line,state,age=0,crash=false,active=false,reduced=false,touchGo=false,power=0,award,attempted;
 const boom=()=>{audio.tone(74,.36,'sawtooth',.12);audio.tone(39,.52,'triangle',.16)};
 function shatter(){
   parts.clear();boom();
   if(reduced)return;
   truckRig.root.updateWorldMatrix(true,true);
   truckRig.body.traverseVisible(m=>{
     if(!m.isMesh||m.isInstancedMesh||parts.children.length>=28)return;
     const piece=new THREE.Mesh(m.geometry,m.material);
     piece.applyMatrix4(m.matrixWorld);
     const i=parts.children.length,a=i*2.4;
     piece.userData={start:piece.position.clone(),vx:Math.cos(a)*12,vz:Math.sin(a)*12,vy:8+i%11};
     parts.add(piece);
   });
 }
 function rebirth(){
   const progress=freightState.progress,highWater=freightState.highWaterProgress;
   const p=RoadRescue.destination(progress,false,true)??endlessHighwayPoint(course,progress);
   resetArcadeOverhaul();launchIntro.active=true;
   forwardBoost.reset();activeContacts.clear();arcadeBonuses=0;lossTransitioned=false;
   for(const v of arcadeVehicles){v.active=false;v.group.visible=false}
   Highway.rebirth();LongHaulRoadtrip.clearNotices();
   meters.reset();engine.n.longHaulRun.reset();
   engine.n.longHaulTruck.reset({x:p.x,y:p.y+.92,z:p.z,heading:p.heading});
   engine.n.longHaulTruck.setCargo(null);
   freightJourney=createFreightJourney({seed:course.seed,sessionId:crypto.randomUUID?.()??'haul-'+Date.now(),
     initialType:freightInitialType,startProgress:progress,highWater,generatorVersion:course.generatorVersion,
     roadGraph:course.generatorVersion===ROAD_V3_VERSION?()=>course:null});
   freightState=freightJourney.getState();
   freightLastPenalty=freightLandingSequence=freightSaveElapsed=freightDamageRevision=0;
   freightLastVisualKey='';freightLastStage=freightNetworkRevision=-1;freightGateContact=null;
   arcadeScore.beginLeg(freightState.ordinal);syncArcadeCash();ensureArcadeNetwork();
   engine.tick(0);updateCameraTarget(readTruck(),surfaceAt(readTruck().position));
   parts.clear();crash=false;
 }
 function start(wreck){
   releaseDrivingInput();launchIntro.active=true;cinematic.hidden=true;
   $('#game-canvas').focus({preventScroll:true});
   active=true;crash=wreck;age=power=0;attempted=touchGo=false;award=landingBoost(Infinity,false);
   reduced=!settings.motion||settings.reducedEffects;
   line=createCometOpeningTimeline({reducedMotion:reduced});state=line.start();
   panel.style.display='block';bar.value=0;
   if(crash)shatter();
   promptLanding();
 }
 function landingOffset(){return state.elapsed-state.descentDuration+state.impactProgress*state.impactDuration}
 function boost(forward){
   if(!active||crash||attempted||state.mode==='reveal'||!forward)return;
   attempted=true;award=landingBoost(landingOffset(),true);
 }
 function promptLanding(){
   bar.value=state.progress;
   label.textContent=crash?'WRECKED  /  RE-ENTRY':state.mode!=='descent'?award.grade+' · '+award.mph+' MPH':
     attempted?(award.power||award.mph>20?'Boost armed':'Too early'):landingOffset()>=-.1?'BOOST NOW':touch?'Hold GO · Boost on landing':'Hold W + tap Space at impact  /  RT + A';
 }
 function advanceComet(dt){
   if(consume('Escape')||consume('Enter'))return finishLaunchIntro(true);
   if(consume('Space')){
     if(keys.KeyW||keys.ArrowUp||touchGo)boost(true);
     else return finishLaunchIntro(true);
   }
   if(crash){
     age+=dt;
     if(age>=(reduced?.24:1.05))rebirth();
   }else{
     const previous=state.mode;
     state=line.update(dt,{worldReady:true});
     if(previous==='descent'&&state.mode==='impact')boom();
     if(state.complete)return finishLaunchIntro();
   }
   promptLanding();
 }
 function takeSpeed(){
   if(!active)return;
   if(crash)rebirth();
   active=false;panel.style.display='none';panel.style.background='';parts.clear();
   arcadeRecoveryGrace=3;power=award.power;
   if(attempted)toast(award.grade+' · '+award.mph+' MPH','good',1500);
   return award.mph*.44704;
 }
 function renderComet(){
   if(!active||currentScene()!=='driving')return false;
   const t=state.progress/.72;
   if(!crash&&t<1&&!reduced){
     eye.aspect=camera.aspect;eye.updateProjectionMatrix();
     const span=Math.min(1,eye.aspect);
     const zoom=Math.pow(t,4);
     const distance=(248/span)*(1-zoom)+86*zoom;
     eye.position.set(0,0,-270+distance);
     const depth=distance*.36;
     rock.position.set((- .35+.44*t)*depth*span,(.18-.34*t)*depth,eye.position.z-depth);
     rock.scale.setScalar(depth*span*(.062+.095*t));
     rock.material.uniforms.time.value=state.elapsed;
     earth.rotation.y=t*.26;
     earth.userData.clouds.rotation.y=t*.08;
     renderer.render(space,eye);return true;
   }
   const root=truckRig.root,visible=root.visible,y=root.position.y,scale=root.scale.y;
   const shadow=worldRoot.getObjectByName('truck-contact-shadow');
   const shadowOpacity=shadow?.material.opacity;
   const pos=camera.position.clone(),rot=camera.quaternion.clone();
   const falling=!crash&&state.mode==='descent',height=falling&&!reduced?24*(1-state.progress)/.28:0;
   const wave=crash?age:state.mode==='impact'?state.impactProgress*.5:state.mode==='reveal'?.5+state.revealProgress*.5:0;
   const shake=reduced?0:crash?.65*(1-age):state.cameraShake;
   try{
     if(shadow)shadow.material.opacity=crash?0:shadowOpacity*(1-height/24);
     root.visible=!crash;fx.visible=!reduced;parts.visible=crash;
     fx.position.copy(root.position);ring.visible=!falling;
     ring.position.y=.22;ring.scale.setScalar(1+wave*31);ring.material.opacity=.8*(1-wave);
     flame.position.y=height+2;flame.scale.setScalar(falling?4:1+Math.sqrt(wave)*(crash?13:6));
     flame.material.uniforms.time.value=crash?age:state.elapsed+wave;
     flame.material.uniforms.intensity.value=falling?.42:Math.max(0,1-wave*1.9);
     if(crash){
       for(const piece of parts.children){
         const d=piece.userData;
         piece.position.set(d.start.x+d.vx*age,d.start.y+d.vy*age-12*age*age,d.start.z+d.vz*age);
         piece.rotation.set(age*d.vx,age*d.vy,age*d.vz);
       }
       if(!reduced){camera.position.y+=age*7;camera.rotateX(Math.max(0,age-.55)*2.7)}
     }else{
       root.position.y+=height;camera.position.y+=height*.86;
       if(!reduced&&state.mode==='impact')root.scale.y*=1-.22*Math.sin(Math.PI*state.impactProgress*1.5)*(1-state.impactProgress);
     }
     camera.position.x+=shake*Math.cos(wave*43);camera.position.y+=shake*Math.sin(wave*57);
     panel.style.background=reduced?'':('rgba(255,208,135,'+Math.max(0,falling?0:.55-wave*2)+')');
     renderer.render(scene,camera);
   }finally{
     if(shadow)shadow.material.opacity=shadowOpacity;
     camera.position.copy(pos);camera.quaternion.copy(rot);root.visible=visible;root.position.y=y;root.scale.y=scale;
     fx.visible=parts.visible=false;
   }
   return true;
 }
 skip.onclick=()=>finishLaunchIntro(true);
 go.onpointerdown=e=>{go.setPointerCapture(e.pointerId);touchGo=true};
 go.onlostpointercapture=()=>{touchGo=false};
 turbo.onpointerdown=()=>boost(touchGo);
 globalThis.Comet={start,step:advanceComet,render:renderComet,boost,takeSpeed,get active(){return active},get powered(){return power>0},tick(dt){power=Math.max(0,power-dt)}};
})();
