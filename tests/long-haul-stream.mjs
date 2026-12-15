// The driver steers using a look-ahead point. Progress, pickups and wear come
// from the truck, not a prerecorded path. --hour runs 432,000 simulation ticks.
import assert from 'node:assert/strict';
import * as N from '../vendor/nexusengine.mjs';
import {createLongHaulProductKits} from '../src/game/product-kits.mjs';
import {createPlayableRoadV3Course,advancePlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
import {roadV3GroundContact,nearestRoad} from '../src/game/world-base.mjs';
import {createFreightJourney} from '../src/game/freight-journey.mjs';
import {territorySeed} from '../src/game/environment-profiles.mjs';
import {STEP,sampleRigSupport} from '../src/game/physics-step.mjs';
import {clamp} from '../src/game/shared.mjs';
const seed=territorySeed('haul-procedural-safe-pass1-stability-12'),course=createPlayableRoadV3Course(seed);
const engine=N.createEngine({kits:createLongHaulProductKits(N).kits});
engine.world.__longHaulScene='driving';
const truck=engine.n.longHaulTruck,start=playableRoadV3Point(course,0);
truck.teleport({...start,y:start.y+.92,groundHeight:start.y,speed:19});engine.tick(0);
const journey=createFreightJourney({seed,sessionId:'stability',generatorVersion:course.generatorVersion,roadGraph:()=>course});
let progress=0,loadedTicks=0,maxAngle=0,maxLateral=0,maxVertical=0,rebuilt=0,paid=0,pickups=0;
const duration=process.argv.includes('--hour')?3600:process.argv.includes('--long')?600:105;
function at(pos){
 const hit=roadV3GroundContact(course,pos);
 if(!hit)return {height:NaN,normal:{x:0,y:1,z:0}};
 return {height:hit.height,normal:hit.normal,deck:hit.road.edge.id};
}
for(let i=0;i<duration*120;i++){
 const state=truck.getState(),road=nearestRoad(course,{...state.position,progressHint:progress});
 assert.ok(road,'road coverage at '+progress);progress=road.progress;
 const ahead=playableRoadV3Point(course,progress+14+state.speed*.42);
 const angle=Math.atan2(ahead.x-state.position.x,ahead.z-state.position.z)-state.heading;
 const steer=clamp(Math.atan2(Math.sin(angle),Math.cos(angle))*2.1-state.yawRate*.58,-1,1);
 const center=at(state.position);
 assert.ok(Number.isFinite(center.height),'support missing at '+progress+' offset '+road.distance);
 const support=sampleRigSupport(state,center,at);
 truck.input({throttle:clamp((18-state.speed)*.7,0,1),brake:clamp((state.speed-18)*.35,0,1),steer,surface:'road',
  roadClass:'paved-highway',roadMaterial:'paved',surfaceGrip:support.grip??1,groundHeight:support.height,groundNormal:support.normal,wheelSupport:support.wheels});
 engine.tick(STEP);
 const next=truck.getState();
 assert.ok(Number.isFinite(next.speed+next.position.y+next.rollAngle)&&!next.tipped,'invalid truck at '+progress);
 if(next.trailer){
   loadedTicks++;
   maxAngle=Math.max(maxAngle,Math.abs(next.trailer.angle));
   const h=next.trailer;assert.ok(Math.abs(Math.hypot(h.x-h.pin[0],h.z-h.pin[2])-3.65)<1e-8);
 }
 maxLateral=Math.max(maxLateral,road.distance);
 maxVertical=Math.max(maxVertical,Math.abs(next.velocity.y));
 const events=journey.tick({active:true,progress,position:state.position,heading:state.heading,speed:state.speed,grounded:state.grounded,
   collisionCount:0,dt:STEP,cargoCondition:100,truckCondition:100});
 for(const event of events){
   if(event.type==='cargo-picked-up'){truck.setCargo(journey.getState().cargo);pickups++}
   if(event.type==='cargo-delivered'){truck.setCargo(null);paid++}
 }
 if(i%120===0&&advancePlayableRoadV3Course(course,progress).changed)rebuilt++;
 if(i%7200===7199)console.log({seconds:(i+1)/120,progress,paid,edges:course.edges.length,heap:process.memoryUsage().heapUsed});
}
console.log({duration,progress,loadedTicks,maxAngle,maxLateral,maxVertical,rebuilt,paid,pickups,earned:journey.getState().earnedCash});
assert.ok(paid>=1&&loadedTicks>1200&&journey.getState().earnedCash>0);
assert.ok(progress>duration*12);
