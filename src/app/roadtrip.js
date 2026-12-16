/* The American Arcade Roadtrip presentation. The game kits own all balances,
 * controls and vehicle motion. This adapter reads the committed run. */
(()=>{
 'use strict';
 const stage=$('#game-stage'), body=document.body;
 body.classList.add('roadtrip');
 function node(tag,id,container,html=''){
   const el=document.createElement(tag);el.id=id;el.innerHTML=html;container.append(el);return el;
 }
 const text=(id,value)=>{const el=document.getElementById(id);if(el.textContent!==String(value))el.textContent=value};
 function button(id,parent,label,action){
   const b=node('button',id,parent);b.type='button';b.textContent=label;b.addEventListener('click',action);return b;
 }
 const shield=`<svg viewBox="0 0 88 94" aria-hidden="true"><path d="M5 12 L22 5 Q45 15 66 5 L83 12 V44 Q79 72 44 89 Q9 72 5 44Z" fill="#142e46" stroke="#fff1d4" stroke-width="6"/><path d="M8 14 L23 8 Q44 18 65 8L80 14 V30 H8Z" fill="#d93628"/><path d="M7 30H81" stroke="ivory" stroke-width="4"/><text x="44" y="69" text-anchor="middle" fill="ivory" font-family="Road" font-size="46">66</text></svg>`;
 $('.title-wordmark').innerHTML=`<span class="wings">★　 THE　 ★</span><b>LONG</b><b>HAUL</b>`;
 $('.title-footer').innerHTML='AMERICAN FREIGHT　 /　 COAST TO COAST';
 const badge=node('div','highway-shield',$('.title-card'),shield);
 const showroom=node('section','rig-plate',stage);
 showroom.hidden=true;
 const dash=node('section','road-dash',stage,`
   <aside id="freight-ticket"><div id="ticket-head"></div><strong id="ticket-name"></strong><div id="ticket-where"></div><div id="ticket-rule"></div></aside>
   <div id="fork-signs"><span id="fork-wide"></span><span id="fork-express"></span></div>
   <div id="road-score"><b id="combo-now"></b><span id="points"></span><span id="level"></span></div>
   <div id="dash-meters"><div id="speedometer">
    <svg viewBox="0 0 150 150" aria-hidden="true"><circle cx="75" cy="75" r="70" fill="#0d1920" stroke="#bdcdcc" stroke-width="6"/><circle cx="75" cy="75" r="61" stroke="#ffeaba" stroke-width="6" stroke-dasharray="2 6" fill="none"/>
    <path d="M116 31 A60 60 0 0 1 128 104" fill="none" stroke="#f2462f" stroke-width="7"/>
    <g id="needle"><path d="M72 80 L75 12 78 80Z" fill="#ffa926"/></g><circle cx="75" cy="75" r="8" fill="#cad9dc"/>
    <text x="75" y="95" id="mph" fill="white" stroke="#0d1920" stroke-width="5" paint-order="stroke" text-anchor="middle" font-family="Road" font-size="49"></text>
    <text x="75" y="117" fill="#ffc54d" font-family="Road" font-size="18" text-anchor="middle">MPH</text></svg></div>
    <div id="mechanics"><label>FUEL <span id="fuel-read"></span></label><meter id="fuel-gauge" low="25" high="45" optimum="95" max="100"></meter><label>RIG <span id="rig-read"></span></label><meter id="rig-gauge" low="25" high="45" optimum="95" max="100"></meter></div>
   </div>
   <div id="haul-region"></div><div id="dispatch-note" role="status"></div>
   <div id="road-receipt" role="status"></div><nav id="trip-actions" aria-label="Trip menu"></nav>`);
 dash.hidden=true;
 const actions=$('#trip-actions');
 const map=()=>{if(currentScene()!=='driving'||launchIntro.active)return;mapOpen=!mapOpen;releaseDrivingInput();updateMapPanel();audio.click();if(mapOpen)$('#fold-map').focus();else $('#game-canvas').focus()};
 for(const code of ['Q','E']){
   button('trigger-'+code,actions,code,()=>{
     if(!simulationFrozen()){setDrivingControl('Key'+code,true);setDrivingControl('Key'+code,false)}
   });
 }
 button('map-short',actions,'Map · M',map);
 button('skills-short',actions,'Skills · U',openSkillMenu);
 button('trip-pause',actions,'Pause',pauseGame).setAttribute('aria-label','Pause');
 button('fold-map',$('.map-head'),'Drive · M',map);
 $('#map-panel h2').textContent='Interstate atlas';
 $('#map-panel .map-head>div>div').textContent='FREIGHT NETWORK';
 const routeLine=node('div','map-stop-list',$('#map-panel'));
 const pauseCard=$('.pause-card');
 pauseCard.querySelector('h2').textContent='Pull over';
 const ticket=node('div','trip-review',pauseCard);
 const garage=()=>{if(!course?.endless)return;resumeGame();if(currentScene()==='driving')arcadeShowGarage()};
 const pausedNav=$('.pause-actions');
 const garageButton=button('open-workshop',pausedNav,'Garage',garage);
 pausedNav.insertBefore(garageButton,$('#pause-settings-btn'));
 const more=button('inspect-skills',pausedNav,'Skills',()=>{resumeGame();globalThis.Highway?.fromPause();openSkillMenu()});
 pausedNav.insertBefore(more,$('#pause-settings-btn'));
 button('trip-map',pausedNav,'Map',()=>{resumeGame();map()});
 // Native controls retain the settings descriptors, storage and update functions.
 const settingsSheet=node('section','cab-controls',stage,`<header><h2>Cab setup</h2></header><div id="cab-rows"></div><details><summary>Driver’s guide</summary><p>W / S · drive and reverse. A / D steer. Hold Space or Turbo for continuous thrust, Shift drifts and X brakes hard. Q and E trigger your left and right skills. Mouse buttons and controller bumpers work too. Open Skills to select a slot and a path. The second rank locks your path. Listen for a rival on the CB. Disable their rig or stay 120 m ahead for five seconds to win. C switches to close chase. M opens the atlas and U builds skills. Tap F to repair when stopped or flip an overturned rig. Hold F for one second to return to the road. Use B on a controller or the on-screen recovery button. R restarts. Esc pauses.</p><p>Drive through a colored gate and deliver to blue. Wide protects the load. Hold Express between the posts without hitting anything. On touch, pause for Skills and Map. A missed receiver costs the premium. Clean passes earn XP.</p></details>`);
 settingsSheet.hidden=true;
 const back=button('cab-back',settingsSheet.firstElementChild,'Back',()=>$('#settings-back-btn').click());
 const controls=[
  ['steering','Steering',75,125],['motion','Camera motion'],['hitStop','Impact pause',0,100],
  ['sound','Sound'],['masterVolume','Volume',0,100],['effectsVolume','Effects',0,100],
  ['reflections','Reflections',['Off','Low','High']],['graphicsQuality','Detail',['Low','Medium','High']],['renderResolution','Resolution',['Performance','Balanced','Sharp']],
  ['uiScale','HUD scale',75,150],['hudOpacity','HUD opacity',75,100],['fov','Field of view',50,90],['reducedEffects','Reduce effects']
 ];
 settings.reflections??=settings.quality?'High':'Low';
 const sync=[];
 for(const [id,label,min,max] of controls){
   const row=document.createElement('label');$('#cab-rows').append(row);
   const caption=document.createElement('span');caption.textContent=label;row.append(caption);
   const field=node(Array.isArray(min)?'select':'input','cab-'+id,row);
   if(Array.isArray(min))for(const value of min)field.add(new Option(value,value));
   else if(max){field.type='range';field.min=min;field.max=max}
   else field.type='checkbox';
   const value=node('output','value-'+id,row);
   const update=()=>{
     const current=id==='hitStop'?Math.round(settings[id]*100):settings[id];
     if(field.type==='checkbox')field.checked=current;else field.value=current;
     value.textContent=max?current+(id==='fov'?'°':'%'):'';
   };
   sync.push(update);update();
   field.addEventListener('input',()=>{
     settings[id]=field.type==='checkbox'?field.checked:max?Number(field.value)/(id==='hitStop'?100:1):field.value;
     if(id==='graphicsQuality')settings.quality=settings[id]!=='Low';
     if(id==='sound')audio.ensure();
     update();applySettings();saveSettings();resize();setScale();
   });
 }
 const setScale=()=>{
   stage.style.setProperty('--trip-scale',clamp(Number(settings.uiScale)||100,75,150)/100);
   stage.style.setProperty('--trip-opacity',clamp(Number(settings.hudOpacity)||94,75,100)/100);
   body.classList.toggle('still-road',!settings.motion);
 };
 setScale();
 const coarse=matchMedia('(any-pointer: coarse)');
 const mobile=()=>body.classList.toggle('handheld',coarse.matches||navigator.maxTouchPoints>0);
 mobile();coarse.addEventListener('change',mobile);
 const act=name=>touchControls.querySelector('[data-action="'+name+'"]');
 for(const [name,title] of Object.entries({steerLeft:'◀',steerRight:'▶',throttle:'GO',brake:'STOP',boost:'TURBO',drift:'SLIDE',interact:'FIX',upgrades:'Build',map:'Map',pause:'Pause'}))act(name).textContent=title;
 for(const el of touchControls.querySelectorAll('button')){
   el.addEventListener('click',e=>{if(e.detail===0){const code=LONG_HAUL_CONTROLS[el.dataset.action].keys[0];if(touchDrivingAllowed(code)){setDrivingControl(code,true);setDrivingControl(code,false)}}});
 }
 let priorPanel='',lastUpdate=-Infinity,receipt=null,receiptUntil=0,notice=[],lastEvent='',lastRun='',focusTarget=null;
 const next=save=>{const n=save.deliveries||0,tier=LongHaulRating(n);return {rank:tier.rank,label:tier.next?`${tier.next-n} to Rig ${tier.rank+1}`:'Fully licensed'}};
 function recordOfRun(){
   const save=arcadeCachedSave??arcadeUpgradeState();
   const skills=skillProgression.snapshot(),tier=next(save);
   return `<b>License　★ ${tier.rank}　 ·　$${Number(save.cash||0).toLocaleString()}</b><br>${tier.label} · Rig +${tier.rank*3.5}% power / +${tier.rank*3}% brakes<br>${skills.xpIntoLevel} / ${skills.levelSpan} XP · Pass close or take a clean Express line to earn skill points.`;
 }
 function notify(message,duration=2000){
   if(!isContinuousFreight()||currentScene()!=='driving'||simulationFrozen())return false;
   message=String(message).replace(' LOST · BUILD AGAIN',' COMBO PTS LOST');
   if(!notice.some(x=>x.message===message)&&notice.length<3)notice.push({message,duration,until:0});
   return true;
 }
 function event(e){
   if(e.type==='loading-route-complete')audio.freight('clean');
   if(e.type==='cargo-picked-up'){
     notice=[];lastEvent=e.route==='risky'?'Express freight':'Wide freight';
   }
   if(e.type==='receiver-missed'||e.type==='pickup-missed'){notice=[];audio.freight('miss')}
   if(e.type==='cargo-lost'){
     receipt={title:'Load lost · $0',info:({'receiver-missed':'Receiver missed twice','deadline-expired':'Time expired','cargo-destroyed':'Cargo destroyed'})[e.reason]||'Replacement ahead'};
     receiptUntil=readRun().rawTime+3;
   }
 }
 function settle(e,ok){
   const tier=next(arcadeCachedSave??{});
   receipt={title:`${ok?'Paid':'In this tab'} +$${e.cash}`,info:`${Math.round(e.condition)}% · $${e.servicePay||0} service · ${tier.label}`,
     full:`Freight $${e.cash-e.timeBonus-(e.servicePay||0)} + time $${e.timeBonus} + service $${e.servicePay||0} = $${e.cash} · ${tier.label}`};
   receiptUntil=readRun().rawTime+3.5;
 }
 // Only visual scenery. Stable 300 m lots follow the exact streamed centreline.
 const sights=new Map(),root=new THREE.Group();root.name='Freight corridor';
 const arrow=new THREE.Shape();
 arrow.moveTo(-1.8,-2.8);arrow.lineTo(0,3);arrow.lineTo(1.8,-2.8);
 arrow.lineTo(0,-.95);arrow.closePath();
 const chevron=new THREE.ShapeGeometry(arrow);
 const enamel=[0x51ebba,0xffc537].map(color=>new THREE.MeshBasicMaterial({
   color,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-5
 }));
 const grovePaint=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
 grovePaint.userData.lhCelKind='grove';
 function retire(object){
   if(object.material===grovePaint)object.geometry.dispose();
   object.removeFromParent();
 }
 let scenicCourse=null,cell=-1;
 function scenery(s){
   if(root.parent!==dynamicRoot)dynamicRoot.add(root);
   if(scenicCourse!==course){for(const object of sights.values())retire(object);root.clear();sights.clear();scenicCourse=course;cell=-1}
   const current=Math.floor(Math.max(0,s)/100);
   if(current===cell)return;
   cell=current;
   const active=new Set();
   if(course.seed.startsWith('haul-procedural-safe-pass1-')){
     for(let lot=Math.max(0,current-2);lot<=current+7;lot++){
       const key='grove:'+lot;active.add(key);
       const previous=sights.get(key);
       if(previous){
         const g=previous.geometry;
         g.setDrawRange(0,lot>current+3?g.userData.distantCount:g.index.count);
         continue;
       }
       const family=LongHaulRegions.routeAt(course.seed,lot*100+50).current.family;
       const geometry=LongHaulGrove(THREE,lot,hashText(course.seed+key),family,
         at=>endlessHighwayPoint(course,at),(x,z)=>terrainHeight(course,x,z),
         (x,z,margin)=>roadSceneryPositionAllowed(course,x,z,margin));
       if(lot>current+3)geometry.setDrawRange(0,geometry.userData.distantCount);
       const mesh=new THREE.Mesh(geometry,grovePaint);
       mesh.name=key;mesh.receiveShadow=true;root.add(mesh);sights.set(key,mesh);
     }
   }
   for(let i=Math.max(0,Math.floor((s-300)/300));i<=(s+1050)/300;i++){
     const hash=hashText(course.seed+':lot:'+i)>>>0;
     const at=155+i*300+hash%78;
     const p=endlessHighwayPoint(course,at);
     if(!p||!Number.isFinite(p.heading))continue;
     const family=LongHaulRegions.routeAt(course.seed,at).current.family;
     const asset=i%2===0&&course.seed.startsWith('haul-procedural-safe-pass1-')?'summit':{desert:'mesa',east:'mill',plains:'silo'}[family];
     if(!asset||asset==='mill'&&i%2===1)continue;
     for(const side of asset==='mesa'&&i%3===1?[-1,1]:[(hash%3===0?-1:1)*(i%2?-1:1)]){
       const key=i+':'+side;active.add(key);if(sights.has(key))continue;
       const offset=side*((asset==='summit'?243:asset==='mesa'?102:78)+hash%24);
       const x=p.x+Math.cos(p.heading)*offset,z=p.z-Math.sin(p.heading)*offset;
       // Road projection is local to the drivable area. Distant props need
       // full swept segment clearance, even outside the projection radius.
       const radius=asset==='summit'?174:asset==='mesa'?57:32;
       if(course.edges.some(edge=>edge.samples.some((b,j,points)=>{
         if(!j)return false;
         const a=points[j-1],dx=b.x-a.x,dz=b.z-a.z;
         const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
         const allowance=radius+Math.max(a.width||0,b.width||0,edge.width||0)/2;
         return (x-a.x-t*dx)**2+(z-a.z-t*dz)**2<allowance**2;
       })))continue;
       const obj=LongHaulKit(THREE,asset);
       obj.position.set(x,terrainHeight(course,x,z)-.5,z);
       obj.rotation.y=p.heading+side*.71;obj.scale.setScalar(.86+(hash%22)*.014);
       if(asset==='summit'){
         obj.scale.set(1.12,.47+.13*(hash%3),1.12);
         obj.position.y-=18;
       }
       root.add(obj);sights.set(key,obj);
     }
   }
   for(const station of course.loadingStations??[]){
     if(station.progress<s-80||station.progress>s+680)continue;
     for(const [index,line] of ['safe','risky'].entries()){
       const key=station.id+line;active.add(key);if(sights.has(key))continue;
       const group=new THREE.Group();group.name='Approach '+line;
       for(const ahead of [15,35,55,75]){
         const point=endlessHighwayPoint(course,station.progress-ahead,0,line);
         const arrow=new THREE.Mesh(chevron,enamel[index]);
         arrow.position.set(point.x,point.y+.09,point.z);
         arrow.rotation.order='YXZ';arrow.rotation.y=point.heading;
         arrow.rotation.x=Math.PI/2-Math.atan(point.grade||0);
         group.add(arrow);
       }
       root.add(group);sights.set(key,group);
     }
   }
   for(const [key,object] of sights)if(!active.has(key)){retire(object);sights.delete(key)}
 }

 function cockpit(){
   const f=freightState;if(!f?.contract)return;
   const t=readTruck(),r=readRun(),c=f.contract,s=endlessHighwayProgress(course,t.position);
   const target=f.onboard?c.deliveryProgress:c.pickupProgress;
   const regional=/-geo2-\d{2}$/.test(course.seed);
   const region=regional?LongHaulRegions.routeAt(course.seed,Math.max(0,s)):{current:{name:'American Highway'}};
   if(regional)scenery(s);
   const road=region.current.name;
   const label=getCargoProfile(c.profileId).label;
   const settled=f.status==='delivered'||f.status==='cargo-lost';
   const dist=Math.max(0,Math.round(target-s));
   const clock=Math.ceil(c.remaining);
   text('ticket-head',`LOAD ${String(c.ordinal).padStart(2,'0')}   /   ${(c.massKg/1000).toFixed(1)} t`);
   text('ticket-name',settled?'Keep rolling':label);
   text('ticket-where',settled?'Next load ahead':`${f.onboard?'Blue gate':'Pickup'} · ${dist} m`);
   const clause=f.rider;
   const express=c.pickedRoute==='risky';
   const missed=express&&!c.routeRewarded&&(!f.routeAttempt?.clean||s>f.pickupStation.exitProgress);
   let eligibility=c.receiverMisses?'Receiver missed':missed?'Exit missed':clause&&c.condition<clause.target?'Damage':express&&!c.routeRewarded?'Clean exit':'';
   let bonus=clause?.bonus;
   text('ticket-rule',f.onboard?`${Math.round(c.condition)}% · ${clock}s · ${eligibility||'＋$'+bonus}`:settled?lastEvent:({fragile:'Glass · brake early',heavy:'Steel · longer stops',hazardous:'Drums · avoid hits',unstable:'Stack · steer gently',standard:'Drive through a gate'})[c.profileId]);
   const split=f.pickupStation;
   const show=!!split&&!settled&&!f.onboard&&dist<=Math.max(560,160+Math.abs(t.speed)*6)&&s<split.progress+5;
   $('#fork-signs').hidden=!show;
   if(show){
     const rp=split.risky.point,sp=split.safe.point;
     const side=(rp.x-sp.x)*Math.cos(sp.heading)-(rp.z-sp.z)*Math.sin(sp.heading)<0;
     text('fork-wide',`${side?'LEFT':'RIGHT'} WIDE   ${clause?.target??90}%  +$${clause?.possible??35}`);
     text('fork-express',`${side?'RIGHT':'LEFT'} EXPRESS   ${(clause?.target??90)-4}% CLEAN  +$${(clause?.possible??35)+65}`);
     $('#fork-wide').style.order=side?0:1;
   }
   if(missed&&f.onboard&&lastEvent!=='Missed exit'){lastEvent='Missed exit';audio.freight('miss');notice.unshift({message:'Express bonus lost',duration:2200,until:0})}
   const frame=endlessHighwayPoint(course,s),preview=endlessHighwayPoint(course,s+clamp(Math.abs(t.speed)*2.4,38,145));
   const grade=Math.round(frame.grade*100),delta=preview.heading-frame.heading;
   const angle=Math.atan2(Math.sin(delta),Math.cos(delta));
   const turn=Math.abs(angle)>.28?(angle>0?'Left':'Right')+(Math.abs(angle)>1?' Hairpin':' Bend'):'';
   text('haul-region',`${turn||road}  ·  ${Number.isFinite(grade)?(grade>0?'+':'')+grade+'%':'—'}  ·  ${Math.floor(s)} m`);
   const sk=skillProgression.snapshot(),score=arcadeScore.snapshot(),a=activeAbilities.snapshot();
   text('combo-now',`×${score.multiplier}  ${score.pending} pts`);
   text('points',`Combo $${arcadeBonuses||0} · Freight $${f.earnedCash||0}`);
   text('level',`Rig ${LongHaulRating(arcadeCachedSave?.deliveries).rank}  ·  ${sk.xpIntoLevel} XP`);
   // The chase camera crosses the lower HUD during a skipped intro.
   // Use run time so slow rendering cannot reveal the gauges too early.
   const gauges=$('#dash-meters'),visibility=r.rawTime<1?'hidden':'';
   if(gauges.style.visibility!==visibility)gauges.style.visibility=visibility;
   const mph=Math.round(Math.abs(t.speed)*2.23694);
   text('mph',mph);$('#needle').style.transform=`rotate(${-124+Math.min(mph,130)*1.91}deg)`;
   for(const [name,id] of [['fuel','fuel'],['rig','truck-condition']]){
     const n=Math.round(meters.get(id)?.value||0);
     text(name+'-read',n+'%');$('#'+name+'-gauge').value=n;
   }
   if(!globalThis.Highway)for(const key of ['q','e']){
     const el=act(key==='q'?'abilityQ':'abilityE'),id=sk.slots[key],rest=Math.ceil(a.cooldowns[id]||0);
     const charging=a.pulses.find(p=>p.charge>0);
     const caption=id==='road-shield'&&a.shield.charges?`${a.shield.charges} HIT · ${Math.ceil(a.shield.remaining)}s`:id==='shockwave'&&charging?Math.round(100-200*charging.charge)+'%':rest?rest+'s':ABILITY_DEFINITIONS[id].shortName;
     const hotkey=$('#trigger-'+key.toUpperCase());
     hotkey.disabled=rest>0;text(hotkey.id,key.toUpperCase()+' · '+caption);
     if(el.textContent!==caption)el.textContent=caption;el.disabled=rest>0;
   }
   const now=r.rawTime;
   while(notice.length&&notice[0].until&&notice[0].until<now)notice.shift();
   const key=body.classList.contains('handheld')?'RESET':'F';
   let warning=t.tipped?'Tap '+key+' to flip · Hold to recover':t.rollMode==='critical'?'Tip risk · countersteer':r.stuckSeconds>2.8?'Stuck · recover':meters.get('fuel').value<=.01?'Empty · recover':'';
   if(warning&&!t.tipped&&!warning.startsWith('Tip risk'))warning+=' · '+key;
   else if(!warning&&Math.abs(t.speed)<1.1&&meters.get('truck-condition').value<99&&surfaceAt(t.position).surface!=='off-road'){
     const reset=8-(r.rawTime-Math.max(r.lastRecoveryTime??-100,skillLastRepairTime));
     warning=reset>0?'Crew · '+Math.ceil(reset)+'s':key+' · Repair +18% / 5s';
   }
   else if(!warning&&t.breakaway>.55)warning='Sliding · ease off and countersteer';
   else if(!warning&&t.drift?.active)warning='Drift · '+Math.round(t.drift.charge*100)+'%';
   else if(!warning&&Math.abs(skillSteeringDamage)>.12)warning=Math.abs(t.speed)<1.1&&surfaceAt(t.position).surface==='road'?`${key} · Repair +5s`:`Pull ${skillSteeringDamage>0?'left':'right'} · stop to repair`;
   else if(!warning&&!/^OPEN ROAD|^RAIN/.test(arcadeEventLabel))warning=arcadeEventLabel;
   const action=act('interact');
   const actionText=t.tipped||r.stuckSeconds>2.8||meters.get('fuel').value<=.01?'RESET':'HOLD ↺';
   if(action.textContent!==actionText)action.textContent=actionText;
   const current=notice[0];
   if(!warning&&current&&!current.until)current.until=now+current.duration/1000;
   const msg=(t.tipped&&warning)||globalThis.RoadRescue?.message||warning||current?.message||freightStorageStatus||(!settings.reducedEffects&&arcadeWetness>.35?'Rain · reduced grip':'');
   text('dispatch-note',msg);$('#dispatch-note').hidden=!msg;
   const box=$('#road-receipt');box.hidden=!receipt||receiptUntil<now;
   if(!box.hidden)text('road-receipt',receipt.title+'  /  '+receipt.info);
 }


 let previousCamera=null;
 function displayRig(active,now){
   if(!active){
     if(previousCamera){
       camera.clearViewOffset();camera.position.copy(previousCamera.position);camera.quaternion.copy(previousCamera.quaternion);camera.fov=previousCamera.fov;
       camera.updateProjectionMatrix();previousCamera=null;
     }
     return;
   }
   if(!truckRig?.root)return;
   if(!previousCamera)previousCamera={position:camera.position.clone(),quaternion:camera.quaternion.clone(),fov:camera.fov};
   const p=truckRig.root.position,heading=readTruck().heading+1.04+(settings.motion?.32*Math.sin(now*.00052):0);
   const w=stage.clientWidth,h=stage.clientHeight,portrait=w<h;
   const d=portrait?23:Math.max(15,29/(w/h));
   camera.position.set(p.x+Math.sin(heading)*d,p.y+d*.32,p.z+Math.cos(heading)*d);
   camera.lookAt(p.x,p.y+2.1,p.z);
   camera.fov=portrait?58:48;
   camera.setViewOffset(w,h,portrait?0:w*.259,portrait?h*.313:0,w,h);
   camera.updateProjectionMatrix();
 }
 function refreshDashboard(sceneId,now){
   const panel=sceneId!=='driving'?sceneId:launchIntro.active?'launch':skillMenuOpen()?'skills':!arcadeGaragePanel.hidden?'garage':mapOpen?'map':'driving';
   const custom=!!course?.endless;
   if(lastRun!==runKey){lastRun=runKey;clearNotices()}
   if(panel!==priorPanel){
     priorPanel=panel;body.dataset.roadPanel=panel;
     settingsSheet.hidden=panel!=='settings';
     if(panel==='settings'){sync.forEach(fn=>fn());back.textContent=settingsReturn==='paused'?'Back to pause':'Back to title';back.focus()}
     const review=custom&&['paused','garage','skills'].includes(panel);
     showroom.hidden=!review;
     if(review)showroom.innerHTML=`<div>${shield}</div><div>${recordOfRun()}</div>`;
     ticket.hidden=!custom;
     if(custom&&panel==='paused'){
       const money=arcadeScore.snapshot();
       ticket.textContent=(receipt?.full||receipt?.info||'Drive through a loading gate, then cross the blue receiver.')+
         `　Combo ${money.banked} pts · $${arcadeBonuses}${freightStorageStatus?' · '+freightStorageStatus:''}`;
     }
     garageButton.hidden=!custom;
     if(panel==='map'&&custom){
       const f=freightState;
       routeLine.textContent=`◆  ${Math.floor(f.progress)} m    /   ${getCargoProfile(f.contract.profileId).label}    /   ${f.onboard?'Receiver':'Fork'} at ${f.onboard?f.contract.deliveryProgress:f.contract.pickupProgress} m`;
     }
     lastUpdate=-Infinity;
   }
   dash.hidden=!custom||panel!=='driving';
   body.classList.toggle('trip-live',custom);
   if(panel==='garage'&&showroom.dataset.cash!==String(arcadeCachedSave?.cash)){
     showroom.dataset.cash=String(arcadeCachedSave?.cash);
     showroom.lastElementChild.innerHTML=recordOfRun();
   }
   if(!dash.hidden&&now-lastUpdate>=65){lastUpdate=now;cockpit()}
   displayRig(!showroom.hidden,now);
 }
 // Navigation only emits existing control intents and never advances the simulation.
 let padInputs=new Set(),heldButtons=new Set();
 function clearPad(keepEdges=false){
   for(const code of padInputs)setDrivingControl(code,false);
   padInputs.clear();if(keepEdges!==true)heldButtons.clear();
 }
 addEventListener('gamepaddisconnected',clearPad);
 addEventListener('blur',clearPad);
 function poll(){
   if(!navigator.getGamepads||!document.hasFocus()||document.hidden)return;
   let pad;try{pad=Array.from(navigator.getGamepads()).find(p=>p?.mapping==='standard')}catch{return}
   if(!pad){if(padInputs.size||heldButtons.size)clearPad();return}
   const down=i=>!!pad.buttons[i]?.pressed,buttons=new Set(pad.buttons.flatMap((b,i)=>b.pressed?[i]:[]));
   const edge=i=>down(i)&&!heldButtons.has(i);
   if(currentScene()==='driving'&&!simulationFrozen()){
     const next=new Set();
     for(const [i,code] of [[0,'Space'],[1,'KeyF'],[2,'ShiftLeft'],[3,'KeyU'],[4,'KeyQ'],[5,'KeyE'],[6,'KeyS'],[7,'KeyW'],[8,'KeyM'],[9,'Escape'],[10,'KeyC'],[14,'KeyA'],[15,'KeyD']]){
       if((down(i)&&(padInputs.has(code)||edge(i)))||(code==='KeyA'&&pad.axes[0]<-.28)||(code==='KeyD'&&pad.axes[0]>.28))next.add(code);
     }
     for(const code of padInputs)if(!next.has(code))setDrivingControl(code,false);
     for(const code of next)if(!padInputs.has(code))setDrivingControl(code,true);
     padInputs=next;
   }else{
     // Keep the edge that opened this menu until the user lets go.
     if(padInputs.size)clearPad(true);
     if(edge(1)||edge(9)){
       if(currentScene()==='settings')back.click();
       else if(currentScene()==='paused')resumeGame();
       else if(skillMenuOpen())closeSkillMenu();
       else if(mapOpen)map();
       else if(!arcadeGaragePanel.hidden)closeArcadeGarage();
       else if(launchIntro.active)finishLaunchIntro(true);
     }else if(edge(0)){
       if(globalThis.Comet?.active&&down(7))Comet.boost(true);
       else if(launchIntro.active)finishLaunchIntro(true);
       else if(document.activeElement?.matches('button,input,summary'))document.activeElement.click();
       else if(currentScene()==='title')$('#start-btn').click();
     }else if([12,13,14,15].some(edge)){
       const list=Array.from(stage.querySelectorAll('button:enabled,input,select,summary')).filter(e=>e.offsetWidth&&!e.closest('[inert]')&&e.getBoundingClientRect().right>0);
       const active=document.activeElement;
       if((edge(14)||edge(15))&&active?.matches('input[type=range],select')){
         if(active.tagName==='SELECT')active.selectedIndex=clamp(active.selectedIndex+(edge(14)?-1:1),0,active.options.length-1);
         else if(edge(14))active.stepDown();else active.stepUp();
         active.dispatchEvent(new Event('input'));
       }else list[(list.indexOf(active)+(edge(12)||edge(14)?-1:1)+list.length)%list.length]?.focus();
     }
   }
   heldButtons=buttons;
 }
 // A dialog owns keys until it closes, including the event that closed it.
 document.addEventListener('keydown',e=>{
   if(currentScene()==='settings'){
     if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();back.click()}
     return;
   }
   if(e.code==='KeyG'&&currentScene()==='driving'&&!simulationFrozen()&&course?.endless){
     e.preventDefault();e.stopPropagation();arcadeShowGarage();
   }
 },true);
 function clearNotices(){notice=[];receipt=null;lastEvent='';receiptUntil=0;lastUpdate=-Infinity}
 window.LongHaulRoadtrip={clearNotices,frame:refreshDashboard,poll,event,notify,settle};
})();

