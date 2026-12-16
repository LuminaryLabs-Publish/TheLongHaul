import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as RoadResponse from '../src/game/road-response.mjs';
import {selectRoadDeckContact} from '../src/game/road-deck-contact.mjs';
import {sampleRigSupport,recoverSlide,advanceHitch} from '../src/game/physics-step.mjs';
import {resolveTruckTireForces} from '../src/game/truck-tire-forces.mjs';
import {createCometOpeningTimeline,landingBoost} from '../src/game/comet-opening.mjs';
import * as N from '../vendor/nexusengine.mjs';
import {createLongHaulTruckDynamicsProfileKit} from '../src/game/truck-dynamics-profile-kit.mjs';
import {createLongHaulMovementV2Kit} from '../src/game/truck-movement-v2-kit.mjs';
const {roadContact,surfaces,steeringLimit,clearPath,gesture}=RoadResponse;
const normal={x:0,y:1,z:0},base={height:0,normal},position={x:0,y:.92,z:0};
const rig={position,grounded:true,heading:0,speed:20};
const segment=(width,y=0)=>({edge:{width,surface:'paved'},a:{x:0,y,z:-50},b:{x:0,y,z:50}});
const host=readFileSync(new URL('../src/app/road-rescue.js',import.meta.url),'utf8');
const env={RoadResponse,window:{addEventListener(){}},course:{seed:'test'},freightState:{progress:0,sessionId:'test'},
 readDynamics:()=>({suspension:{travel:.92}}),obstacleCandidates:()=>[],arcadeVehicles:[],
 Highway:{rivalPose:()=>null},endlessHighwayProgress:(_,q)=>q.z,
 endlessHighwayPoint:(_,z,x=0)=>({x,y:0,z,heading:0,width:14}),
 roadV3GroundContact:(_,p)=>selectRoadDeckContact(p,[segment(14)]),arcadeWetness:0,
 terrainHeight:()=>0,clamp:(x,l,h)=>Math.min(h,Math.max(l,x)),heldAction:()=>false,keys:{}};
vm.runInNewContext(host,env);
const rescue=env.window.RoadRescue;
function cases(name,n,fn){test(name+' × '+n,()=>{for(let i=0;i<n;i++)fn(i)})}
cases('surface and boundary reference points',100,i=>{
 const w=8+i*.2;
 for(let j=0;j<100;j++){
   const x=(j-50)*.4,p={...position,x};
   const hit=selectRoadDeckContact(p,[segment(w)]);
   assert.equal(!!hit,Math.abs(x)<=w/2+.25);
   const q=roadContact(hit?.road??{edge:{width:w},distance:Math.abs(x)},!!hit,0,'grass');
   assert.equal(q.surface,hit?'road':Math.abs(x)-w/2<=w*.18?'shoulder':'off-road');
 }
});
cases('mixed tire forces',72,i=>{
 const low=.28+i/150;
 const g=sampleRigSupport(rig,base,p=>({...base,grip:p.z>0?low:1,surface:p.z>0?'off-road':'road'}));
 const f=resolveTruckTireForces({longitudinal:20,lateral:8},null,{},{
   grounded:true,traction:1,wheels:g.wheels,surfaceGrip:g.grip});
 assert.ok(g.coverage>.51&&g.coverage<.53);
 assert.ok(Math.abs(f.frontForce/f.frontNormal)<Math.abs(f.rearForce/f.rearNormal));
});
cases('signed shoulders',80,i=>{
 const gap=(i-40)/10;
 const road={edge:{width:12,shoulderWidth:1.8},distance:6+gap};
 assert.equal(roadContact(road,gap<=0,0,'mud').surface,gap<=0?'road':road.distance-6<=1.8?'shoulder':'off-road');
});
cases('bridge deck isolation',48,i=>{
 const height=6+i*.25,segments=[segment(15,height),segment(16)];
 for(const y of [0,height])assert.equal(selectRoadDeckContact({...position,y:y+.92},segments).height,y);
});
cases('steering envelope',96,i=>{
 const speed=i*.55;
 assert.ok(steeringLimit(speed)>=Math.PI/18-1e-8&&steeringLimit(speed)<=.67);
 assert.equal(steeringLimit(speed),steeringLimit(-speed));
 assert.ok(steeringLimit(speed+.1)<=steeringLimit(speed));
});
cases('braking traction',96,i=>{
 const grip=Object.values(surfaces)[i%11][0],m={longitudinal:i+1,lateral:3};
 const f=driveAcceleration=>resolveTruckTireForces(m,{}, {},{surfaceGrip:grip,grounded:true,traction:1,driveAcceleration});
 assert.ok(Math.abs(f(-6).frontForce)<Math.abs(f(0).frontForce));
});
cases('wheel travel over rough ground',72,i=>{
 const g=sampleRigSupport(rig,base,p=>({...base,height:(i-36)*.03,material:'grass',surface:'off-road'}));
 assert.ok(Math.abs(g.height)<=.07&&g.wheels.every(w=>Math.abs(w.compression)<=.22));
});
cases('slide recovery conserves energy',96,i=>{
 const x=8+i*.5,y=(i-48)*.24;
 const v=recoverSlide(x,y,.25,.75);
 assert.ok(Math.abs(Math.hypot(...v)-Math.hypot(x,y))<1e-8&&Math.abs(v[1])<=Math.abs(y)+1e-8);
});
cases('loose ground assistance',48,i=>{
 const g=sampleRigSupport(rig,base,()=>({...base,surface:'off-road',material:'grass',grip:.75}));
 const power={force:1};
 env.heldAction=()=>i%2===1;
 rescue.traction(power,g,{...rig,lateralSpeed:10+i,yawRate:1},1/120);
 assert.equal(power.assist>0,i%2===0);
});
cases('tap versus hold self-right input',48,i=>{
 const press=gesture(),duration=i*5+1;
 const events=[];
 for(let t=0;t<duration;t++)events.push(press(true,!t,1/120));
 events.push(press(false,false,1/120));
 assert.deepEqual(events.filter(Boolean),[duration>=120?'hold':'tap']);
});
cases('traffic and trailer clearance',96,i=>{
 const progress=i%30;
 env.arcadeVehicles=[{active:true,group:{position:{...position,z:progress-15},rotation:{y:0}},speed:12+i}];
 const q=rescue.destination(progress,true);
 assert.ok(!q||q.z<=progress&&clearPath(q,env.arcadeVehicles[0].group.position,0,12+i));
 assert.equal(rescue.destination(progress,true,true),null);
 env.arcadeVehicles=[];
 assert.equal(rescue.destination(progress,true).z,progress);
});
cases('comet return',32,i=>{
 const line=createCometOpeningTimeline({reducedMotion:i%2===1});line.start();
 for(let n=0;n<1200;n++)line.update(1/(30+i*6),{worldReady:true});
 assert.ok(line.snapshot().complete);assert.equal(landingBoost(.01,true).mph,100);
});
cases('highway guidance',48,i=>{
 rescue.reset();env.freightState.progress=0;
 rescue.sample({...rig,position:{...position,x:i*5}}, {classification:'off-road'},.2);
 assert.equal(!!rescue.message,i*5>17);
});
cases('loaded hitch stability',72,i=>{
 const t={...rig,stability:1.5,speed:i-20};
 const h=advanceHitch(N.solveCoupled,t,null,1/120);
 const next=advanceHitch(N.solveCoupled,{...t,heading:(i-36)*.035},h,1/120);
 assert.ok(Math.abs(next.angle)<=1.021&&Math.abs(next.rate)<=2);
});
cases('bounded blocked searches',24,i=>{
 let calls=0;
 env.obstacleCandidates=p=>{calls++;return [{...p,radius:2}]};
 assert.equal(rescue.destination(i,i%2===0),null);assert.ok(calls<=30);
 env.obstacleCandidates=()=>[];
});
test('500 m continuous 120 Hz grass traverse',()=>{
 const dyn=createLongHaulTruckDynamicsProfileKit(N),kit=createLongHaulMovementV2Kit(N,{dynamicsProfileResource:dyn.resources.TruckDynamicsProfileState});
 const engine=N.createEngine({tick:{maxDelta:1/15,rejectReentry:true},kits:[dyn.kit,kit.kit]});
 engine.world.__longHaulScene='driving';
 const truck=engine.n.longHaulTruck;
 truck.reset({...position,heading:0});engine.tick(0);
 truck.teleport({...position,speed:44.704,heading:0,groundHeight:0,groundNormal:normal});engine.tick(0);
 env.heldAction=()=>false;
 for(let i=0;i<2400;i++){
   const t=truck.getState(),g=sampleRigSupport(t,base,()=>({...base,grip:.75,surface:'off-road',material:'grass'}));
   const power={force:1};
   rescue.traction(power,g,t,1/120);
   truck.input({surface:'off-road',roadMaterial:'grass',surfaceGrip:g.grip,groundHeight:0,groundNormal:normal,wheelSupport:g.wheels,power,throttle:i<120?0:1});
   engine.tick(1/120);
   if(i===119)assert.ok(truck.getState().speed>44.704*.85);
   if(t.position.z>=500)break;
 }
 const t=truck.getState();assert.ok(t.position.z>=500&&!t.tipped&&t.grounded);
});
test('100 mph paved departure, grass drift, countersteer, crest, touchdown and re-entry',()=>{
 const dyn=createLongHaulTruckDynamicsProfileKit(N),kit=createLongHaulMovementV2Kit(N,{dynamicsProfileResource:dyn.resources.TruckDynamicsProfileState});
 const engine=N.createEngine({kits:[dyn.kit,kit.kit]});
 engine.world.__longHaulScene='driving';
 const truck=engine.n.longHaulTruck;
 truck.teleport({...position,speed:44.704,heading:0,groundHeight:0,groundNormal:normal});engine.tick(0);
 rescue.reset();
 let flying=false,drifted=false,landed=false,steered=false;
 const at=({z})=>{
   const road=z<12||z>205,grade=z>90&&z<120?.14:0;
   return {height:Math.max(0,Math.min(30,z-90))*.14,normal:{x:0,y:1/Math.hypot(1,grade),z:-grade/Math.hypot(1,grade)},
     surface:road?'road':'off-road',material:road?'paved':'grass',grip:road?1:.75};
 };
 for(let i=0;i<840;i++){
   const t=truck.getState(),q=at(t.position),g=sampleRigSupport(t,q,at),power={force:1};
   const drift=i>=48&&i<140,steer=drift?.48:i<210&&i>=140?-.48:0;
   env.heldAction=k=>k==='drift'&&drift;
   rescue.traction(power,g,t,1/120);
   truck.input({surface:q.surface,roadMaterial:q.material,surfaceGrip:g.grip,groundHeight:g.height,groundNormal:q.normal,
     wheelSupport:g.wheels,power,throttle:.6,steer,drift});
   engine.tick(1/120);
   assert.ok(!t.tipped);
   if(i===140)assert.ok(t.speed>44.704*.7);
   if(i===320)assert.ok(Math.abs(t.lateralSpeed)<4);
   drifted ||= t.drift.active;
   steered ||= t.steeringAngle<-.02;
   flying ||= !t.grounded;
   landed ||= flying&&t.grounded;
 }
 const t=truck.getState();
 assert.deepEqual([drifted,steered,flying,landed,t.grounded,t.position.z>205,t.surface],[true,true,true,true,true,true,'road']);
});
