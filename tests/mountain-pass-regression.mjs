import assert from 'node:assert/strict';
import * as N from '../vendor/nexusengine.mjs';
import {createLongHaulProductKits} from '../src/game/product-kits.mjs';
import {createPlayableRoadV3Course,advancePlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
import {nearestRoad,roadV3GroundContact} from '../src/game/world-base.mjs';
import {roadV3TerrainHeight} from '../src/game/road-v3-geometry.mjs';
import {resolveRoadStructureContact} from '../src/game/road-structure-contact.mjs';
import {createVehicleCollider,vehicleCollidersOverlap,LONG_HAUL_TRUCK_COLLIDER,ARCADE_TRAFFIC_COLLIDERS} from '../src/game/vehicle-collider.mjs';
import {sweptVehicleImpact,resolveImpactResponse} from '../src/game/impact-kit.mjs';
const seed='haul-procedural-safe-pass1-freight-geo2-46';
const course=createPlayableRoadV3Course(seed);
const point=s=>playableRoadV3Point(course,s);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const opening=point(0);
assert.ok(point(1920).y-opening.y>100);
assert.ok(Math.abs(point(1820).heading-point(2020).heading)>Math.PI*.85);
assert.ok(Math.abs(point(1920).bank)>.06);
for(const [start,kind] of [[1150,'bridge'],[1710,'tunnel']]){
 const p=point(start);
 assert.equal(p.structure,kind);
 const deck=roadV3GroundContact(course,{...p,y:p.y+.92});
 assert.ok(deck&&Math.abs(deck.height-p.y)<.05);
 if(kind==='bridge')assert.ok(roadV3TerrainHeight(p.y+55,course,p)<p.y-15);
 const truck={heading:p.heading,position:{x:p.x+p.nx*(p.width/2+4),y:p.y+.92,z:p.z+p.nz*(p.width/2+4)},velocity:{x:p.nx*80,y:0,z:p.nz*80}};
 const hit=resolveRoadStructureContact(truck,{x:p.x+p.nx*(p.width/2-3),z:p.z+p.nz*(p.width/2-3),y:p.y+.92},p);
 assert.ok(hit&&hit.strength>79&&hit.contacts.includes('wall'));
}
const impact=closingSpeed=>resolveImpactResponse({heading:0,closingSpeed,normal:{x:0,z:-1},contactOffset:{x:1,z:3},relativeVelocity:{x:Math.sqrt(10000-closingSpeed**2),z:closingSpeed}});
assert.ok(impact(97).truckDamage>impact(16).truckDamage*2);
assert.ok(impact(97).cargoDamage>impact(16).cargoDamage*2);
// Deliberately step across an entire car and truck in one large displacement.
// Test on a grade, with relative yaw and simultaneous target movement.
for(const s of [940,1150,1710,1920,2880,4800,5760,9600]){
 const p=point(s);
 const body=(offset,dim,angle=0,above=0)=>createVehicleCollider({
   x:p.x+offset*Math.sin(p.heading),z:p.z+offset*Math.cos(p.heading),
   y:p.y+offset*p.grade+above
 },p.heading+angle,dim);
 const start=body(-16,LONG_HAUL_TRUCK_COLLIDER),end=body(16,LONG_HAUL_TRUCK_COLLIDER);
 for(const dims of ARCADE_TRAFFIC_COLLIDERS)for(const yaw of [0,.72,Math.PI/2,Math.PI]){
   const car=offset=>body(offset,dims,yaw);
   assert.ok(!vehicleCollidersOverlap(start,car(1))&&!vehicleCollidersOverlap(end,car(-1)));
   const hit=sweptVehicleImpact(start,end,car(1),car(-1));
   assert.ok(hit&&hit.time>0&&hit.time<1);
   assert.equal(sweptVehicleImpact(start,end,body(1,dims,yaw,15),body(-1,dims,yaw,15)),null);
 }
}
const engine=N.createEngine({kits:createLongHaulProductKits(N,{movementVersion:'v2'}).kits,tick:{maxDelta:1/15}});
engine.world.__longHaulScene='driving';
const api=engine.n.longHaulTruck;
api.teleport({...opening,y:opening.y+.92,groundHeight:opening.y,speed:0});
engine.tick(0);
let distance=0,rebuilds=0,maxDeviation=0,air=0;
for(let tick=0;tick<4900&&distance<3900;tick++){
 const t=api.getState(),road=nearestRoad(course,{...t.position,progressHint:distance});
 distance=road.progress;
 const deck=roadV3GroundContact(course,t.position);
 assert.ok(deck,'lost contact at '+distance);
 if(!t.grounded)air++;
 const ahead=point(distance+9+Math.abs(t.speed)*.32);
 const dir=Math.atan2(ahead.x-t.position.x,ahead.z-t.position.z)-t.heading;
 const steer=clamp(3*Math.atan2(Math.sin(dir),Math.cos(dir))-.48*t.yawRate,-1,1);
 const speed=distance>1630&&distance<2120?14:21;
 api.input({surface:'road',surfaceGrip:1,roadMaterial:'paved',roadClass:'paved-highway',groundHeight:deck.height,groundNormal:deck.normal,steer,throttle:clamp((speed-t.speed)*.72,0,1),brake:clamp((t.speed-speed)*.3,0,1)});
 engine.tick(1/15);
 assert.ok(!t.tipped,'rollover at '+distance);
 maxDeviation=Math.max(maxDeviation,road.distance);
 if(tick%15===0&&advancePlayableRoadV3Course(course,distance).changed)rebuilds++;
}
assert.ok(distance>=3900&&rebuilds>=12&&maxDeviation<10);
const restored=createPlayableRoadV3Course(seed,{progress:distance});
assert.deepEqual(playableRoadV3Point(restored,4100),point(4100));
console.log({distance,rebuilds,maxDeviation,air});
