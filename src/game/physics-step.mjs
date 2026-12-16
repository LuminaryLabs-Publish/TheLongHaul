// The host owns elapsed time. A frozen scene may still flush control events at dt=0.
export const HZ=120, STEP=1/HZ;
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
export function drivingClock(){
  let bank=0, ticks=0, discarded=0;
  return {
    run(delta,active,advance){
      if(!active){bank=0;advance(0);return 0}
      if(!Number.isFinite(delta)||delta<0)throw RangeError('invalid frame interval');
      bank+=delta;
      const due=Math.floor(bank*HZ+1e-8);
      if(due>8){discarded+=(due-8)*STEP;bank-=(due-8)*STEP}
      let n=0;
      while(n<Math.min(8,due)){
        if(advance(STEP)===false){bank=0;break}
        bank=Math.max(0,bank-STEP);ticks++;n++;
      }
      return n*STEP;
    },
    getState:()=>({ticks,discarded,remainder:bank})
  };
}

// Resolve six independent support points against the same drivable deck as the
// center probe. Reject a different level of an interchange below a lifted tire.
export function sampleRigSupport(state,center,at,grip=1){
  if(!state.grounded||state.tipped)return center;
  const {x,y,z}=state.position,s=Math.sin(state.heading),c=Math.cos(state.heading);
  const nx=center.normal.x,nz=center.normal.z,ny=Math.max(.2,center.normal.y);
  const wheels=[],mass=state.loadFactors?.effectiveMass||7800;
  const height=state.loadFactors?.centerOfMassHeight||1.35;
  const front=clamp(.48-(state.acceleration||0)*height/(9.81*6.1)-(state.loadShift?.z||0)*.05,.18,.82);
  const left=clamp(.5+((state.yawRate||0)*state.speed)*height/(9.81*3.1),.04,.96);
  let displacement=0,total=0,traction=0,paved=0,edge=0;
  // Same local hub coordinates as the authored cab. The rear bogie divides
  // its share across two axles while contributing one combined tire force.
  for(const [axle,offset] of [[1,2.55],[0,-.95],[-1,-3.15]])for(const side of [-1,1]){
    const dx=s*offset+c*side*1.68,dz=c*offset-s*side*1.68;
    const expected=center.height-(nx*dx+nz*dz)/ny;
    const hit=at({x:x+dx,y:y+expected-center.height,z:z+dz});
    const diff=hit.height-expected;
    const supported=Number.isFinite(diff)&&diff<.52&&diff>-(hit.material&&hit.surface!=="road"?.68:.52);
    const load=supported?(axle>0?front:(1-front)*.5)*(side<0?left:1-left):0;
    const compression=supported?clamp(diff,-.2,.2):-.22;
    const mu=supported?hit.grip??grip:0;
    if(hit.surface==='road')paved+=load;
    if(hit.surface==='shoulder')edge+=load;
    wheels.push({axle,side,material:hit.material,height:supported?hit.height:expected+compression,normal:hit.normal,deck:hit.deck??null,surface:hit.surface??null,
      load:load*mass*9.81,compression,grip:mu,supported});
    displacement+=compression*load;total+=load;traction+=load*mu;
  }
  return {...center,wheels,coverage:total?paved/total:0,
    classification:total?(paved>=total*.65?'road':paved+edge>0?'shoulder':'off-road'):center.surface,grip:total>0?traction:grip*.35,
    height:center.height+clamp(displacement,-.07,.07)};
}

// The tractor supplies a prescribed hitch trajectory. The load mass is already
// charged to the drivetrain. A constrained second body carries trailer yaw.
export function advanceHitch(solve,truck,previous,dt,length=3.65){
  const h=truck.heading, {x,y,z}=truck.position, hitch=4;
  const pin=[x-Math.sin(h)*hitch,y,z-Math.cos(h)*hitch];
  const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const reset=!previous || Math.hypot(...pin.map((v,i)=>v-previous.pin[i]))>6;
  const yaw=reset?h:previous.yaw;
  const v=reset?[0,0,0]:pin.map((v,i)=>(v-previous.pin[i])/dt);
  const rate=reset?0:previous.rate, r=[Math.sin(yaw)*length,0,Math.cos(yaw)*length];
  const craft={id:'load',position:pin.map((a,i)=>a-r[i]),rotation:[0,Math.sin(yaw/2),0,Math.cos(yaw/2)],
    velocity:reset?v:previous.velocity,angularVelocity:[0,rate*Math.exp(-dt*4.5),0],
    inverseMass:1/3400,inverseInertia:1/23000};
  const solved=solve({step:dt,bodies:[{id:'pin',position:pin,velocity:v,inverseMass:0},craft],
    joints:[{type:'ball-socket',id:'fifth-wheel',bodyA:'pin',bodyB:'load',frames:{bodyB:{position:[0,0,length]}}}]});
  if(!solved.ok)throw Error('Rejected hitch step '+solved.failedStepId);
  const b=solved.bodies.find(b=>b.id==='load');
  const yawError=angle(h-yaw);
  const nextRate=clamp(b.angularVelocity[1]+dt*(yawError*(4+Math.abs(truck.speed)*1.55)-rate*(2.8+(truck.stability||0)*Math.abs(yawError)*4)),-2,2);
  const turn=clamp(angle(yaw+dt*nextRate-h),-1.02,1.02);
  const next=h+turn;
  return {pin,yaw:next,rate:nextRate,velocity:b.velocity,x:pin[0]-Math.sin(next)*length,
    z:pin[2]-Math.cos(next)*length,y,angle:turn};
}

export function recoverSlide(fwd,side,dt,grip,load=1){
  const speed=Math.hypot(fwd,side);
  if(fwd<=0||speed<5.5)return [fwd,side];
  const slip=Math.atan2(side,fwd);
  const angle=slip-clamp(slip,-1.9*dt*grip/load,1.9*dt*grip/load);
  return [Math.cos(angle)*speed,Math.sin(angle)*speed];
}
