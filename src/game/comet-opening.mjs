const clamp = (value, min=0, max=1) => Math.max(min, Math.min(max, Number(value) || 0));
const smooth = t => t*t*(3-2*t);

export function createCometOpeningTimeline({ reducedMotion=false } = {}) {
  const durations = reducedMotion
    ? { orbit:.12, approach:.28, atmosphere:.42, impact:.34, reveal:.15 }
    : { orbit:.4, approach:.85, atmosphere:.95, impact:.34, reveal:.38 };
  const descentDuration = durations.orbit + durations.approach + durations.atmosphere;
  let mode='idle', elapsed=0, impactElapsed=0, revealElapsed=0, skipped=false, skipRequested=false;

  function snapshot() {
    const progress = mode==='descent' ? clamp(elapsed/descentDuration) : mode==='idle' ? 0 : 1;
    const heat = smooth(clamp((progress-.18)/.76));
    const impactProgress = mode==='impact' ? clamp(impactElapsed/durations.impact) : 0;
    const revealProgress = mode==='reveal' ? clamp(revealElapsed/durations.reveal) : mode==='complete' ? 1 : 0;
    let phase=mode;
    if(mode==='descent'){
      phase=elapsed<durations.orbit?'orbit':
        elapsed<durations.orbit+durations.approach?'approach':'atmosphere';
    }
    return {
      mode,phase,elapsed,progress,heat,impactProgress,revealProgress,
      descentDuration,impactDuration:durations.impact,revealDuration:durations.reveal,
      cameraShake:reducedMotion ? 0 : mode==='impact' ? 0.58*(1-impactProgress) : mode==='descent' ? 0.14*heat : 0,
      impactFlash:mode==='impact' ? (reducedMotion ? 0.34 : 1)*(1-impactProgress) :
        mode==='reveal' ? (skipped ? 0.28 : 0.62)*(1-revealProgress) : 0,
      skipped,complete:mode==='complete'
    };
  }

  return {
    start(){
      mode='descent';elapsed=0;impactElapsed=0;revealElapsed=0;skipped=false;skipRequested=false;
      return snapshot();
    },
    startResume(){
      mode='resume';elapsed=descentDuration;impactElapsed=0;revealElapsed=0;skipped=false;skipRequested=false;
      return snapshot();
    },
    skip(){
      if(mode==='descent'){
        elapsed=descentDuration;mode='impact';impactElapsed=0;skipRequested=true;skipped=true;
      }else if(mode==='impact'||mode==='resume'){
        skipRequested=true;skipped=true;
      }else if(mode==='reveal'){
        revealElapsed=durations.reveal;mode='complete';skipped=true;
      }
      return snapshot();
    },
    update(delta,{worldReady=false}={}){
      const dt=clamp(delta,0,.1);
      if(mode==='descent'){
        elapsed=Math.min(descentDuration,elapsed+dt);
        if(elapsed>=descentDuration){mode='impact';impactElapsed=0;}
      }else if(mode==='impact'){
        impactElapsed+=dt;
        const required=skipRequested ? 0.08 : durations.impact;
        if(worldReady&&impactElapsed>=required){mode='reveal';revealElapsed=0;}
      }else if(mode==='resume'){
        if(worldReady){mode='reveal';revealElapsed=skipRequested?durations.reveal*.9:0;}
      }else if(mode==='reveal'){
        revealElapsed=Math.min(durations.reveal,revealElapsed+dt);
        if(revealElapsed>=durations.reveal)mode='complete';
      }
      return snapshot();
    },
    reset(){
      mode='idle';elapsed=0;impactElapsed=0;revealElapsed=0;skipped=false;skipRequested=false;
      return snapshot();
    },
    snapshot
  };
}

function seededRandom(seed) {
  let state=2166136261;
  const text=String(seed||'long-haul-comet');
  for(let i=0;i<text.length;i++)state=Math.imul(state^text.charCodeAt(i),16777619)>>>0;
  return ()=>{
    state=(state+0x6d2b79f5)>>>0;
    let value=state;
    value=Math.imul(value^(value>>>15),value|1);
    value^=value+Math.imul(value^(value>>>7),value|61);
    return (value^(value>>>14))>>>0;
  };
}
const randomUnit = random => random()/4294967296;

function makeStars(THREE) {
  const random=seededRandom('long-haul-starfield'),positions=new Float32Array(1600*3);
  for(let i=0;i<1600;i++){
    const radius=260+randomUnit(random)*600,theta=randomUnit(random)*Math.PI*2,y=randomUnit(random)*2-1;
    const ring=Math.sqrt(1-y*y),offset=i*3;
    positions[offset]=Math.cos(theta)*ring*radius;
    positions[offset+1]=y*radius;
    positions[offset+2]=Math.sin(theta)*ring*radius-190;
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  const material=new THREE.PointsMaterial({
    color:0xd7e7ff,size:1.45,sizeAttenuation:true,transparent:true,opacity:.92,depthWrite:false
  });
  return new THREE.Points(geometry,material);
}

function makeEarth(THREE) {
  const group=new THREE.Group();
  group.position.set(0,0,-270);
  const planet=new THREE.Mesh(new THREE.SphereGeometry(70,56,40),new THREE.MeshStandardMaterial({
    color:0x174f83,roughness:.94,metalness:.02
  }));
  group.add(planet);
  const random=seededRandom('long-haul-earth-land');
  for(let i=0;i<15;i++){
    const latitude=(randomUnit(random)-.5)*2.45,longitude=randomUnit(random)*Math.PI*2;
    const normal=new THREE.Vector3(
      Math.cos(latitude)*Math.cos(longitude),Math.sin(latitude),Math.cos(latitude)*Math.sin(longitude)
    ).normalize();
    const land=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),new THREE.MeshStandardMaterial({
      color:i%4===0?0x9b9b6a:i%3===0?0x647e54:0x427b58,roughness:1
    }));
    land.position.copy(normal).multiplyScalar(70.2);
    land.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),normal);
    land.scale.set(7+randomUnit(random)*11,1.15,4+randomUnit(random)*7);
    group.add(land);
  }
  const cloudMaterial=new THREE.MeshBasicMaterial({
    color:0xe1eff6,wireframe:true,transparent:true,opacity:.11,depthWrite:false
  });
  const clouds=new THREE.Mesh(new THREE.SphereGeometry(71.4,36,28),cloudMaterial);
  const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(73,40,30),new THREE.MeshBasicMaterial({
    color:0x43aaff,transparent:true,opacity:.2,side:THREE.BackSide,
    blending:THREE.AdditiveBlending,depthWrite:false
  }));
  group.add(clouds,atmosphere);
  group.userData.clouds=clouds;
  return group;
}

function makeComet(THREE) {
  const group=new THREE.Group(),random=seededRandom('long-haul-comet-rock');
  const geometry=new THREE.IcosahedronGeometry(2.9,2),positions=geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
    const factor=.83+randomUnit(random)*.34;
    positions.setXYZ(i,positions.getX(i)*factor,positions.getY(i)*factor,positions.getZ(i)*factor);
  }
  positions.needsUpdate=true;geometry.computeVertexNormals();
  const rock=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x5e554e,roughness:1,metalness:.04}));
  const core=new THREE.Mesh(new THREE.SphereGeometry(1.25,28,20),new THREE.MeshBasicMaterial({
    color:0xffe4b0,transparent:true,opacity:.96,blending:THREE.AdditiveBlending,depthWrite:false
  }));
  const halo=new THREE.Mesh(new THREE.SphereGeometry(5.5,28,20),new THREE.MeshBasicMaterial({
    color:0xff8d49,transparent:true,opacity:.2,blending:THREE.AdditiveBlending,depthWrite:false
  }));
  const fire=new THREE.Mesh(new THREE.SphereGeometry(3.7,24,18),new THREE.MeshBasicMaterial({
    color:0xff5b2e,transparent:true,opacity:.08,blending:THREE.AdditiveBlending,depthWrite:false
  }));
  const light=new THREE.PointLight(0xffa15b,8,100,2);
  group.add(rock,core,halo,fire,light);

  const tail=new THREE.Group();
  for(const [width,length,color,opacity] of [
    [6.4,126,0xff6a32,.38],[4.4,108,0xffb06b,.3],[2.4,91,0x5bc9ff,.22]
  ]){
    const ribbon=new THREE.Mesh(new THREE.PlaneGeometry(width,length),new THREE.MeshBasicMaterial({
      color,transparent:true,opacity,side:THREE.DoubleSide,
      blending:THREE.AdditiveBlending,depthWrite:false
    }));
    ribbon.rotation.x=Math.PI/2;ribbon.position.z=length*.55;tail.add(ribbon);
  }
  const particlePositions=new Float32Array(720*3);
  for(let i=0;i<720;i++){
    const offset=i*3,t=randomUnit(random),spread=1+t*10;
    particlePositions[offset]=(randomUnit(random)-.5)*spread;
    particlePositions[offset+1]=(randomUnit(random)-.5)*spread*.65;
    particlePositions[offset+2]=4+t*130;
  }
  const particleGeometry=new THREE.BufferGeometry();
  particleGeometry.setAttribute('position',new THREE.Float32BufferAttribute(particlePositions,3));
  const particles=new THREE.Points(particleGeometry,new THREE.PointsMaterial({
    color:0xffbd82,size:1.25,sizeAttenuation:true,transparent:true,opacity:.55,
    blending:THREE.AdditiveBlending,depthWrite:false
  }));
  tail.add(particles);group.add(tail);
  group.userData={tail,core,halo,fire,particles};
  return group;
}

export { makeStars, makeEarth, makeComet };

export function landingBoost(seconds,forward) {
  const error=forward?Math.abs(seconds):Infinity;
  if(error<=.100001)return {grade:'Perfect',mph:100,power:3};
  if(error<=.200001)return {grade:'Great',mph:70,power:0};
  if(error<=.320001)return {grade:'Good',mph:45,power:0};
  return {grade:'Rolling',mph:20,power:0};
}
