// One adapter for the skill ledger, live controls and a continuous freight journey.
(()=>{
 'use strict';
 const {byId,skills,rewards,createRoadPowers,tune}=RoadSkills;
 const {rivals,territories,createTour}=RoadTour;
 const label=id=>byId[id]?.name||ABILITY_DEFINITIONS[id]?.name||id;
 const panel=skillUpgradePanel,stage=$('#game-stage'),canvas=$('#game-canvas');
 let powers=createRoadPowers(),tour=createTour(),run=null,ai=null,build,revision=-1,rig=null,driver=null;
 const cb=RoadTour.createRadio();
 let lastSound=0,reel=0,lastTick=0,selected='nitro',slot='q',path=0;
 let inWake=false,nose=true,legacy=false,priorPause=false;
 const road=()=>{
   const rev=skillProgression;
   if(!build||rev!==revision){revision=rev;build=rev.snapshot().road}
   return build;
 };
 const refreshed=()=>{build=null;return road()};
 const powersOf=(options={})=>{
   const t=readTruck(),normal=t.groundNormal;
   const grade=normal?-(normal.x*Math.sin(t.heading)+normal.z*Math.cos(t.heading))/Math.max(.25,normal.y):0;
   const e=powers.effects({road:road(),wake:inWake,speed:t.speed,grade,nose,...options});
   if(globalThis.Comet?.powered){e.ram+=3;e.lift+=1.5;e.force*=1.25}
   return e;
 };
 function save(action){
   const candidate=createSkillProgression(skillProgression.serialize());
   const result=candidate.roadAction(action);
   if(!result.accepted)return result.reason;
   if(!persistSkills(candidate))return skillPersistence==='conflict'?'Career changed. Reopen the workshop.':'Save unavailable. Career unchanged.';
   skillProgression=candidate;const slots=Object.values(refreshed().slots);
   for(const id of Object.keys(powers.live))if(!slots.includes(id))delete powers.live[id];
   audio.good();return '';
 }
 const status=document.createElement('div');status.id='cb-band';status.setAttribute('role','status');stage.append(status);status.hidden=true;
 const xp=document.createElement('progress');xp.id='journey-xp';xp.setAttribute('aria-label','Career progress');$('#road-dash').append(xp);
 const marker=document.createElement('div');marker.id='mile-post';$('#road-dash').append(marker);
 const icons=['↟','»','◎','➤','↑','▰','⬡','⊕','+','◉','▣','▤','∿','⇄','≋','⋀','↶','◌'];
 const colors=['#ffae46','#72e5cd','#93caff'];
 function radio(line,duration=5,priority=1){
   if(cb.offer(line,duration,priority))chime();
 }
 function chime(){
   audio.tone(432,.06,'square',.024);audio.tone(315,.07,'sine',.028,.08);
 }
 const speaking=()=>tour.state.phase==='race';
 function reset(){
   flatbed.removeFromParent();flatbed.visible=false;
   ai=null;driver?.root.removeFromParent();driver?.trailer.removeFromParent();driver=null;
   powers=createRoadPowers();tour=createTour();run=arcadeAttemptId;cb.clear();lastSound=0;inWake=false;
   priorPause=false;lastHud=-1;refreshed();
 }
 function menu(msg=''){
   if(legacy)return false;
   const s=skillProgression.snapshot(),b=refreshed();
   const spec=byId[selected]||byId.nitro;
   const rank=b.ranks[spec.id];path=b.lanes[spec.id]??Math.min(path,spec.paths.length-1);
   const now=tune(b,spec.id),next=tune({...b,ranks:{...b.ranks,[spec.id]:Math.min(5,rank+1)},lanes:{...b.lanes,[spec.id]:path}},spec.id);
   const title=['Power','Defense','Mobility'],focus=panel.contains(document.activeElement)?document.activeElement.dataset.key:'';
   panel.classList.add('driver-tree');panel.replaceChildren();
   panel.style.setProperty('--ink',colors[spec.tree]);
   function el(parent,tag,cls,text){
     const x=skillNode(tag,cls,text);parent.append(x);return x;
   }
   function treeButton(parent,key,text,click,on=false,disabled=false){
     const x=el(parent,'button',on?'on':'',text);
     x.type='button';x.dataset.key=key;x.disabled=disabled;x.addEventListener('click',click);return x;
   }
   const row=el(panel,'header','tree-head');
   el(row,'strong','',s.points+' '+(s.points===1?'POINT':'POINTS')+'   /   LEVEL '+s.level);
   treeButton(row,'garage','Garage',()=>{priorPause=false;closeSkillMenu();arcadeShowGarage()});
   treeButton(row,'classic','Legacy upgrades',()=>{legacy=true;panel.classList.remove('driver-tree');renderClassicMenu();
     const back=treeButton(panel,'back','Back to paths',()=>{legacy=false;menu()});panel.prepend(back);back.focus()});
   treeButton(row,'resume','Done  ·  U',closeSkillMenu).id='skill-close';
   const mount=el(panel,'div','tree-slots');
   for(const k of ['q','e'])treeButton(mount,k,(k==='q'?'LEFT   /   Q':'RIGHT   /   E')+'     '+label(b.slots[k]),()=>{
     slot=k;selected=byId[b.slots[k]]?b.slots[k]:'nitro';path=0;menu()
   },slot===k);
   const tabs=el(panel,'nav','tree-tabs');
   title.forEach((t,i)=>treeButton(tabs,'disc'+i,t,()=>{selected=skills[i*6].id;path=0;menu()},spec.tree===i));
   const grid=el(panel,'div','tree-grid'),nav=el(grid,'div','tree-options');
   for(const choice of skills.filter(x=>x.tree===spec.tree)){
     treeButton(nav,choice.id,choice.name+'   '+(b.ranks[choice.id]||'–'),()=>{selected=choice.id;path=0;menu()},spec.id===choice.id);
   }
   const info=el(grid,'section','tree-info');
   el(info,'h2','',spec.name+'   '+rank+'/5').id='skill-menu-title';
   el(info,'p','',spec.hint);
   el(info,'small','',rank===0?'Unlock  ·  '+spec.duration+'s active  /  '+spec.cooldown+'s recharge':
     'Recharge  '+now.cooldown.toFixed(1)+'s'+(rank<5?'  →  '+next.cooldown.toFixed(1)+'s':'')+'    /    Active  '+(rank<5?next:now).duration.toFixed(1)+'s');
   const paths=el(info,'div','tree-paths');
   spec.paths.forEach((p,i)=>{
     const pathButton=treeButton(paths,'lane'+i,'',()=>{path=i;menu()},path===i,rank>=2&&path!==i);
     p.forEach((part,j)=>el(pathButton,'span',path===i&&rank>=[2,3,5][j]?'earned':'',part));
   });
   const gate=rewards.indexOf(spec.paths[path][2]);
   const why=gate>=0&&!b.reputation[gate]?'Defeat '+rivals[gate].name+' for rank 5.':'';
   const action=el(info,'div','tree-action');
   const commit=a=>menu(save({...a,revision:s.revision}));
   treeButton(action,'improve',rank===5?'Mastered':(rank?'Rank up':'Unlock')+'   /   1 pt',()=>commit({kind:'rank',id:spec.id,lane:path}),false,!s.points||rank>=5||!!why&&rank===4);
   treeButton(action,'equip',Object.values(b.slots).includes(spec.id)?'Equipped':'Equip '+slot.toUpperCase(),()=>commit({kind:'equip',id:spec.id,slot}),true,!rank||Object.values(b.slots).includes(spec.id));
   const hint=el(info,'small','tree-hint',msg||why||(rank===1?'Rank 2 locks the selected path.':'Rank 4 strengthens your chosen path.'));
   hint.setAttribute('role','status');
   el(info,'small','tree-hint',title[spec.tree]+' rank 3   /   '+['+4.5% pulling power','6% less damage','+5% steering'][spec.tree]+' across your build.');
   if(focus)panel.querySelector('[data-key="'+focus+'"]:not(:disabled)')?.focus({preventScroll:true});
   return true;
 }
 function close(){
   legacy=false;panel.classList.remove('driver-tree');
   if(priorPause){priorPause=false;pauseGame()}
 }
 function activate(k){
   const b=road(),id=b.slots[k],t=readTruck();
   if(!byId[id]){
     const other=k==='q'?'e':'q',slots={[k]:id,[other]:id==='mini-trucks'?'road-shield':'mini-trucks'};
     activeAbilities.configure({slots,levels:skillProgression.snapshot().abilities});return null;
   }
   const side=Math.sign(t.input.steer)||1,cs=Math.cos(t.heading),sn=Math.sin(t.heading);
   const next={x:t.position.x+cs*side*4,y:t.position.y,z:t.position.z-sn*side*4};
   const start=createVehicleCollider(t.position,t.heading,LONG_HAUL_TRUCK_COLLIDER);
   const end=createVehicleCollider(next,t.heading,LONG_HAUL_TRUCK_COLLIDER);
   const clear=id!=='dodge'||(surfaceAt(next).surface==='road'&&!arcadeVehicles.some(v=>{
     if(!v.active)return false;
     const box=createVehicleCollider(v.group.position,v.group.rotation.y,v.collider);return sweptVehicleImpact(start,end,box,box)
   })&&!obstacleCandidates(next,10).some(o=>Math.hypot(o.x-next.x,o.z-next.z)<o.radius+2.3));
   const cast=powers.cast(b,k,{active:!simulationFrozen()&&readRun().status==='running',fuel:meters.get('fuel').value,
     tipped:t.tipped,destroyed:meters.get('truck-condition').value<=0,speed:Math.abs(t.speed),grounded:t.grounded,wake:inWake,side,clear});
   if(!cast.accepted){toast(cast.reason,'',900);return cast}
   const {scale,lane,rank}=cast;
   if(id==='dodge'){
     const gain=(lane===0?5.25:4.4)*scale;
     engine.n.longHaulTruck.impulse({kind:'pulse-drive',x:cs*side*gain,z:-sn*side*gain});
   }
   if(id==='recovery'){
     if(t.tipped){
       forwardBoost.reset();engine.n.longHaulTruck.teleport({...t.lastSafe,speed:0});
       engine.n.longHaulRun.penalty({id:'recovery-'+run+'-'+cast.sequence,kind:'recovery',label:'Recovery',seconds:lane===0?4:8});
     }
     skillSteeringDamage*=.25;
     meters.restore('truck-condition',Math.min(14,rank===5&&lane===0?14:3*scale),'recovery');
   }
   if(id==='shockwave'){
     for(const v of arcadeVehicles){
       if(!v.active||v.comicFlight||!v.group.visible)continue;
       const p=v.group.position,dx=p.x-t.position.x,dz=p.z-t.position.z,range=dx*sn+dz*cs,side=dx*cs-dz*sn;
       if(Math.abs(p.y-t.position.y) > 3||range<0||range>(lane===1?53:33)*scale||Math.abs(side)>(lane===0?10:5))continue;
       const speed=13*scale;
       const event={targetId:v.id,tick:roadClock.getState().ticks,point:{x:p.x-side*.14,y:p.y+.95,z:p.z},normal:{x:-sn,z:-cs},id:v.id+'pulse'+cast.sequence,
         closingSpeed:speed,response:{severity:.45,tier:'solid',targetDamage:speed*1.5}};
       const impulse=TrafficPhysics.launch(N.solveCoupled,{position:t.position,velocity:{x:sn*(speed+v.speed),z:cs*(speed+v.speed)}},
         {...v.collider,position:p},event,{x:sn*v.speed,z:cs*v.speed},powersOf());
       v.comicFlight=impulse.body;v.hit=true;v.crumple?.(event);
     }
     if(ai&&ai.gap<0&&ai.gap> -42&&Math.abs(ai.api.getState().position.y-t.position.y)<3)tour.hit(18*scale);
   }
   const spec=byId[id],voice=skills.indexOf(spec)%6;
   audio.tone(spec.hz,.13+voice*.012,['sawtooth','triangle','sine'][spec.tree],.044);
   audio.tone(spec.hz*[1.5,1.25,2,.75,1.333,.66][voice],.14,'sine',.042,.07+voice*.012);
   toast(label(id),'good',900);arcadeRecord('ability-activated',cast);return cast;
 }
 for(const event of ['pointerdown','contextmenu'])canvas.addEventListener(event,e=>{
   if(e.pointerType==='touch'||simulationFrozen()||currentScene()!=='driving'||![0,2].includes(e.button))return;
   e.preventDefault();if(event==='contextmenu')return;
   canvas.focus({preventScroll:true});const key=e.button===0?'KeyQ':'KeyE';
   setDrivingControl(key,true);setDrivingControl(key,false);
 });
 // Bounded geometry cache. A driver leases one rig. Both trailers pivot at
 // the solver pin. Positive Z is the local direction of travel.
 const rigs=new Map(),steel=new THREE.MeshStandardMaterial({color:0xa8b5bb,metalness:.85,roughness:.28});
 const tire=new THREE.MeshStandardMaterial({color:0x191e26,roughness:.9});
 const rim=new THREE.CylinderGeometry(.6,.6,.38,16),unit=new THREE.BoxGeometry();
 function add(g,m,x,y,z,w,h,d){
   const mesh=new THREE.Mesh(unit,m);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.castShadow=false;g.add(mesh);return mesh;
 }
 function trailer(n,body,trim){
   const g=new THREE.Group();g.name='Road trailer '+n;
   add(g,steel,0,.98,0,2.75,.3,6.85);
   for(const side of [-1,1]){
     for(const z of [-2.52,-1.16]){
       const wheel=new THREE.Mesh(rim,tire);wheel.rotation.z=Math.PI/2;wheel.position.set(side*1.31,.62,z);g.add(wheel);
       add(g,steel,side*1.52,.62,z,.08,.45,.45);
     }
     add(g,trim,side*1.4,1.26,0,.12,.2,6.85);
     add(g,trim,side*1.1,.92,-3.46,.48,.18,.11);
   }
   if(n===1||n===2){
     for(let i=0;i<(n===1?1:5);i++){
       const radius=n===1?1.28:.45;
       const tube=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,6.6,18),i%2?trim:body);
       tube.rotation.x=Math.PI/2;
       tube.position.set(n===1?0:(i%3-1)*.91+(i>=3?.45:0),1.15+radius+Math.floor(i/3)*.81,0);g.add(tube);
     }
     for(const z of [-2.6,2.6])for(const x of [-1,1])add(g,steel,x*1.32,2.13,z,.12,2.14,.22);
   }else{
     const h=n===0?2.15:n===3?3.08:n===4?2.74:.6;
     add(g,body,0,1.18+h/2,0,2.75,h,6.78);
     for(let i=-3;i<=3;i++)for(const x of [-1,1]){
       add(g,i%2?trim:steel,1.38*x,1.2+h/2,i,.08,h,.09).rotation.x=n===4?.32:0;
     }
     for(const x of [-1,1])add(g,trim,x*.84,1.18+h/2,-3.41,.16,h,.09);
     if(n===3)add(g,steel,0,h+1.34,0,1.6,.32,4.7);
     if(n===4)for(const x of [-1,1])add(g,body,x*.8,4.08,0,.55,.45,6.62);
   }
   return g;
 }
 const flatbed=trailer(-1,steel,new THREE.MeshStandardMaterial({color:0xffb73b,emissive:0x692308}));
 function createDriver(i){
   if(rigs.has(i))return rigs.get(i);
   const def=rivals[i],g=createHeroTruckMesh({THREE,materials,createTruckGrounding});
   const trim=new THREE.MeshStandardMaterial({color:def.trim,emissive:def.trim,emissiveIntensity:.38,metalness:.44,roughness:.24});
   const body=new THREE.MeshPhysicalMaterial({color:def.paint,metalness:.41,roughness:.33,clearcoat:.83});
   g.root.name='Rival '+def.name;
   g.root.traverse(o=>{o.castShadow=false;if(o.material?.color?.r>o.material?.color?.g*1.55&&o.material.color.g<.26)o.material=body});
   for(const crate of g.crates)crate.visible=false;
   for(const x of [-1,1]){
     const h=[1.6,1.1,2.1,.72,2.36][i];
     add(g.body,steel,x*1.39,2.64,-.52,.23,h+.88,.26);
     add(g.body,trim,x*1.35,1.67,1,.19,.19,4.82);
     add(g.body,body,x*1.12,2.8,.34,.38,h,.64).rotation.z=x*(i===1?.39:i===4?-.22:0);
   }
   for(let j=0;j<=i;j++)add(g.body,trim,(j-i/2)*.39,3.72,1.42,.28,.21,.36);
   if(i===0)add(g.body,body,0,1.1,3.92,3.55,.78,.31);
   if(i===1)add(g.body,trim,0,3.2,-1.76,3.1,.19,1.16).rotation.x=.32;
   if(i===2)add(g.body,steel,0,1.16,3.92,3.65,1.7,.29).rotation.x=.25;
   if(i===3)add(g.body,body,0,3.76,.48,2.74,.66,2.8);
   if(i===4)add(g.body,body,0,2.64,-1.1,2.73,2.73,2.3);
   g.trailer=trailer(i,body,trim);rigs.set(i,g);return g;
 }
 function poseTrailer(g,state){
   const h=state.trailer;g.visible=!!h;if(!h)return;
   if(g.parent!==dynamicRoot)dynamicRoot.add(g);
   const plane=groundSample({x:h.x,y:h.y,z:h.z}),floor=Math.max(h.y-.92,plane.height);
   g.position.set(h.x,floor,h.z);g.rotation.set(-Math.atan2(h.y-.92-floor,3.65),h.yaw,state.bodyRoll*.22,'YXZ');
 }
 function spawn(index,p,t){
   lastSound=0;
   const def=rivals[index],motor=N.createEngine({kits:createLongHaulProductKits(N).kits,tick:{maxDelta:1/15}});
   motor.world.__longHaulScene='driving';
   const api=motor.n.longHaulTruck;
   api.teleport({x:p.x,y:p.y+.92,z:p.z,speed:clamp(t.speed+4,11,def.speed),heading:p.heading,
     groundNormal:{x:0,y:1,z:0},surfaceGrip:1,surface:'road',groundHeight:p.y});
   motor.tick(0);api.setCargo({profileId:'standard',massKg:def.mass});
   motor.n.longHaulTruckDynamicsProfile.configure({maximumForwardSpeed:def.speed,engineAcceleration:6.4+index*.15,brakeForce:14});
   ai={motor,api,index,def,fault:0,gap:68,contact:false,position:null,civil:new Set()};
   driver=createDriver(index);dynamicRoot.add(driver.root);radio(def.name+'   /   '+def.story,6);
 }
 function dismiss(){
   driver?.root.removeFromParent();driver?.trailer.removeFromParent();driver=null;ai=null;
 }
 function updateRival(dt,player,progress){
   const s=tour.state,index=s.region,entry=s.phase==='radio'&&progress%10000>=8000;
   const p=entry?endlessHighwayPoint(course,progress-66,4.1):null;
   const free=p&&Number.isFinite(p.y)&&!arcadeVehicles.some(v=>v.active&&Math.hypot(p.x-v.group.position.x,p.z-v.group.position.z)<20);
   const current=ai?.api.getState(),here=endlessHighwayPoint(course,progress);
   const lane=(player.position.x-here.x)*Math.cos(here.heading)-(player.position.z-here.z)*Math.sin(here.heading);
   const gap=current?progress-endlessHighwayProgress(course,current.position):66;
   const at=progress-gap,preview=Math.max(12,Math.abs(current?.speed||0)*.73);
   const base=current&&endlessHighwayPoint(course,at),ahead=current&&endlessHighwayPoint(course,at+preview);
   const surface=current&&surfaceAt(current.position),w=surface?.road?.edge?.width||12;
   const sight=current&&RoadTour.passingWindow(base,ahead,endlessHighwayPoint(course,at+preview*2),w,arcadeWetness,current.speed);
   const blocked=freightProtectedProgress(progress)||freightProtectedProgress(at)||sight?.safe===false;
   const events=tour.advance(dt,{progress,gap,active:true,failed:readRun().status==='failed',blocked,canSpawn:free,
     side:Math.sign(lane)||1,lane,lateral:player.lateralSpeed});
   for(const e of events){
     const def=rivals[e.id],zone=territories[e.id];
     if(e.type==='region'){
       cb.border();
       radio(zone.name+'   /   '+zone.hazard+'   ·   Tier '+(s.tier+1));
     }
     if(e.type==='radio'){
       radio('CB   /   '+def.name+'   ·   '+def.warn,5,2);
       radio('You   /   '+def.reply,4);
     }
     if(e.type==='spawn')spawn(e.id,p,player);
     if(e.type==='warn')radio(def.move+'   /   '+def.attack,3.7,3);
     if(e.type==='victory'){
       const won=road().reputation[e.id]>0;
       const error=save({kind:'victory',id:e.id,receipt:arcadeAttemptId+'/'+e.band,revision:skillProgression.snapshot().revision});
       if(!error&&won){meters.restore('fuel',5+s.tier,'rival-mastery');powers.timers[road().slots.q]=0}
       radio(error||def.lost+'   /   '+(won?'Mastery • Fuel + quick charge':def.reward+' unlocked'),6,4);
       if(!error)radio('You   /   '+def.farewell,4);
       dismiss();
     }
     if(e.type==='escaped'||e.type==='failed'){
       dismiss();cb.clear();
       if(e.type==='escaped')radio('Escaped '+def.name,2.3,4);
     }
   }
   if(!ai||!current)return;
   const v=current,pos=v.position,cs=Math.cos(v.heading),sn=Math.sin(v.heading);
   ai.gap=gap;ai.fault=Math.max(0,ai.fault-dt);
   let nearest=Infinity,safeSpeed=99;
   const box=createVehicleCollider(pos,v.heading,LONG_HAUL_TRUCK_COLLIDER);
   const playerBox=createVehicleCollider(player.position,player.heading,LONG_HAUL_TRUCK_COLLIDER);
   const target=player.effectiveMass||7800;
   const collide=(hit,other,mass)=>{
     const rel={x:v.velocity.x-other.x,z:v.velocity.z-other.z};
     const closing=-rel.x*hit.normal.x-rel.z*hit.normal.z;
     if(closing<.7)return;
     const event={...hit,tick:roadClock.getState().ticks,closingSpeed:closing,effectiveMass:v.effectiveMass,targetMass:mass};
     const r=TrafficPhysics.launch(N.solveCoupled,v,{position:player.position,...LONG_HAUL_TRUCK_COLLIDER},event,other);
     ai.api.impulse(r.impulse);
     const brace=1-powersOf().brace;
     engine.n.longHaulTruck.impulse({kind:'comic-impact',x:(r.body.physical[0]-other.x)*brace,z:(r.body.physical[2]-other.z)*brace,yawDelta:r.body.spin[1]*.11,allowTip:false});
     tour.hit(5+closing*(powers.live.ram?4.6:1.45));powers.impact(true);
     spendTruckDamage(Math.min(13,closing*.68),'rival-contact');ai.fault=.9;audio.hit();
     if(!(ai.react>s.age)){
       radio(ai.def.name+'   /   '+ai.def.contact,3.2,0);
       ai.react=s.age+6;
     }
   };
   const hit=sweptVehicleImpact(ai.prev||box,box,ai.last||playerBox,playerBox);
   if(hit&&!ai.contact&&arcadeRecoveryGrace<=0)collide(hit,player.velocity,target);
   ai.contact=!!hit;ai.prev=box;ai.last=playerBox;
   for(const car of arcadeVehicles){
     if(!car.active||!car.group.visible)continue;
     const cp=car.group.position,dx=cp.x-pos.x,dz=cp.z-pos.z,d=sn*dx+cs*dz;
     if(Math.abs(cp.y-pos.y)>3||Math.abs(dx*cs-dz*sn)>4||d>76||d< -12)continue;
     if(d>0&&d<nearest){nearest=d;safeSpeed=Math.max(0,car.speed+(d-sight.spacing)*.51)}
     if(car.comicFlight)continue;
     const cb=createVehicleCollider(cp,car.group.rotation.y,car.collider);
     if(!vehicleCollidersOverlap(box,cb))continue;
     const touch=sweptVehicleImpact(box,box,cb,cb);if(!touch)continue;
     const incoming={x:Math.sin(car.group.rotation.y)*car.speed,z:Math.cos(car.group.rotation.y)*car.speed};
     const closing=(incoming.x-v.velocity.x)*touch.normal.x+(incoming.z-v.velocity.z)*touch.normal.z;
     if(closing<=1)continue;
     const event={...touch,closingSpeed:closing,tick:roadClock.getState().ticks,response:{severity:Math.min(1,closing/26)}};
     const pair=TrafficPhysics.launch(N.solveCoupled,v,{...car.collider,position:cp},event,incoming);
     car.comicFlight=pair.body;car.hit=true;ai.api.impulse(pair.impulse);tour.hit(closing*.9);
   }
   const command=tour.intent({lane,width:w,unsafe:!sight.safe,blocked:blocked||nearest<Math.max(38,sight.spacing),ahead:blocked?Math.min(safeSpeed,Math.max(5,player.speed-4)):safeSpeed,
     gap,wet:arcadeWetness,bend:Math.sin(ahead.heading-base.heading),speed:player.speed});
   const aim=endlessHighwayPoint(course,at+preview,blocked?0:command.lane);
   const error=Math.atan2(aim.x-pos.x,aim.z-pos.z)-v.heading;
   const steering=clamp(Math.sin(error)*2.7-v.yawRate*.45,-1,1);
   const ground=RoadPhysics.sampleRigSupport(v,groundSample(pos),groundSample,surface.grip);
   ai.api.input({throttle:ai.fault>0?0:clamp((command.speed-v.speed)*.65,0,1),brake:clamp((v.speed-command.speed)*.33,0,1),
     steer:steering,wheelSupport:ground.wheels,surfaceGrip:ground.grip??surface.grip,groundNormal:ground.normal,groundHeight:ground.height,
     surface:surface.surface,roadMaterial:surface.material,roadClass:surface.road?.edge.roadClass});
   ai.motor.tick(dt);if(v.tipped)tour.hit(dt*30);
   if(ai.index===1&&command.committing&&settings.motion&&Math.floor(s.age*11)!==Math.floor((s.age-dt)*11))debrisPuff(pos,1,1.55);
   if(s.age>lastSound){audio.tone(ai.def.hz+Math.abs(v.speed)*1.35,.31,ai.def.wave,clamp(.034-Math.abs(gap)*.0004,0,.03));
     if(Math.abs(gap)<38)audio.tone(ai.def.hz*(ai.index===4?1.5:2)+v.speed*.7,.16,'triangle',.008,.06);
     lastSound=s.age+.22+ai.index*.021}
 }
 // A pair of roof fittings calls out the equipped disciplines from behind.
 // Keep the meshes across skill swaps and restarts. Only the ownership changes.
 const glow=new THREE.Group(),lights=[],badges=[],rings=[],fittings=[];
 const outlets=new THREE.CylinderGeometry(.16,.19,1,12);
 const fin=new THREE.CylinderGeometry(.4,.4,.12,3);
 const seals=[new THREE.CylinderGeometry(.12,.12,.06,6),new THREE.TorusGeometry(.095,.028,5,16),
   new THREE.ConeGeometry(.15,.25,4),new THREE.OctahedronGeometry(.137),new THREE.CylinderGeometry(.125,.125,.065,8)];
 for(let i=0;i<2;i++){
   const lamp=new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffb13d,emissiveIntensity:1.2});
   lights.push(add(glow,lamp,(i?1:-1)*1.16,1.31,-4.02,.37,.11,.08));
   const group=new THREE.Group();
   group.position.set((i?1:-1)*.98,4.67,.56);
   const pipe=new THREE.Mesh(outlets,lamp),panel=new THREE.Mesh(unit,lamp),wing=new THREE.Mesh(fin,lamp);
   panel.scale.set(.54,.25,.65);wing.rotation.z=Math.PI*.5;
   group.add(pipe,panel,wing);glow.add(group);fittings.push(group);
   const ring=new THREE.Mesh(new THREE.RingGeometry(.94,1,48),new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide}));
   ring.rotation.x=-Math.PI*.5;ring.position.y=.16;glow.add(ring);rings.push(ring);
 }
 for(let i=0;i<5;i++){
   const badge=new THREE.Mesh(seals[i],new THREE.MeshStandardMaterial({color:rivals[i].trim,metalness:.62,emissive:rivals[i].trim,emissiveIntensity:.16}));
   badge.position.set((i-2)*.32,4.06,-.32);if(i===0||i===4)badge.rotation.x=Math.PI*.5;
   glow.add(badge);badges.push(badge);
 }
 function step(dt){
   globalThis.Comet?.tick(dt);
   if(run!==arcadeAttemptId)reset();
   if(!course||simulationFrozen())return;
   const t=readTruck(),p=t.position,cs=Math.cos(t.heading),sn=Math.sin(t.heading);
   if(cb.advance(dt))chime();
   const wake=inWake;
   inWake=arcadeVehicles.some(v=>{
     if(!v.active||v.comicFlight||v.speed<6)return false;
     const q=v.group.position,d=(q.x-p.x)*sn+(q.z-p.z)*cs;
     return d>4&&d<(road().lanes.draft===0?45:28)&&Math.abs((q.x-p.x)*cs-(q.z-p.z)*sn)<2.5&&Math.abs(p.y-q.y)<3;
   });
   const draft=powers.live.draft;
   if(draft?.rank===5&&draft.lane===1&&wake&&!inWake&&!draft.burst&&t.speed>10){
     draft.burst=true;engine.n.longHaulTruck.impulse({kind:'pulse-drive',speedDelta:3});toast('Slingshot   +3 m/s','good',1200);
   }
   const ended=powers.tick(dt,{active:true,grounded:t.grounded,tipped:t.tipped,speed:t.speed,road:road(),
     fuel:meters.get('fuel').value,throttle:t.input.throttle,destroyed:meters.get('truck-condition').value<=0});
   for(const id of ended)audio.tone(byId[id].hz*.5,.095,'sine',.023);
   if(!course.endless)return;
   const progress=endlessHighwayProgress(course,p);
   updateRival(dt,t,progress);
   const s=tour.state,phase=(s.progress%1600)/1600;
   if(!powersOf().dustRunner&&t.grounded&&phase>.72&&Math.abs(t.speed)>14&&[0,1].includes(s.region)&&!freightProtectedProgress(progress)){
     const n=Math.sin(phase*14)*(s.region?1.1:.68)*dt;
     engine.n.longHaulTruck.impulse({kind:'pulse-drive',x:n*cs,z:-n*sn});
   }
 }
 function hud(){
   const s=tour.state,b=road(),classic=activeAbilities.snapshot(),snapshot=skillProgression.snapshot();
   const dash=$('#road-dash');if(dash.hidden)return;
   xp.max=snapshot.levelSpan||1;xp.value=snapshot.xpIntoLevel;
   marker.textContent=(s.progress/1000).toFixed(2)+' km  ·  '+territories[s.region].name.toUpperCase();
   const stats=$('#road-score');stats.hidden=true;
   const score=arcadeScore.snapshot();
   if(score.pending>0&&score.pending!==lastTick){lastTick=score.pending;reel=readRun().rawTime+1.6}
   const combo=readRun().rawTime<reel?'×'+score.multiplier+'  +'+score.pending:'';
   status.textContent=cb.text?cb.text:ai?ai.def.name+'  /  '+Math.ceil(s.health)+' hp   ·   '+Math.round(Math.abs(ai.gap))+' m '+(ai.gap>0?'behind':'ahead'):combo;
   const t=readTruck();
   const urgent=t.tipped||t.rollMode==='critical'||meters.get('fuel').value<=.01||
     (freightState?.onboard&&Math.abs(s.progress-freightState.contract.deliveryProgress)<45);
   status.hidden=!!urgent||!status.textContent;
   for(const [i,key] of ['q','e'].entries()){
     const id=b.slots[key],spec=byId[id],rest=powers.timers[id]||classic.cooldowns[id]||0,active=powers.live[id];
     const value=rest>0?Math.ceil(rest)+'s':label(id);
     const hot=$('#trigger-'+key.toUpperCase());
     const text=key.toUpperCase()+'  '+value;
     hot.disabled=rest>0;hot.textContent=text;
     hot.title=label(id)+'  /  '+(i?'Right':'Left')+' click';hot.setAttribute('aria-label',hot.title+' '+value);
     hot.dataset.live=active?'yes':'no';
     hot.style.setProperty('--charge',(100-100*clamp(rest/(spec?tune(b,id).cooldown:12),0,1))+'%');
     hot.style.setProperty('--badge',JSON.stringify(icons[skills.indexOf(spec)]||'✦'));
     hot.style.setProperty('--ink',colors[spec?.tree??2]);
     const touch=document.querySelector('[data-action="'+(i?'abilityE':'abilityQ')+'"]');
     if(touch){
       touch.setAttribute('aria-label',label(id)+' '+(rest>0?value:'ready'));
       touch.textContent=rest>0?value:({frame:'Frame',nitro:'Nitro',drift:'Drift',unstoppable:'Rush',absorb:'Buffer',cargo:'Cargo',lock:'Grip',dodge:'Dodge',turn:'Turn',air:'Air',draft:'Draft',phantom:'Ghost',giant:'Giant',burst:'Burst',shockwave:'Pulse',recovery:'Reset',overdrive:'Pull','mini-trucks':'Minis','road-shield':'Plates'})[id]||value;
       touch.disabled=rest>0;
     }
   }
 }
 let lastHud=-1;
 function render(sceneId,dt){
   if(sceneId!=='driving'||simulationFrozen()||!truckRig){status.hidden=true;return}
   if(!course?.endless)return;
   if(run!==arcadeAttemptId)reset();
   const b=road(),t=readTruck();
   glow.visible=true;
   if(glow.parent!==truckRig.root)truckRig.root.add(glow);
   poseTrailer(flatbed,t);
   if(t.trailer&&freightCargoRoot&&freightCargoRoot.children.length){
     if(freightCargoRoot.parent!==flatbed)flatbed.add(freightCargoRoot);
     freightCargoRoot.position.set(t.loadShift?.x*.14||0,1.78,0);
   }
   if(ai&&driver){
     const v=ai.api.getState();
     driver.root.position.set(v.position.x,v.position.y-.92,v.position.z);
     driver.root.rotation.y=v.heading;
     const q=v.reactiveBody.quaternion;driver.leanPivot.quaternion.set(q.x,q.y,q.z,q.w);
     for(const wheel of driver.wheels)wheel.rotation.x=v.wheelTravel/.68;
     for(const axle of driver.steering)axle.rotation.y=v.steeringAngle;
     poseTrailer(driver.trailer,v);
   }
   for(let i=0;i<2;i++){
     const id=b.slots[i?'e':'q'],a=powers.live[id],ring=rings[i],spec=byId[id];
     const rank=b.ranks[id]||1,voice=spec?skills.indexOf(spec)%6:0,kit=fittings[i];
     const trim=colors[spec?.tree??2];
     lights[i].material.emissive.set(trim);lights[i].scale.x=.27+.11*rank;
     lights[i].material.emissiveIntensity=a?1.75:.42;
     kit.visible=!!spec&&rank>=2;
     if(kit.visible){
       kit.children.forEach((m,n)=>m.visible=n===spec.tree);
       kit.children[spec.tree].material.emissive.set(trim);
       kit.children[spec.tree].material.emissiveIntensity=a?1.75:.42;
       kit.children[0].scale.y=.26+rank*.085;
       kit.position.y=4.67+rank*.023;
       kit.rotation.x=(b.lanes[id]===1?-.16:.16)+voice*.021;
     }
     ring.visible=!!a&&settings.motion&&!settings.reducedEffects;
     if(ring.visible){
       ring.material.color.setHSL((skills.indexOf(spec)*.127)%1,.95,.61);
       ring.material.opacity=Math.max(0,.75-a.age*.95);
       const size=1+a.age*(id==='shockwave'?37:4+voice);
       ring.scale.set(size*(spec.tree===2?.61:1),size*(spec.tree===0?1.3:1),1);
       ring.rotation.z=voice*.25+a.age*(spec.tree===2?1.8:0);
     }
   }
   badges.forEach((m,i)=>m.visible=!!b.reputation[i]);
   if(dt>0&&Math.abs(lastHud-readRun().rawTime)>=.05||lastHud<0){hud();lastHud=readRun().rawTime}
 }
 globalThis.Highway={menu,close,activate,step,render,fromPause(){priorPause=true},
   open(){const b=refreshed();selected=byId[b.slots.q]?b.slots.q:'nitro';slot='q';path=0;legacy=false},
   rebirth(){
     flatbed.removeFromParent();flatbed.visible=false;glow.visible=false;reel=lastTick=0;
     powers=createRoadPowers();dismiss();cb.clear();inWake=false;nose=true;
     const s=tour.state;
     if(['race','failed'].includes(s.phase))Object.assign(s,{phase:'open',age:0,cooldown:0,lead:0,health:100+Math.min(80,s.tier*12)});
   },
   rivalPose:()=>ai?.api.getState(),region:()=>tour.state.region,density:()=>course?.endless?Math.min(4,Math.floor(tour.state.region/2)+tour.state.tier):0,
   trafficKind:(variant,i)=>course?.endless?territories[tour.state.region].fleet[(i+variant)%6]:undefined,
   weather:()=>course?.endless?Math.min(.9,territories[tour.state.region].wet*(.5-.5*Math.cos(tour.state.progress/260))+tour.state.tier*.035):0,
   effects:powersOf,impact(e){powers.impact(nose);nose=true},
   contact(e){nose=-(e.normal.x*Math.sin(e.heading)+e.normal.z*Math.cos(e.heading))>.65},
   protect:n=>powers.protect(n,nose,road()),refresh:refreshed,duel:speaking,
   state:()=>({tour:{...tour.state},driver:ai?.def.name,gap:ai?.gap,slots:{...road().slots},timers:{...powers.timers},active:Object.keys(powers.live),wake:inWake})};
})();
