// TLH-043 presentation adapter. Physics and transient kit state remain in Nexus;
// meshes, comic lettering and real-time hit-stop presentation live in this host.
let comicDamageSide=null;
let comicHitStopHeld=false,comicPreviousTruckCollider=null,comicShakeLife=0;
const comicClock=createImpactClock(),comicOffset=new THREE.Vector3(),comicDirection=new THREE.Vector3();
let comicPresentationTime=0,comicRun='',comicImpactCount=0,comicDestructionCount=0;
const comicRoot=new THREE.Group();comicRoot.name='LH_COMIC_CRASH_EFFECTS';worldRoot.add(comicRoot);
const comicStage=$('#game-stage'),comicBursts=Array.from({length:4},()=>{
 const node=document.createElement('div');node.className='comic-impact-burst';node.setAttribute('aria-hidden','true');node.hidden=true;comicStage.append(node);return{node,life:0,point:new THREE.Vector3(),tier:'solid'};
});
const comicFragments=Array.from({length:80},()=>({root:new THREE.Group(),life:0,ownerId:null,velocity:new THREE.Vector3(),spin:new THREE.Vector3(),floor:0,radius:.2}));
for(const item of comicFragments){item.root.visible=false;comicRoot.add(item.root);}
const comicPuffGeo=new THREE.IcosahedronGeometry(1,1);
const comicPuffMats=[0xffcf3e,0xf2782f,0x5c536d].map(color=>{const mat=new THREE.MeshToonMaterial({color,emissive:color,emissiveIntensity:color===0x5c536d?0:.3});mat.userData.lhCelKind='structure';return mat;});
const comicPuffs=Array.from({length:24},(_,i)=>{const mesh=new THREE.Mesh(comicPuffGeo,comicPuffMats[i%3]);mesh.visible=false;comicRoot.add(mesh);return{mesh,life:0,total:0,velocity:new THREE.Vector3(),size:1};});
function clearComicPresentation(){
 camera.position.sub(comicOffset);comicOffset.set(0,0,0);comicClock.reset();comicHitStopHeld=false;comicShakeLife=0;
 for(const b of comicBursts){b.life=0;b.node.hidden=true;}
 for(const p of comicPuffs){p.life=0;p.mesh.visible=false;}
 for(const f of comicFragments){f.life=0;f.root.visible=false;f.root.clear();}
}
function resetComicCrashes(){clearComicPresentation();comicPreviousTruckCollider=null;comicRun=runKey;engine.n.longHaulImpact.reset();engine.n.longHaulDestructibles.reset();for(const v of arcadeVehicles){v.restoreBody?.();v.previousCollider=null;v.comicFlight=null;v.comicBreakup=null;v.group.scale.set(1,1,1);} }
const comicPreviousReset=resetArcadeOverhaul;
resetArcadeOverhaul=function(){resetComicCrashes();comicPreviousReset();};
window.addEventListener('blur',()=>{comicClock.reset();comicHitStopHeld=false;comicPreviousTruckCollider=null;});
document.addEventListener('visibilitychange',()=>{if(document.hidden){comicClock.reset();comicHitStopHeld=false;comicPreviousTruckCollider=null;}});
function crashDeck(center,y){
 const p={x:center.x,y,z:center.z};
 return roadV3GroundContact(course,p,1.2)?.height??terrainHeight(course,p.x,p.z);
}
function debrisPuff(point,material,speed=1){
 const p=comicPuffs.find(x=>x.life<=0);if(!p)return;
 p.total=p.life=.36*speed;p.mesh.position.copy(point);p.velocity.set(0,2*speed,0);
 p.size=.48*speed;p.mesh.material=comicPuffMats[material];p.mesh.visible=true;
}
function advanceWreck(vehicle,dt,truck){
 const f=vehicle.comicFlight,group=vehicle.group,p=group.position;
 const floor=point=>f.floor=crashDeck(point,f.floor??p.y);
 TrafficPhysics.fly(f,group,vehicle.collider,dt,floor,THREE);
 if(!f.asleep&&p.y<(f.floor??p.y)+1.1&&course.endless){
   const rail=nearestRoad(course,p);
   if(rail&&Math.abs((rail.y??p.y)-p.y)<2){
     const edge=rail.edge,limit=edge.width*.5-vehicle.collider.width*.43;
     if(rail.distance>limit&&rail.distance<limit+2&&(edge.structure==='bridge'||edge.chunk?.kind==='bridge'||edge.guardrail||edge.chunk?.kind==='tunnel')){
       const point=endlessHighwayPoint(course,rail.progress);
       if(point){
         const d=Math.hypot(p.x-point.x,p.z-point.z)||1,nx=(p.x-point.x)/d,nz=(p.z-point.z)/d;
         const toward=f.vx*nx+f.vz*nz;
         if(toward>0){f.vx-=1.36*toward*nx;f.vz-=1.36*toward*nz;f.spin[1]*=-.55;debrisPuff(p,0)}
       }
     }
   }
 }
 const box=createVehicleCollider(p,group.rotation.y,vehicle.collider);
 for(const other of arcadeVehicles){
   if(other===vehicle||!other.active||!other.group.visible||!other.id||f.contacts.has(other.id)||p.distanceToSquared(other.group.position)>180)continue;
   const ob=createVehicleCollider(other.group.position,other.group.rotation.y,other.collider);
   const hit=sweptVehicleImpact(vehicle.previousCollider||box,box,other.previousCollider||ob,ob);
   if(!hit)continue;
   if(f.asleep&&!other.comicFlight){
     const h=other.group.rotation.y;
     const event={...hit,normal:{x:-hit.normal.x,z:-hit.normal.z},id:other.id+'>'+vehicle.id,targetId:vehicle.id,
         tick:f.event.tick+Math.round(f.age*120),closingSpeed:other.speed,response:{severity:Math.min(1,other.speed/26),targetDamage:other.speed*3}};
     const v={x:Math.sin(h)*other.speed,z:Math.cos(h)*other.speed};
     if(v.x*hit.normal.x+v.z*hit.normal.z<=.8)continue;
     const wake=TrafficPhysics.launch(N.solveCoupled,{position:other.group.position,velocity:v,effectiveMass:other.collider.mass},
       {position:p,...vehicle.collider},event,{x:0,z:0});
     wake.body.contacts=f.contacts;wake.body.contacts.add(other.id);vehicle.comicFlight=wake.body;
     other.speed*=.25;other.skillDisabled=1.1;
     const damage=engine.n.longHaulDestructibles.impact(vehicle.id,event);
     wake.body.destroyed=!!damage.destroyed;vehicle.crumple?.(event);break;
   }
   if(f.asleep)continue;
   const event=TrafficPhysics.transfer(N.solveCoupled,vehicle,other,hit,f.event.tick+Math.round(f.age*120));
   if(!event)continue;
   const damage=engine.n.longHaulDestructibles.impact(other.id,event);
   other.comicFlight.destroyed||=damage.destroyed;
   other.hit=true;other.crumple?.(event);
   debrisPuff(event.point,0);
 }
 vehicle.previousCollider=box;
 if(settings.motion&&Math.floor(f.age*8)!==Math.floor((f.age-dt)*8)){
   if(f.power>.2)debrisPuff({x:p.x,y:p.y+vehicle.collider.height*.72,z:p.z},2,1.4);
   if(f.age<.45&&f.event.response?.tier==='scrape'&&Math.hypot(p.x-truck.position.x,p.z-truck.position.z)<7){
     debrisPuff(p,0,.45);audio.tone(122,.06,'sawtooth',.014);
   }
   if(!f.asleep&&p.y<(f.floor??0)+.4)debrisPuff(p,arcadeWetness>.3?2:1,.75);
 }
 const away=Math.hypot(p.x-truck.position.x,p.z-truck.position.z)>210;
 if((f.destroyed&&f.bounces>0)||away||f.age>16){
   if(f.destroyed&&!away)spawnComicBreakup(vehicle,f.event,{x:f.vx,z:f.vz});
   group.visible=false;vehicle.active=false;vehicle.comicFlight=null;
 }
}
function resetComicTrafficVehicle(v){
 if(v.id){engine.n.longHaulDestructibles.remove(v.id);engine.n.longHaulImpact.release(v.id);}
 v.restoreBody?.();v.previousCollider=null;v.comicFlight=null;v.comicBreakup=null;v.group.scale.set(1,1,1);
}
function queueComicImpulse(truck,impulse){
 // Movement owns cargo momentum scaling. Remove its existing scalar here to
 // avoid applying mass twice: Impact Kit already used both physical masses.
 // V1 is a byte-preserved rollback kit. Its public snapshot API clears the
 // old cruise floor before queuing an impact, without changing V1 source.
 if(truck.boostCruiseSpeed>0)engine.n.longHaulTruck.loadSnapshot({...truck,boostCruiseSpeed:0});
 const scale=Math.max(.01,finite(truck.loadFactors?.momentumScale,1));
 engine.n.longHaulTruck.impulse({...impulse,x:impulse.x/scale,z:impulse.z/scale});
}
function spendComicTruckDamage(amount,reason,event){
 comicDamageSide=event?-Math.sign(event.normal.x*Math.cos(event.heading)-event.normal.z*Math.sin(event.heading)):null;
 try{return spendTruckDamage(amount,reason);}finally{comicDamageSide=null;}
}
function applyComicTrafficImpact(vehicle,event,targetVelocity){
 // No score, damage or body mutation until the physics step is accepted.
 const solved=TrafficPhysics.launch(N.solveCoupled,readTruck(),{width:2,length:4.7,height:2,...vehicle.collider,position:vehicle.group.position},event,targetVelocity,globalThis.Highway?.effects({nose:-(event.normal.x*Math.sin(event.heading)+event.normal.z*Math.cos(event.heading))>.65}));
 const response=event.response,receipt=applyLongHaulOperationOnce(engine,runKey,event.id,()=>({seconds:response.tier==='scrape'?0:5}));
 if(!receipt.applied)return;
 vehicle.hit=true;
 globalThis.Highway?.contact(event);
 // Keep the existing armor/shield, cargo protection and score owners.
 const damage=spendComicTruckDamage(response.truckDamage,'traffic-collision',event);spendCargoDamage(response.cargoDamage,'traffic-collision');
 queueComicImpulse(readTruck(),solved.impulse);
 globalThis.Highway?.impact(event);
 engine.n.longHaulRun.penalty({id:event.id,kind:'traffic',label:'Traffic collision',seconds:response.tier==='scrape'?0:5,collision:true});
 const destruction=engine.n.longHaulDestructibles.impact(vehicle.id,event);
 vehicle.comicFlight={...solved.body,destroyed:destruction.destroyed===true};
 vehicle.crumple?.(event);
 vehicle.previousCollider=null;
 if(destruction.destroyed){comicDestructionCount++;}

 presentComicImpact({...event,response:{...response,hitStop:Math.min(.13,.025+response.severity*.1)}},destruction.destroyed);
 arcadeRecord('comic-impact',{id:event.id,target:event.targetId,tier:response.tier,closingSpeed:event.closingSpeed,normal:event.normal,damage,destroyed:destruction.destroyed===true});
 audio.hit();
}
function comicObstacleEvent(truck,obstacle){
 const dx=truck.position.x-obstacle.x,dz=truck.position.z-obstacle.z,length=Math.hypot(dx,dz)||1;
 const normal={x:dx/length,z:dz/length};
 return engine.n.longHaulImpact.contact({targetId:`obstacle:${obstacle.id}`,truck,targetMass:100000,seed:course?.seed,
  targetVelocity:{x:finite(obstacle.velocity?.x),z:finite(obstacle.velocity?.z)},contact:{normal,point:{x:obstacle.x+normal.x*obstacle.radius,y:truck.position.y+1,z:obstacle.z+normal.z*obstacle.radius}}});
}
function presentComicImpact(event,destroyed=false){
 comicImpactCount++;const r=event.response;
 const stopScale=settings.motion?finite(settings.hitStop,1):0;
 comicClock.request(r.hitStop,stopScale);
 if(settings.motion){comicShakeLife=Math.max(comicShakeLife,r.tier==='scrape'?.08:.25+r.severity*.10);comicDirection.set(event.normal.x,0,event.normal.z);}
 let b=comicBursts.find(x=>x.life<=0);if(!b)b=comicBursts.reduce((a,c)=>a.life<c.life?a:c);
 const words=r.tier==='scrape'?['SKRR!']:destroyed?['KAPOW!','WHAM!']:['BAM!','WAP!'];
 b.node.textContent=words[(comicImpactCount-1)%words.length];b.tier=r.tier;b.life=r.tier==='scrape'?.3:.48;b.point.set(event.point.x,event.point.y+1,event.point.z);
 b.node.dataset.tier=r.tier;b.node.hidden=false;b.node.style.rotate=`${settings.motion?(comicImpactCount%3-1)*8:0}deg`;
 if(destroyed)for(let i=0;i<(settings.motion?9:3);i++){
  const p=comicPuffs.find(x=>x.life<=0);if(!p)break;
  p.total=p.life=.35+(i%3)*.18;p.size=.6+(i%3)*.4;p.mesh.material=comicPuffMats[settings.motion?i%3:2];
  p.mesh.position.set(event.point.x,event.point.y,event.point.z);p.mesh.scale.setScalar(.1);p.mesh.visible=true;
  const angle=i*2.399;p.velocity.set(Math.cos(angle)*(2+i*.2),2+i*.35,Math.sin(angle)*(2+i*.2));
 }
}
function spawnComicBreakup(vehicle,event,velocity,parts){
 vehicle.group.updateWorldMatrix(true,true);
 const pieces=parts?parts:vehicle.comicBreakup?vehicle.comicBreakup():vehicle.group.children.filter(p=>p.visible).slice(0,12).map(p=>p.clone(true));
 const matrix=vehicle.group.matrixWorld;
 for(let i=0;i<Math.min(14,pieces.length);i++){
  const f=comicFragments.find(x=>x.life<=0);if(!f)break;
  const piece=pieces[i];piece.updateMatrix();const worldMatrix=matrix.clone().multiply(piece.matrix);
  f.ownerId=vehicle.id;f.root.clear();f.root.add(piece);piece.position.set(0,0,0);piece.quaternion.identity();piece.scale.set(1,1,1);
  worldMatrix.decompose(f.root.position,f.root.quaternion,f.root.scale);
  const angle=(i+event.tick%7)*2.399,spread=2+event.response.severity*5;
  f.velocity.set(velocity.x-event.normal.x*spread+Math.cos(angle)*spread,3+i%3,velocity.z-event.normal.z*spread+Math.sin(angle)*spread);
  f.spin.set(Math.sin(angle)*4,Math.cos(angle)*3,2);if(vehicle.comicFlight?.spin)f.spin.add(new THREE.Vector3(...vehicle.comicFlight.spin));
  f.floor=vehicle.group.position.y;
  const box=new THREE.Box3().setFromObject(f.root);f.radius=Math.max(.1,(box.max.y-box.min.y)*.5);
  f.root.position.y=Math.max(f.root.position.y,f.floor+f.radius);f.life=3.4;f.root.visible=true;
 }
}
function beginComicCrashFrame(dt,sceneId){
 camera.position.sub(comicOffset);comicOffset.set(0,0,0);
 if(comicRun!==runKey)resetComicCrashes();
 if(sceneId!=='driving'){
  comicClock.reset();comicHitStopHeld=false;
  if(sceneId!=='paused'&&sceneId!=='settings')clearComicPresentation();
  return;
 }
 if(mapOpen||skillMenuOpen()||!arcadeGaragePanel.hidden||launchIntro.active){comicClock.reset();comicHitStopHeld=false;return;}
 comicHitStopHeld=comicClock.advance(dt);
}
function updateComicCrashPresentation(dt,sceneId,simulate,simulationDt=dt){
 if(sceneId!=='driving'||mapOpen||skillMenuOpen()||!arcadeGaragePanel.hidden)return;
 comicPresentationTime+=dt;
 if(comicRoot.parent!==worldRoot)worldRoot.add(comicRoot);
 const truck=readTruck();
 for(const f of comicFragments){if(f.life<=0)continue;
  if(simulate){const step=simulationDt;f.life=Math.max(0,f.life-step);f.velocity.y-=14*step;f.root.position.addScaledVector(f.velocity,step);
   if(typeof roadV3GroundContact==='function'&&course&&f.velocity.y<0)f.floor=crashDeck(f.root.position,f.floor);
   if(f.root.position.y<f.floor+f.radius){f.root.position.y=f.floor+f.radius;f.velocity.y=Math.abs(f.velocity.y)*.25;f.velocity.x*=.72;f.velocity.z*=.72;}
   f.root.rotation.x+=f.spin.x*step;f.root.rotation.y+=f.spin.y*step;f.root.rotation.z+=f.spin.z*step;
  }
  if(f.life<=0||Math.hypot(f.root.position.x-truck.position.x,f.root.position.y-truck.position.y,f.root.position.z-truck.position.z)>160){f.life=0;f.root.visible=false;f.root.clear();}
 }
 for(const p of comicPuffs){if(p.life<=0)continue;p.life=Math.max(0,p.life-dt);p.mesh.visible=p.life>0;p.mesh.position.addScaledVector(p.velocity,dt);p.mesh.scale.setScalar(p.size*(1-p.life/p.total)*2+.1);}
 for(const v of engine.n.longHaulDestructibles.snapshot())if(v.state==='destroyed'&&!arcadeVehicles.some(car=>car.id===v.id&&car.comicFlight)&&!comicFragments.some(f=>f.life>0&&f.ownerId===v.id))engine.n.longHaulDestructibles.retire(v.id);
 const stage=comicStage.getBoundingClientRect();
 const protectedRects=['#road-score','#freight-ticket','#fork-signs','#dash-meters','#dispatch-note','#trip-actions','#freight-hud','#journey-objective','#skill-hud','#risk-hud','#drive-box'].flatMap(selector=>{const el=$(selector);if(!el||el.hidden)return[];const r=el.getBoundingClientRect();return r.width&&r.height?[r]:[];});
 camera.updateMatrixWorld();
 for(const b of comicBursts){if(b.life<=0)continue;b.life=Math.max(0,b.life-dt);b.node.hidden=b.life<=0;
  const p=b.point.clone().project(camera);if(p.z< -1||p.z>1){b.node.hidden=true;continue;}
  const w=Math.min(stage.width*.19,127),h=68;
  const baseX=clamp((p.x*.5+.5)*stage.width,w*.5+8,stage.width-w*.5-8),baseY=clamp((-p.y*.5+.5)*stage.height,h*.5+8,stage.height-h*.5-8);
  let position=null;
  for(const [dx,dy]of [[0,0],[0,-120],[180,0],[-180,0],[0,120]]){
   const x=clamp(baseX+dx,w*.5+8,stage.width-w*.5-8),y=clamp(baseY+dy,h*.5+8,stage.height-h*.5-8);
   if(Math.abs(x-stage.width*.5)<stage.width*.22+w*.5)continue;
   if(!protectedRects.some(r=>x+w*.5>r.left-stage.left&&x-w*.5<r.right-stage.left&&y+h*.5>r.top-stage.top&&y-h*.5<r.bottom-stage.top)){position={x,y};break;}
  }
  if(!position){b.node.hidden=true;continue;}
  b.node.style.left=`${position.x}px`;b.node.style.top=`${position.y}px`;b.node.style.width=`${w}px`;b.node.style.opacity=String(Math.min(1,b.life/.12));
 }
 if(comicShakeLife>0){comicShakeLife=Math.max(0,comicShakeLife-dt);if(settings.motion){
  const amount=Math.min(.35,comicShakeLife)*Math.sin(comicPresentationTime*67)*.8;
  comicOffset.copy(comicDirection).multiplyScalar(amount);comicOffset.y=Math.cos(comicPresentationTime*81)*amount*.35;camera.position.add(comicOffset);camera.updateMatrixWorld();
 }}
}
// Explicit authoring/diagnostic attachment; no temporary state enters saves.
window.LongHaulComicCrashes={getState:()=>({truckId:engine.n.longHaulImpact.profile.truckId,impact:engine.n.longHaulImpact.snapshot(),vehicles:engine.n.longHaulDestructibles.snapshot(),held:comicHitStopHeld,remaining:comicClock.remaining,impacts:comicImpactCount,destroyed:comicDestructionCount,fragments:comicFragments.filter(f=>f.life>0).length,puffs:comicPuffs.filter(p=>p.life>0).length,bursts:comicBursts.filter(b=>b.life>0).length,limits:{fragments:80,puffs:24,bursts:4}})};
