import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../vendor/three.module.js';
import * as N from '../vendor/nexusengine.mjs';
import {STEP,drivingClock,sampleRigSupport,advanceHitch,recoverSlide} from '../src/game/physics-step.mjs';
import {skills,byId,rewards,createRoadPowers,roadChoice} from '../src/game/highway-skills.mjs';
import {createSkillProgression,skillLevelThreshold} from '../src/game/skill-progression.mjs';
import {createTour,territories,rivals} from '../src/game/rival-encounter-kit.mjs';
import {catalog,territorySeed,routeAt} from '../src/game/environment-profiles.mjs';
import {TRAFFIC_FLEET_PROFILES as fleet} from '../src/game/traffic-vehicle-authoring.mjs';
import {launch,fly,transfer,spec,semiPoses,sweptProxy} from '../src/game/traffic-body-kit.mjs';
import {sweptVehicleImpact} from '../src/game/impact-kit.mjs';
import {createVehicleCollider} from '../src/game/vehicle-collider.mjs';
import {skyRadiance,finishMaps} from '../src/game/finish-maps.mjs';

const near=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,a+' != '+b);
test('120 Hz independent of render rate, suspension, six slide changes and pause',()=>{
 const runs=[30,60,120].map(hz=>{
   const clock=drivingClock();let steps=0,speed=34;
   for(let i=0;i<60*hz;i++)clock.run(1/hz,true,dt=>{
     near(dt,STEP);steps++;
     const [x,z]=recoverSlide(speed*.8,(steps%240<120?1:-1)*speed*.6,STEP,.91);
     speed=Math.hypot(x,z);
   });
   const tick=clock.getState().ticks;
   clock.run(3,false,dt=>assert.equal(dt,0));
   assert.equal(tick,7200);assert.equal(steps,tick);assert.equal(clock.getState().ticks,tick);
   near(speed,34);return speed;
 });
 assert.equal(new Set(runs).size,1);
 const center={height:0,normal:{x:0,y:1,z:0}};
 const rig={position:{x:0,y:.92,z:0},grounded:true,heading:0,acceleration:4,speed:16,yawRate:.04};
 const s=sampleRigSupport(rig,center,p=>({...center,height:p.z>0&&p.x<0?.15:0}));
 assert.deepEqual(s.wheels.map(w=>w.compression),[.15,0,0,0,0,0]);
 near(s.wheels.reduce((n,w)=>n+w.load,0),7800*9.81,1e-6);
 assert.ok(s.wheels[2].load+s.wheels[4].load>s.wheels[0].load);
 const lost=sampleRigSupport(rig,center,p=>({...center,height:p.x<0?8:0}));
 assert.equal(lost.wheels.filter(w=>!w.supported).length,3);
 const edge=sampleRigSupport(rig,center,p=>({...center,...(p.x>0&&p.z< -2?{surface:'shoulder',grip:.58,height:-.09}:{surface:'road',grip:1})}));
 assert.equal(edge.wheels.filter(w=>w.surface==='shoulder').length,1);
 near(edge.wheels[5].compression,-.09);near(edge.wheels[3].compression,0);
 near(edge.grip,1-.42*edge.wheels[5].load/(7800*9.81));
});
test('coupled hitch stays attached on a crest, reverse, six reversals and reset',()=>{
 let load=null,peak=0;
 for(let i=0;i<1440;i++){
   const heading=i<720?Math.sin(Math.PI*i/120)*.35:0;
   const rig={position:{x:Math.sin(i*.02),y:Math.sin(i*.01),z:Math.min(i,1440-i)*.1},heading,speed:i>720?-12:12};
   load=advanceHitch(N.solveCoupled,rig,load,STEP);
   near(Math.hypot(load.x-load.pin[0],load.z-load.pin[2]),3.65);
   peak=Math.max(Math.abs(load.angle),peak);
 }
 assert.ok(peak>.05&&peak<=1.02);assert.ok(Math.abs(load.angle)<peak*.4);
 const reset=advanceHitch(N.solveCoupled,{position:{x:200,y:0,z:800},heading:0,speed:0},load,STEP);
 near(reset.angle,0);
 assert.throws(()=>advanceHitch(()=>({ok:false,failedStepId:'test'}),{position:{x:0,y:0,z:0},heading:0,speed:0},load,STEP),/Rejected hitch/);
});
function impact(id='sedan',x=0,y=0,speed=30,shift=0,dir=1){
 const size=spec(id,fleet),position={x:0,y:0,z:dir*6};
 return launch(N.solveCoupled,{position:{x:0,y:size.height*.48-.48,z:0},velocity:{x:0,z:dir*speed+shift}},
   {position,...size},{point:{x,y:size.height*.48+y,z:dir*4},normal:{x:0,z:-dir},closingSpeed:speed},{z:shift});
}
test('nine fleet profiles including the original box truck, mirrored contacts, first landings and retirement',()=>{
 for(const id of Object.keys(fleet)){
   const size=spec(id,fleet);assert.ok(size.mass>900&&size.grip>0&&size.inertia>0);
   const center=impact(id),left=impact(id,-.65),right=impact(id,.65);
   near(center.body.spin[1],0);near(center.body.spin[0],0);
   near(left.body.spin[1],-right.body.spin[1]);assert.ok(Math.abs(left.body.spin[1])>.1);
   near(impact(id,.65,0,30,0,-1).body.spin[1],-right.body.spin[1]);
   near(impact(id,0,.4).body.spin[0],-impact(id,0,-.4).body.spin[0]);
   near(impact(id,.65,0,30,6).body.vz,right.body.vz+6);
   near(impact(id,0,0,2).body.vy,0);
   const g=new THREE.Group();const b=left.body;
   for(let j=0;j<1700;j++)fly(b,g,size,STEP,()=>0,THREE);
   near(g.quaternion.length(),1);
   assert.ok(b.asleep&&b.bounces<10);
   if(['sedan','compact'].includes(id))assert.ok(b.firstLanding>30&&b.firstLanding<100);
 }
 assert.ok(impact('compact').body.vz>impact('semi').body.vz);
 assert.ok(Math.abs(impact('compact').impulse.z)<Math.abs(impact('semi').impulse.z));
 const shape=spec('semi',fleet),p=semiPoses({x:0,y:0,z:0},.42,shape,0,STEP,17);
 assert.ok(p.swing<0&&p.trailerYaw>0);near(p.tractor.length+p.trailer.length,shape.length);
});
test('Nexus broad phase covers all narrow contacts including vertical separation',()=>{
 const rows=Array.from({length:24},(_,i)=>{
   const box=z=>createVehicleCollider({x:i%5*2,y:i%4===0?10:0,z},i*.07,spec('sedan',fleet));
   return [String(i),box(i*1.2),box(i*1.2+(i%2?4:-3))];
 });
 const {pairs}=N.detectBroadPhase(rows.map(row=>sweptProxy(...row)));
 let contacts=0;
 for(const [id,a,b] of rows)for(const [other,c,d] of rows){
   if(id>=other||!sweptVehicleImpact(a,b,c,d))continue;
   contacts++;
   assert.ok(pairs.some(p=>p.proxyAId===id&&p.proxyBId===other));
 }
 assert.ok(contacts>2);
});
test('ten-car secondary pileup transfers once per pair and wakes a sleeping body',()=>{
 function chain(){
  const cars=Array.from({length:10},(_,i)=>{
   const group=new THREE.Group();group.position.z=i*4;
   return {id:'c'+i,group,speed:0,collider:spec('compact',fleet)};
  });
  cars[0].comicFlight=impact('compact').body;
  cars[1].comicFlight={contacts:new Set(),vx:0,vy:0,vz:0,asleep:true};
  const receipts=[];
  for(let j=1;j<cars.length;j++){
   const hit={normal:{x:0,z:-1},point:{x:.07,y:1,z:j*4-2}};
   const a=cars[j-1],b=cars[j],e=transfer(N.solveCoupled,a,b,hit,j);
   assert.ok(e);assert.equal(b.comicFlight.asleep,false);receipts.push(e.id);
   assert.equal(transfer(N.solveCoupled,a,b,hit,j+1),null);
  }
  assert.equal(new Set(receipts).size,9);return cars.map(c=>c.comicFlight.vz);
 }
 assert.deepEqual(chain(),chain());
});
test('tiled material maps and HDR sky have usable data',()=>{
 for(const kind of ['road','bark','paint','rubber','metal','leaf','masonry','stone','brushed','enamel']){
  const m=finishMaps(kind,32);assert.deepEqual(m,finishMaps(kind,32));
  for(const map of Object.values(m)){assert.equal(map.length,4096);assert.ok(new Set(map).size>3)}
  for(let i=0;i<m.normal.length;i+=4)near(Math.hypot(...m.normal.slice(i,i+3).map(Number).reduce((a,v)=>[...a,v/127.5-1],[])),1,.014);
 }
 const sky=skyRadiance();assert.ok(sky.data.every(Number.isFinite)&&sky.data.some(x=>x>2));
});
const eligible=id=>({active:true,speed:id==='recovery'?0:19,grounded:id!=='air',wake:true,clear:true,fuel:55});
test('18 abilities × 5 ranks × both slots. Cooldown tracks identity and stops while paused',()=>{
 const b=createSkillProgression().snapshot().road;let count=0;
 assert.equal(skills.length,18);
 for(const {id} of skills)for(let rank=1;rank<=5;rank++)for(const slot of ['q','e']){
   const p=createRoadPowers(),c=eligible(id);
   b.ranks[id]=rank;b.slots[slot]=id;
   const r=p.cast(b,slot,c);assert.ok(r.accepted);count++;
   assert.equal(r.rank,rank);const timer=p.timers[id];
   assert.ok(timer>0);p.tick(1,{active:false});near(p.timers[id],timer);
   b.slots[slot==='q'?'e':'q']=id;
   assert.equal(p.cast(b,slot==='q'?'e':'q',c).reason,'Cooling down');
   assert.ok(Object.values(p.effects(c)).filter(x=>typeof x==='number').every(Number.isFinite));
   p.tick(40,c);assert.equal(p.timers[id],0);assert.equal(p.live[id],undefined);
 }
 assert.equal(count,180);
});
test('all 306 ordered pairs, duplicate rejection and use conditions',()=>{
 const b=createSkillProgression().snapshot().road;let count=0;
 for(const {id} of skills)b.ranks[id]=1;
 for(const x of skills)for(const y of skills){
  b.slots={q:x.id,e:'mini-trucks'};
  const reason=roadChoice(b,{kind:'equip',id:y.id,slot:'e'},0);
  if(x===y){assert.equal(reason,'already-equipped');continue}
  assert.equal(reason,undefined);const a=createRoadPowers();
  for(const k of ['q','e'])assert.ok(a.cast(b,k,eligible(b.slots[k])).accepted);
  assert.deepEqual(Object.keys(a.live),[x.id,y.id]);count++;
 }
 assert.equal(count,306);
 for(const [id,fail] of [['air',{grounded:true}],['dodge',{clear:false}],['draft',{wake:false}],['recovery',{speed:24}],['nitro',{fuel:0}]]){
  b.slots.q=id;const a=createRoadPowers();assert.ok(a.cast(b,'q',{...eligible(id),...fail}).reason);assert.deepEqual(a.timers,{});
 }
});
test('37 branch paths, exclusive purchases, required victories, five persistent grants, stale requests',()=>{
 let count=0;
 for(const {id,paths} of skills)for(let lane=0;lane<paths.length;lane++){
   const m=createSkillProgression({totalXp:skillLevelThreshold(40)});
   const act=(data={})=>m.roadAction({revision:m.snapshot().revision,id,lane,kind:'rank',...data});
   if(m.snapshot().road.ranks[id]===0)assert.ok(act().accepted);
   assert.equal(act({lane:99}).accepted,false);
   assert.ok(act().accepted);assert.equal(act({lane:lane?0:1}).reason,'other-path');
   assert.ok(act().accepted&&act().accepted);
   const gate=rewards.indexOf(paths[lane][2]);
   if(gate>=0){
     assert.equal(act().accepted,false);
     const win={id:gate,kind:'victory',receipt:'race/'+gate};
     assert.ok(act(win).accepted);assert.equal(act(win).reason,'invalid-receipt');
   }
   assert.ok(act().accepted);assert.equal(act().reason,'maximum');
   const saved=m.serialize();assert.equal(saved.road.ranks[id],5);
   assert.deepEqual(createSkillProgression(saved).serialize(),saved);
   assert.equal(act({revision:-1}).reason,'stale-choice');count++;
 }
 assert.equal(count,37);
});
test('100 profiles over 3 laps, bounded 10 km bands, reversible seams',()=>{
 const seed=territorySeed('sample'),ids=new Set();
 let s=0;
 for(let i=0;i<105;i++){
   const r=routeAt(seed,s);
   assert.equal(r.index,i);assert.equal(r.start,s);
   assert.ok(r.end-r.start>=1200&&r.end-r.start<=1800);ids.add(r.current.id);
   assert.ok(territories[Math.floor(s/10000)%5].families.includes(r.current.family));
   const before=routeAt(seed,r.end-1e-6),after=routeAt(seed,r.end);
   assert.equal(before.b.id,after.current.id);near(before.t,after.t,1e-7);
   assert.deepEqual(routeAt(seed,s),r);s=r.end;
 }
 assert.equal(s,150000);assert.equal(ids.size,100);assert.ok(catalog.every(x=>ids.has(x.id)));
});
test('all rivals allow disable, sustained lead or escape. A partial set carries to next lap',()=>{
 function encounter(tour,b,method){
   let at=b*10000;
   const advance=(distance,gap=16)=>tour.advance(STEP,{active:true,progress:at+distance,gap,canSpawn:true,side:1,lane:1});
   assert.ok(advance(7030).some(e=>e.type==='radio'));
   assert.ok(advance(8010).some(e=>e.type==='spawn'));
   assert.ok(!advance(7900).some(e=>e.type==='spawn'));assert.equal(tour.state.phase,'race');
   const c={width:14,lane:1,gap:12,speed:21,bend:.04,wet:0};
   const command=tour.intent(c);assert.equal(command.move,rivals[b%5].move);
   assert.ok(tour.intent({...c,wet:.82}).speed<command.speed);
   if(method==='disabled')tour.hit(500);
   if(method==='escaped')return advance(10000);
   let events=[];
   for(let i=0;i<610;i++)events.push(...advance(8050,method==='outrun'?121:10));
   assert.equal(events.filter(x=>x.type==='victory').length,1);
   assert.ok(events.some(e=>e.reason===method));return advance(10000);
 }
 for(const reason of ['outrun','disabled','escaped']){
   const t=createTour();
   for(let j=0;j<5;j++){
     const result=encounter(t,j,reason);
     if(reason==='escaped')assert.equal(result[0].type,'escaped');
   }
   assert.equal(t.state.tier,reason==='escaped'?0:1);
 }
 const partial=createTour();
 for(let i=0;i<10;i++){
   encounter(partial,i,i===3||i>=5&&i!==8?'escaped':'disabled');
   if(i===4)assert.equal(partial.state.tier,0);
 }
 assert.equal(partial.state.tier,1);assert.equal(partial.state.wins,0);
});

test('a loaded strike solves the hitch and contact together, rejects before committing',()=>{
 const t={position:{x:0,y:.92,z:0},heading:0,yawRate:0,velocity:{x:0,z:24},speed:24,cargoMass:3200,effectiveMass:11000};
 t.trailer=advanceHitch(N.solveCoupled,t,null,STEP);
 const car={position:{x:2,y:0,z:-9},...spec('sedan',fleet)};
 const event={point:{x:1.5,y:1.3,z:-9},normal:{x:-1,z:0},loadContact:true,closingSpeed:16};
 const initial=structuredClone({t,car,event});
 const strike=solve=>launch(solve,t,car,event,{x:-16});
 const result=strike(request=>{
   assert.equal(request.joints.length,1);assert.equal(request.bodies.length,3);
   assert.equal(request.contacts[0].a,'load');
   near(request.bodies.filter(b=>b.id!=='b').reduce((a,b)=>a+1/b.inverseMass,0),t.effectiveMass);
   return N.solveCoupled(request);
 });
 assert.ok(result.body.vx> -16&&Math.abs(result.impulse.hitchDelta)>.01);
 assert.ok(result.impulse.x<0);
 assert.throws(()=>strike(()=>({ok:false,failedStepId:'denied'})),/denied/);
 assert.deepEqual({t,car,event},initial);
});

import {createLongHaulProductKits} from '../src/game/product-kits.mjs';
import {passives} from '../src/game/highway-skills.mjs';
import {migrateSkillSave} from '../src/game/skill-progression.mjs';
test('six-wheel steering across speed, load and cadence. Fifty coast toggles never create speed',()=>{
 const flat={height:0,normal:{x:0,y:1,z:0},surface:'road',grip:1};
 function drive(speed,side,loaded,n,hz=60,drifts=false){
   const clock=drivingClock(),engine=N.createEngine({kits:createLongHaulProductKits(N).kits});
   engine.world.__longHaulScene='driving';
   const t=engine.n.longHaulTruck;
   t.teleport({x:0,y:.92,z:0,heading:0,speed,groundHeight:0,surface:'road'});engine.tick(0);
   if(loaded)t.setCargo({profileId:'heavy',massKg:4300});
   let ticks=0,peak=0,steer=0,slips=[];
   for(let i=0;i<n*hz/120;i++)clock.run(1/hz,true,dt=>{
     const s=t.getState(),support=sampleRigSupport(s,flat,()=>flat);
     const dir=drifts&&Math.floor(ticks/72)%2?-1:1;
     t.input({groundHeight:0,groundNormal:flat.normal,surface:'road',surfaceGrip:support.grip,roadMaterial:'paved',
       wheelSupport:support.wheels,steer:side*dir,throttle:drifts==="swing"?.55:0,drift:drifts==="swing"||drifts==="toggle"&&ticks%12<6});
     engine.tick(dt);ticks++;
     const q=t.getState();
     peak=Math.max(peak,Math.hypot(q.velocity.x,q.velocity.z));steer=Math.max(steer,Math.abs(q.steeringAngle));
     if(ticks%72===0)slips.push(q.velocity.x*Math.cos(q.heading)-q.velocity.z*Math.sin(q.heading));
     assert.ok(Number.isFinite(q.speed+q.heading+q.rollAngle)&&!q.tipped);
   });
   const final=t.getState();
   return {x:final.position.x,heading:final.heading,steer,peak,speed:final.speed,slips,ticks};
 }
 for(const load of [false,true]){
   let prev=Infinity;
   for(const speed of [6,16,32]){
     const a=drive(speed,.48,load,42),b=drive(speed,-.48,load,42);
     near(a.x,-b.x,1e-6);near(a.heading,-b.heading,1e-6);assert.ok(a.steer>0&&a.steer<prev);prev=a.steer;
   }
 }
 const trials=[30,60,120].map(hz=>drive(34,.45,true,600,hz,"toggle"));
 assert.deepEqual(trials[0],trials[1]);assert.deepEqual(trials[0],trials[2]);
 const {peak,ticks}=trials[0];assert.equal(ticks,600);
 assert.ok(peak<=34.00001,JSON.stringify(trials[0]));
 const chain=[30,60,120].map(hz=>drive(28,.62,true,504,hz,"swing"));
 assert.deepEqual(chain[0],chain[1]);assert.deepEqual(chain[0],chain[2]);
 const slips=chain[0].slips;
 assert.equal(slips.length,7);
 assert.ok(slips.every((v,i)=>Math.abs(v)>1&&(!i||v*slips[i-1]<0)),JSON.stringify(slips));
 assert.ok(chain[0].speed>19);
});
test('career import is idempotent with legacy ability ranks, malformed inputs and a subsequent purchase',()=>{
 const source={cash:187,upgrades:{brakes:3},skillProgression:{totalXp:skillLevelThreshold(22),spentPoints:7,abilities:{shockwave:2},slots:{q:'shockwave',e:'road-shield'}}};
 const old=structuredClone(source),a=migrateSkillSave(source);
 assert.deepEqual(source,old);assert.deepEqual(migrateSkillSave(a),a);
 assert.equal(a.skillProgression.road.ranks.shockwave,2);assert.deepEqual(a.skillProgression.road.slots,source.skillProgression.slots);
 assert.equal(a.skillProgression.spentPoints,7);assert.equal(a.cash,187);
 const b=createSkillProgression({totalXp:skillLevelThreshold(10),road:{slots:{q:'__proto__',e:'constructor'},lanes:{nitro:3},
   ranks:{nitro:NaN,air:-7},reputation:[false,-5,1.6],receipts:[{},'a','a']}});
 const {road}=b.snapshot();assert.deepEqual(road.slots,{q:'nitro',e:'frame'});assert.equal(road.ranks.nitro,1);
 assert.deepEqual(road.reputation,[0,0,0,0,0]);assert.deepEqual(road.receipts,['a']);
 assert.ok(b.purchase('shockwave',{slot:'e'}).accepted);
 assert.equal(b.snapshot().road.slots.e,'shockwave');
 assert.deepEqual(createSkillProgression(b.serialize()).serialize(),b.serialize());
});
test('branch effects, linked passives and legendary rewards affect the matching systems',()=>{
 const b=createSkillProgression().snapshot().road;
 function cast(id,lane=0,rank=5){
   b.ranks[id]=rank;b.lanes[id]=lane;b.slots.q=id;
   const a=createRoadPowers();assert.ok(a.cast(b,'q',eligible(id)).accepted);return a;
 }
 const c={...eligible('nitro'),throttle:1,road:b};
 const endurance=cast('nitro');for(let i=0;i<121;i++)endurance.tick(.1,c);
 assert.ok(endurance.live.nitro);endurance.tick(.1,{...c,speed:0});assert.ok(!endurance.live.nitro);
 const surge=cast('nitro',1);assert.ok(surge.effects().brace>0);
 surge.tick(1.3,c);const force=surge.effects().force;surge.impact(true);assert.ok(surge.effects().force>force);
 surge.tick(1.1,c);surge.impact(true);near(surge.effects().force,force);
 const economy=cast('nitro',2);assert.ok(economy.effects().fuel<1);
 const start=economy.timers.nitro;economy.tick(1,{...c,speed:0});near(start-economy.timers.nitro,1);
 economy.tick(1,c);assert.ok(start-economy.timers.nitro>2);
 const ram=cast('ram');assert.ok(ram.effects().lift>2);ram.impact(false);assert.ok(ram.live.ram);
 ram.impact(true);assert.equal(ram.effects().lift,0);
 const absorb=cast('absorb',1);for(let i=0;i<3;i++)near(absorb.protect(8,true,b),0);
 assert.ok(absorb.protect(8,true,b)>0);
 assert.ok(cast('phantom').effects().dustRunner);assert.ok(cast('air',1).effects().air>1);
 assert.ok(cast('lock').effects().grip>1.7);assert.ok(cast('drift',1).effects().perfect);
 assert.ok(cast('unstoppable',1).effects().chain);assert.ok(cast('shockwave').effects().twist>1);
 assert.ok(cast('cargo',1).effects({landing:true}).cargo<cast('cargo',1).effects().cargo);
 assert.deepEqual(passives(b),{pull:1.045,guard:.94,steering:1.05});
});

import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('standard gamepad sends both skills, holds pause until release and neutralizes on disconnect',()=>{
 const host=readFileSync(new URL('../src/app/roadtrip.js',import.meta.url),'utf8');
 const padSource=host.slice(host.indexOf('let padInputs='),host.indexOf('// A dialog owns keys'));
 let scene='driving',buttons=[],axes=[0,0];
 const listeners={},events=[];
 const env={addEventListener:(id,fn)=>{listeners[id]=fn},document:{hasFocus:()=>true},
   navigator:{getGamepads:()=>[{mapping:'standard',axes,buttons:Array.from({length:17},(_,i)=>({pressed:buttons.includes(i)}))}]},
   currentScene:()=>scene,simulationFrozen:()=>scene!=='driving',resumeGame:()=>{scene='driving'},
   setDrivingControl:(key,down)=>{events.push([key,down])}};
 vm.runInNewContext(padSource,env);
 const press=(...ids)=>{buttons=ids;env.poll()};
 press(4,5);press(4,5);assert.deepEqual(events,[['KeyQ',true],['KeyE',true]]);
 press();press(9);assert.deepEqual(events.at(-1),['Escape',true]);scene='paused';
 press(9);press(9);assert.equal(scene,'paused');
 press();press(9);assert.equal(scene,'driving');press(9);press();
 assert.equal(events.filter(([key,down])=>key==='Escape'&&down).length,1);
 axes=[-.74,0];press(7);listeners.gamepaddisconnected();
 assert.deepEqual(events.slice(-2),[['KeyW',false],['KeyA',false]]);
});

import {createTrafficVehicleFactory} from '../src/game/traffic-vehicle-authoring.mjs';
test('every glazing recipe fractures around distinct pivots and recycles without retaining pose',()=>{
 const factory=createTrafficVehicleFactory({THREE,materials:{truckRed:{}}});
 for(const key of Object.keys(fleet)){
   const glazing=()=>factory.createBreakup(key).filter(part=>part.name.endsWith('_glass'));
   const pieces=glazing(),original=pieces.map(p=>p.position.toArray());
   assert.ok(pieces.length>=2&&pieces.length<=6,key);
   assert.equal(new Set(original.map(p=>p.join(','))).size,pieces.length);
   for(const part of pieces){
     assert.ok(part.children.length);
     for(const mesh of part.children){
       const v=mesh.geometry.getAttribute('position');
       assert.ok(v.count>0&&v.count%3===0&&v.array.every(Number.isFinite));
     }
     part.position.set(400,0,0);part.visible=false;
   }
   assert.deepEqual(glazing().map(p=>p.position.toArray()),original);
 }
});

import {createRadio,passingWindow} from '../src/game/rival-encounter-kit.mjs';
test('rivals read earlier lane choices, stagger attacks and abort at blind crests and narrow decks',()=>{
 const approach=side=>{
   const t=createTour(),c={active:true,progress:48010,canSpawn:true,side:1,lane:side*3,gap:42};
   t.advance(STEP,c);
   for(let i=0;i<270;i++)t.advance(STEP,c);
   const near={...c,lane:0,gap:8};
   assert.deepEqual(t.advance(STEP,near).map(x=>x.type),['warn']);
   for(let i=0;i<152;i++)assert.equal(t.advance(STEP,near).length,0);
   return t;
 };
 const a=approach(-1),b=approach(1);
 const road={gap:8,lane:0,width:14,speed:25,wet:0,bend:0,ahead:29};
 assert.ok(a.intent(road).committing);
 assert.ok(b.intent(road).lane>a.intent(road).lane+2);
 const stop=a.intent({...road,unsafe:true});
 assert.ok(!stop.committing&&stop.lane===0&&stop.speed<25);
 assert.ok(!a.intent(road).committing);
 const p=(z,y=0)=>({x:1,y,z,heading:0});
 const test=(mid,wet=0)=>passingWindow(p(0),mid,p(40),12,wet,25);
 assert.ok(test(p(20)).safe);
 assert.ok(!test(p(20,3)).safe);
 assert.ok(!test({...p(20),structure:'bridge'}).safe);
 assert.ok(!test({...p(20),width:7}).safe);
 assert.ok(test(p(20),.75).spacing>test(p(20)).spacing);
});
test('radio preserves results, clears stale messages, respects pause and prioritizes maneuver warnings',()=>{
 const r=createRadio();
 r.offer('approach',5,2);r.offer('reply',4,1);r.advance(0);assert.equal(r.text,'approach');
 assert.ok(r.advance(5));assert.equal(r.text,'reply');
 r.offer('attack',3,3);r.offer('bump',2,0);
 assert.equal(r.text,'attack');r.advance(3);assert.equal(r.text,'');
 r.offer('stale',4);r.border();assert.equal(r.text,'');
 r.offer('won',4,4);r.border();r.offer('new road',2,1);
 assert.equal(r.text,'won');r.advance(4);assert.equal(r.text,'new road');
 r.clear();assert.equal(r.text,'');
});
test('direction markers, brake lights and dusk lamps follow the rig and clear on recycle',()=>{
 const factory=createTrafficVehicleFactory({THREE,materials:{truckRed:{}}});
 for(const id of Object.keys(fleet)){
   const car=factory.createVehicle(id);
   const lamps=[];
   car.root.traverse(node=>{if(['amber','tail','light'].includes(node.material?.userData?.finish))lamps.push(node.material)});
   const group=(name,side)=>lamps.filter(m=>m.userData.finish===name&&(!side||m.userData.side===side));
   for(const name of ['amber','tail','light'])assert.ok(group(name).length);
   car.spin(.1,22,.2,.1,null,1);
   assert.ok(group('light').every(m=>m.emissiveIntensity<1));
   for(const side of [1,-1]){
     car.spin(.1,side===1?17:11,.21*side,.1,null,0);
     const lit=group('amber',side);
     assert.ok(lit.length&&lit.every(m=>m.emissiveIntensity>2),id);
     assert.ok(group('amber',-side).every(m=>m.emissiveIntensity<1),id);
     assert.ok(group('tail').every(m=>m.emissiveIntensity>2));
     assert.ok(group('light').every(m=>m.emissiveIntensity>2));
   }
   car.reset();
   assert.ok(lamps.every(m=>m.emissiveIntensity===0));
   assert.ok(car.rotors.every(w=>w.position.y===car.profile.wheelRadius));
 }
});
