import {clamp} from './shared.mjs';
import {STEP} from './physics-step.mjs';

// Positive normal in an Impact event points at the rig. Nexus expects A to B.
// Give the solver a witness on the actual contact patch, not the box center.
export function launch(solve,truck,target,event,targetVelocity={},mods={}){
  const mass=event.effectiveMass||truck.effectiveMass||6500;
  const other=event.targetMass||target.mass||1400;
  const point=event.point,p=target.position, v=truck.velocity;
  const normal=[-event.normal.x,0,-event.normal.z];
  const com=[p.x,p.y+target.height*.48,p.z];
  const witness=[point.x,point.y,point.z];
  const velocity=[v.x,0,v.z],incoming=[targetVelocity.x||0,0,targetVelocity.z||0];
  // The motion Kit already counts the payload. Split that mass for contact,
  // preserving the initial hitch velocity. Apply only each solved delta.
  const hitch=truck.trailer,heading=truck.heading||0,yawRate=truck.yawRate||0;
  const carried=hitch?clamp(truck.cargoMass||3400,600,mass*.6):0;
  const cabMass=mass-carried;
  const rotation=yaw=>[0,Math.sin(yaw/2),0,Math.cos(yaw/2)];
  const bodies=[
    {id:'a',position:[truck.position.x,truck.position.y+.48,truck.position.z],rotation:rotation(heading),
     velocity,angularVelocity:[0,yawRate,0],inverseMass:1/cabMass,inverseInertia:1/(cabMass*6.3)},
    {id:'b',position:com,velocity:incoming,inverseMass:1/other,inverseInertia:12/((target.inertia||1)*other*(target.length**2+target.width**2))}
  ];
  const joints=[];
  if(hitch){
    const turn=hitch.rate||0;
    bodies.push({id:'load',rotation:rotation(hitch.yaw),position:[hitch.x,truck.position.y+.48,hitch.z],
      angularVelocity:[0,turn,0],inverseMass:1/carried,inverseInertia:1/(carried*5.1),
      velocity:[v.x-4*yawRate*Math.cos(heading)-3.65*turn*Math.cos(hitch.yaw),0,
                v.z+4*yawRate*Math.sin(heading)+3.65*turn*Math.sin(hitch.yaw)]});
    joints.push({type:'ball-socket',id:'fifth-wheel',bodyA:'a',bodyB:'load',
      frames:{bodyA:{position:[0,0,-4]},bodyB:{position:[0,0,3.65]}}});
  }
  const solved=solve({step:STEP,tickId:event.tick||0,bodies,joints,
    contacts:[{id:'touch',a:hitch&&event.loadContact?'load':'a',b:'b',point:witness,normal,restitution:.16,friction:0}]});
  if(!solved.ok)throw Error('Impact tick rejected: '+solved.failedStepId);
  const a=solved.bodies.find(b=>b.id==='a'),b=solved.bodies.find(b=>b.id==='b');
  const power=clamp((event.closingSpeed-6)/22,0,1)*clamp(1750/other,.12,1);
  const extra=power*(17+(mods.ram||0));
  const vx=b.velocity[0]-incoming[0]+normal[0]*extra,vz=b.velocity[2]-incoming[2]+normal[2]*extra;
  const maxSpeed=47+Math.min(6,mods.ram||0);
  const scale=Math.min(1,maxSpeed/Math.max(.1,Math.hypot(vx,vz)));
  const recoil=clamp(.67-power*.12-(mods.brace||0),.12,1);
  const spin=b.angularVelocity.map(n=>clamp(n*(1+power*(1.5+(mods.twist||0))),-11,11));
  return {
    impulse:{kind:'comic-impact',x:(a.velocity[0]-v.x)*recoil,z:(a.velocity[2]-v.z)*recoil,
      hitchDelta:hitch?clamp((solved.bodies.find(b=>b.id==='load').angularVelocity[1]-hitch.rate)*recoil,-1.6,1.6):0,
      yawDelta:clamp((a.angularVelocity[1]-yawRate)*recoil,-.95,.95),rollDelta:clamp(a.angularVelocity[2]*.16,-.56,.56),allowTip:power>.85},
    body:{event,age:0,distance:0,firstLanding:null,vy:clamp(power*(8.8+(mods.lift||0)),0,11),
      vx:incoming[0]+vx*scale,vz:incoming[2]+vz*scale,spin,power,chain:!!mods.chain,physical:b.velocity,extra,other,asleep:false,contacts:new Set(),bounces:0}
  };
}

// World-space angular velocity. The mesh origin is at the tires. Integrate about
// the center of mass and derive support radius from the rotated body axes.
export function fly(body,group,size,dt,floor,THREE){
  body.age+=dt;
  if(body.asleep)return;
  const {width,height,length}=size,half=height*.48;
  const t=body.scratch??={axis:new THREE.Vector3(),up:new THREE.Vector3(),q:new THREE.Quaternion(),matrix:new THREE.Matrix4()};
  const center=t.up.set(0,half,0).applyQuaternion(group.quaternion).add(group.position);
  const axis=t.axis.fromArray(body.spin),speed=axis.length();
  if(speed>1e-6)group.quaternion.premultiply(t.q.setFromAxisAngle(axis.divideScalar(speed),speed*dt)).normalize();
  const r=t.matrix.makeRotationFromQuaternion(group.quaternion).elements;
  const extent=(Math.abs(r[1])*width+Math.abs(r[5])*height*.96+Math.abs(r[9])*length)*.5;
  body.distance+=Math.hypot(body.vx,body.vz)*dt;
  center.x+=body.vx*dt;center.z+=body.vz*dt;
  center.y+=(body.vy-4.905*dt)*dt;body.vy-=9.81*dt;
  const ground=floor(center);
  if(center.y<=ground+extent&&body.vy<0){
    center.y=ground+extent;
    if(body.firstLanding==null)body.firstLanding=body.distance;
    const bounce=body.vy< -2;
    if(bounce)body.bounces++;
    body.vy=bounce?-body.vy*.32:0;
    const loss=bounce?.72:Math.exp(-dt*(size.damping||2.8));
    body.vx*=loss;body.vz*=loss;
    for(let i=0;i<3;i++)body.spin[i]*=loss;
    if(Math.hypot(body.vx,body.vz,body.vy,...body.spin)<.68)body.asleep=true;
  }
  group.position.set(center.x-r[4]*half,center.y-r[5]*half,center.z-r[6]*half);
}
export function chooseFleet(kind,i,serial,region=0){
  const pools=[['compact','sedan'],['muscle','suv'],['pickup','van'],['bus','semi','box']];
  const pool=pools[kind];
  return pool[(Math.floor(serial/4)+i+region)%pool.length];
}

// kg, tire grip, slide damping, roll inertia multiplier
export const handling=Object.freeze({
 compact:[990,1.06,2.7,.92],sedan:[1480,1,2.6,1],muscle:[1710,1.1,2.5,1.1],
 suv:[2250,.95,2.25,.82],pickup:[2440,.96,2.4,.96],van:[3280,.93,2.1,.89],
 bus:[9600,.86,2.2,1.2],semi:[15300,.83,1.8,1.38],box:[6250,.89,2,1.17]
});
export function spec(id,profiles){
  const [mass,grip,damping,inertia]=handling[id];
  const {width,height,length}=profiles[id];
  return {mass,grip,damping,inertia,width,height,length,offsetZ:0};
}

export function transfer(solve,source,target,hit,tick){
  const f=source.comicFlight,g=target.comicFlight;
  if(!f||f.contacts.has(target.id)||g?.contacts.has(source.id))return null;
  const velocity=g?{x:g.vx,z:g.vz}:{x:Math.sin(target.group.rotation.y)*target.speed,z:Math.cos(target.group.rotation.y)*target.speed};
  const closingSpeed=(velocity.x-f.vx)*hit.normal.x+(velocity.z-f.vz)*hit.normal.z;
  if(closingSpeed<1)return null;
  const event={...hit,id:source.id+'>'+target.id,tick,closingSpeed,targetId:target.id,
    effectiveMass:source.collider.mass,targetMass:target.collider.mass,
    response:{tier:'solid',severity:Math.min(1,closingSpeed/28),targetDamage:closingSpeed*4}};
  const {body,impulse}=launch(solve,{position:source.group.position,velocity:{x:f.vx,z:f.vz}},
    {...target.collider,position:target.group.position},event,velocity);
  f.contacts.add(target.id);
  f.vx+=impulse.x; f.vz+=impulse.z;
  body.contacts=g?.contacts||body.contacts;
  body.contacts.add(source.id);
  body.vy=Math.max(g?.vy||0,body.vy*(f.chain?.86:.42));
  body.distance=0;
  body.destroyed=g?.destroyed||false;
  target.comicFlight=body;
  return event;
}

// Conservative swept bounds for both endpoint orientations, including grade.
export function sweptProxy(id,before,after){
 const a=before||after,b=after;
 const pad=Math.max(Math.hypot(a.halfWidth,a.halfLength),Math.hypot(b.halfWidth,b.halfLength));
 return {id,bounds:{min:[Math.min(a.x,b.x)-pad,Math.min(a.minY,b.minY),Math.min(a.z,b.z)-pad],
   max:[Math.max(a.x,b.x)+pad,Math.max(a.maxY,b.maxY),Math.max(a.z,b.z)+pad]}};
}
export function semiPoses(p,h,size,lastYaw,dt,speed){
 const pin=size.length*.12,angle=lastYaw??h;
 const error=Math.atan2(Math.sin(angle-h),Math.cos(angle-h));
 const swing=clamp(error*Math.exp(-dt*Math.max(.8,Math.abs(speed)/4.3)),-.68,.68);
 const trailerYaw=h+swing;
 const tractor={...size,length:size.length*.38,offsetZ:size.length*.31};
 const trailer={...size,length:size.length*.62,offsetZ:-size.length*.31};
 return {tractor,trailer,swing,trailerYaw,
   pin:{x:p.x+Math.sin(h)*pin,y:p.y,z:p.z+Math.cos(h)*pin}};
}
