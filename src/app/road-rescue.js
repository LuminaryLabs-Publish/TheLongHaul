// One owner for endless recovery, including the skill and comet destinations.
(()=>{
 const {terrainMaterial,gesture,previewDistance,clearPath,surfaces}=RoadResponse;
 let run,profile,nextRegion=0,nextPreview=0,nextHint=0,grip,flip=null,input=gesture(),hint='',preview=null;
 let emergency=false,hold=0,last=-Infinity,pending=0,retries=0;
 function cancelGesture(){input=gesture();hold=pending=retries=0}
 window.addEventListener('blur',cancelGesture);
 function reset(){
   run=freightState?.sessionId;profile=grip=flip=preview=null;emergency=false;
   nextRegion=nextPreview=nextHint=hold=pending=0;last=-Infinity;input=gesture();hint='';
 }
 function terrain(slope=1){return terrainMaterial(profile??{},arcadeWetness,slope)}
 function sample(t,g,dt){
   if(run!==freightState?.sessionId)reset();
   const s=freightState?.progress??0;
   if((nextRegion-=dt)<=0){
     nextRegion=.5;
     if(course.seed.includes('-geo2-'))profile=LongHaulRegions.routeAt(course.seed,Math.max(0,s)).current.settings;
   }
   if((nextPreview-=dt)<=0){
     nextPreview=.05;
     const d=previewDistance(t.speed)*Math.sign(t.speed);
     const p={x:t.position.x+d*Math.sin(t.heading),y:t.position.y,z:t.position.z+d*Math.cos(t.heading)};
     const deck=roadV3GroundContact(course,p);
     preview={onRoad:!!deck,rise:(deck?.height??terrainHeight(course,p.x,p.z))-g.height};
   }
   if((nextHint-=dt)<=0){
     nextHint=.2;hint='';
     if(g.classification!=='road'&&g.surface!=='road'){
       const home=endlessHighwayPoint(course,s);
       const distance=Math.hypot(home.x-t.position.x,home.z-t.position.z)-(home.width||14)/2;
       if(distance>10){
         const aim=approach(t,s,distance);
         if(aim){
           const angle=Math.atan2(aim.x-t.position.x,aim.z-t.position.z)-t.heading;
           hint=(Math.cos(angle)<-.7?'↶':Math.abs(Math.sin(angle))<.12?'↑':Math.sin(angle)>0?'←':'→')+' Highway';
           if(distance>30)hint+=' · '+Math.round(Math.hypot(aim.x-t.position.x,aim.z-t.position.z))+' m';
         }else hint='No clear approach';
         if(!aim||distance>150)hint+=' · Hold F / RESET';
       }
     }
   }
 }
 function clear(p,radius=2.25){
   for(const o of obstacleCandidates(p,radius+9)){
     if(Math.abs(o.y-p.y)>5)continue;
     if(Math.hypot(o.x-p.x,o.z-p.z)<radius+(o.radius||1))return false;
   }
   return true;
 }
 function approach(t,s,distance){
   for(const ahead of [Math.min(75,distance*.55),0,-24]){
     const p=endlessHighwayPoint(course,s+ahead);
     if(p.structure==='bridge'||p.structure==='tunnel')continue;
     const n=Math.min(16,Math.ceil(distance/6)+2);
     let y=t.position.y-.92,ok=true;
     for(let i=1;i<=n;i++){
       const a=i/n,x=t.position.x+(p.x-t.position.x)*a,z=t.position.z+(p.z-t.position.z)*a;
       const h=terrainHeight(course,x,z);
       if(!Number.isFinite(h)||Math.abs(h-y)>1+distance/n*.52||!clear({x,y:h,z})){ok=false;break}
       y=h;
     }
     if(ok&&Math.abs(y-p.y)<2)return p;
   }
   return null;
 }
 function traction(power,g,t,dt){
   if(!g.wheels)return;
   let lock=0,resist=0,total=0;
   for(const w of g.wheels){
     const spec=surfaces[w.material]||surfaces.paved;
     total+=w.load;lock+=spec[1]*w.load;resist+=spec[2]*w.load;
   }
   if(!total)return;
   grip=grip==null?g.grip:grip+(g.grip-grip)*(1-Math.exp(-dt*(g.grip>grip?9:17)));
   g.grip=Math.min(grip,g.grip+.08);
   power.loose=g.coverage<.999;
   if(power.loose){
     power.lock=lock/total;power.resistance=resist/total;
     const slip=Math.abs(t.lateralSpeed)/Math.max(4,Math.abs(t.speed));
     const slide=heldAction(keys,'drift')||heldAction(keys,'handbrake');
     power.assist=slide?0:clamp((slip-.09)*3+Math.max(0,Math.abs(t.yawRate)-.55),0,1);
     const climb=clamp((preview?.rise||0)/previewDistance(t.speed),0,.4);
     if(!slide&&Math.abs(t.speed)<10)power.force*=1+climb+Math.max(0,.85-g.grip)*.38;
     // Bias drive toward loaded contact patches on a split surface.
     let spare=0;
     for(const w of g.wheels)spare+=w.load*Math.max(0,w.grip-g.grip);
     power.driveBias=slide?0:Math.min(.16,spare/total*.75);
   }
   if(t.trailer){
     const h=t.trailer,c=Math.cos(h.yaw),s=Math.sin(h.yaw);
     let support=0;
     for(const side of [-1.4,1.4]){
       const q=groundSample({x:h.x+c*side-s*2,y:h.y,z:h.z-s*side-c*2});
       if(Math.abs(q.height+.92-h.y)<1.8)support+=(q.grip??g.grip)*.5;
     }
     power.hitch=1+Math.max(0,1-support)+(t.speed<0?1:0);
     if(Math.abs(h.angle)>.65)power.force*=.8;
   }
 }
 function vacant(p){
   if(!clear(p))return false;
   for(const v of arcadeVehicles)if(v.active&&!clearPath(p,v.group.position,Math.sin(v.group.rotation.y)*v.speed,Math.cos(v.group.rotation.y)*v.speed))return false;
   const r=Highway.rivalPose();
   return clearPath(p,r?.position,r?.velocity?.x,r?.velocity?.z)&&clearPath(p,r?.trailer,r?.velocity?.x,r?.velocity?.z);
 }
 function destination(progress,loaded=false,exact=false){
   if(course.generatorVersion&&course.generatorVersion!==ROAD_V3_VERSION){
     const q=endlessHighwayPoint(course,progress);
     return vacant(q)?q:null;
   }
   const travel=readDynamics().suspension.travel;
   for(const back of exact?[0]:[0,10,22,38,60,88]){
     for(const lane of [0,3.4,-3.4,6.8,-6.8]){
       const q=endlessHighwayPoint(course,progress-back,lane);
       if(!Number.isFinite(q?.y)||!Number.isFinite(q.heading))continue;
       const heading=q.heading,s=Math.sin(heading),c=Math.cos(heading);
       let ok=true;
       for(const d of loaded?[0,-4,-8,-12,4,9]:[0,-4,4,9]){
         const p={x:q.x+s*d,z:q.z+c*d,y:q.y+travel+(q.grade||0)*d};
         const deck=roadV3GroundContact(course,p,travel);
         if(!deck||deck.normal.y<.87||Math.abs(deck.height+travel-p.y)>1.2||
           Math.abs(deck.road.lateral)+2.1>deck.road.width/2||!vacant(p)){ok=false;break}
       }
       if(ok&&endlessHighwayProgress(course,q)<=progress+.1)return q;
     }
   }
   return null;
 }
 function place(q,speed){
   const p={x:q.x,z:q.z,y:q.y+readDynamics().suspension.travel};
   const ground=groundSample(p);
   p.y=ground.height+readDynamics().suspension.travel;
   forwardBoost.reset({preserveCooldown:true});activeContacts.clear();
   engine.n.longHaulTruck.teleport({...p,heading:q.heading,speed,groundHeight:ground.height,groundNormal:ground.normal,
     surface:ground.surface,surfaceGrip:ground.grip,roadMaterial:ground.material});
   const dry=meters.get('fuel').value<=.01;
   if(dry&&!emergency){meters.restore('fuel',14,'emergency-fuel');emergency=true}
   engine.n.longHaulRun.recovery(p);
   freightJourney.resetPosition(p);freightState=freightJourney.getState();
   arcadeRecoveryGrace=3;last=readRun().rawTime;pending=retries=0;grip=null;
   engine.tick(0);updateCameraTarget(readTruck(),surfaceAt(p));
   audio.tone(180,.12,'triangle',.08);
 }
 function tow(){
   const q=destination(freightState.progress,freightState.onboard);
   if(!q){
     if(++retries>5){retries=pending=0;toast('Lane blocked · Try again','',1400);return false}
     pending=.4;toast('Waiting for a clear lane','',900);return false}
   place(q,Math.min(11.176,Math.max(4,Math.abs(readTruck().speed))));
   return true;
 }
 function right(t){
   const p=t.position,g=groundSample(p),road=nearestRoad(course,p);
   if(g.normal.y<.88||!clear(p,5)||!vacant(p)||road?.y>p.y+1||
      endlessHighwayPoint(course,freightState.progress).structure==='tunnel'||
      (t.trailer&&!vacant(t.trailer))){
     toast('Too little space · Hold F to recover','',1800);return;
   }
   flip={time:0,q:{...p,y:g.height,heading:t.heading},roll:t.rollAngle};
   forwardBoost.clearTaps();audio.tone(110,.18,'triangle',.08);
 }
 function control(t,r,c,surface,dt){
   if(c.truck<=0)return false;
   if(r.status!=='running')return false;
   const down=heldAction(keys,'interact'),act=input(down,consumeAction('interact'),dt);
   hold=down?hold+dt:0;
   if(pending>0&&(pending-=dt)<=0)return tow();
   if(!act)return false;
   if(act==='hold'||t.tipped||c.fuel<=.01||r.stuckSeconds>2.8){
     if(r.rawTime-last<3){toast('Recovery cooling down','',900);return false}
     if(act==='tap'&&t.tipped){right(t);return !!flip}
     return tow();
   }
   if(surface.surface==='off-road'&&!arcadeNearestGarage(t.position)&&!(c.truck<99&&Math.abs(t.speed)<1.1))toast('Hold F for one second to return','',1500);
   else handleInteraction(t,r,c,surface);
   return false;
 }
 function animate(dt){
   if(!flip&&simulationFrozen()&&(hold||pending))cancelGesture();
   if(!flip)return;
   const a=flip.time+=dt;
   const duration=settings.motion&&!settings.reducedEffects?1.4:.2;
   if(a>=duration){const q=flip.q;flip=null;place(q,0);updateTruckVisual(0);return}
   const u=a/duration*1.4,k=clamp((u-.15)/.86,0,1);
   const pivot=truckRig.leanPivot;
   pivot.rotation.z=flip.roll*(1-k*k*(3-2*k));
   pivot.position.y=1.5+(duration<1?0:2.25*4*k*(1-k)-.16*Math.sin(Math.PI*Math.min(u/.15,1))+.2*Math.sin(Math.PI*clamp((u-1)/.4,0,1)));
 }
 window.RoadRescue={reset,terrain,sample,traction,control,tow,destination,animate,
   get flipping(){return !!flip},get fuelUsed(){return emergency},
   get message(){return pending?'Waiting for clearance':hold>0?'Recover · '+Math.min(100,Math.floor(hold*100))+'%':hint}};
})();
