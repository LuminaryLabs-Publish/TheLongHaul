import { FREIGHT_TERMINAL_MERGE_PROGRESS } from './freight-terminal-start.mjs';

export const COMET_START_PROGRESS = FREIGHT_TERMINAL_MERGE_PROGRESS + 40;
export const COMET_LAUNCH_SPEED_FRACTION = 0.78;

const clamp = (value, min=0, max=1) => Math.max(min, Math.min(max, Number(value) || 0));
const lerp = (a,b,t) => a + (b-a)*t;
const smooth = t => t*t*(3-2*t);

export function createCometOpeningTimeline({ reducedMotion=false } = {}) {
  const durations = reducedMotion
    ? { orbit:.12, approach:.28, atmosphere:.42, impact:.12, reveal:.48 }
    : { orbit:.9, approach:1.55, atmosphere:1.85, impact:.72, reveal:1.4 };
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
      const dt=clamp(delta,0,.05);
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

function makeOverlay(documentRef,stage,onSkip) {
  const root=documentRef.createElement('div');
  root.className='comet-opening-overlay';root.hidden=true;
  root.setAttribute('role','status');root.setAttribute('aria-live','polite');
  const panel=documentRef.createElement('div');panel.className='comet-opening-panel';
  const eyebrow=documentRef.createElement('small');eyebrow.className='comet-opening-eyebrow';
  eyebrow.textContent='THE LONG HAUL';
  const title=documentRef.createElement('strong');title.className='comet-opening-title';
  title.textContent='FROM SPACE TO THE OPEN ROAD';
  const track=documentRef.createElement('div');track.className='comet-opening-progress';
  const bar=documentRef.createElement('i');bar.className='comet-opening-progress-fill';track.append(bar);
  const skip=documentRef.createElement('button');skip.type='button';skip.className='comet-opening-skip';
  skip.textContent='SKIP SEQUENCE';skip.setAttribute('aria-label','Skip the comet opening sequence');
  skip.addEventListener('click',onSkip);
  const flash=documentRef.createElement('div');flash.className='comet-opening-flash';
  flash.setAttribute('aria-hidden','true');
  panel.append(eyebrow,title,track);root.append(panel,skip,flash);stage.append(root);
  return {root,title,bar,flash,skip};
}

function disposeTree(root) {
  if(!root)return;
  root.traverse(object=>{
    object.geometry?.dispose?.();
    const materials=Array.isArray(object.material)?object.material:[object.material];
    for(const material of materials)material?.dispose?.();
  });
  root.parent?.remove?.(root);
}

function bezier(THREE,a,b,c,d,t) {
  const u=1-t;
  return a.clone().multiplyScalar(u*u*u)
    .add(b.clone().multiplyScalar(3*u*u*t))
    .add(c.clone().multiplyScalar(3*u*t*t))
    .add(d.clone().multiplyScalar(t*t*t));
}

export function createCometOpeningHost(options={}) {
  const THREE=options.THREE,scene=options.scene,camera=options.camera;
  const worldRoot=options.worldRoot,dynamicRoot=options.dynamicRoot;
  const documentRef=options.documentRef??globalThis.document;
  const body=documentRef?.body,stage=documentRef?.querySelector?.('#game-stage');
  if(!THREE||!scene||!camera||!worldRoot||!dynamicRoot||!body||!stage)
    throw new Error('Comet opening requires the existing game scene, camera and world roots');

  const originalBackground=scene.background?.clone?.()??scene.background;
  const originalFog=scene.fog,originalFov=Number(options.getFov?.())||camera.fov,originalWorldVisible=worldRoot.visible;
  const spaceBackground=new THREE.Color(0x020713),spaceGroup=new THREE.Group();
  const stars=makeStars(THREE),earth=makeEarth(THREE),comet=makeComet(THREE);
  const ambient=new THREE.AmbientLight(0x879cba,.48);
  const key=new THREE.DirectionalLight(0xffe4c7,1.65);key.position.set(-260,180,250);
  const rim=new THREE.DirectionalLight(0x4d9dff,.85);rim.position.set(170,-45,-250);
  spaceGroup.add(stars,earth,comet,ambient,key,rim);scene.add(spaceGroup);

  let mode='title',timeline=createCometOpeningTimeline({reducedMotion:Boolean(options.getReducedMotion?.())});
  let lastNow=null,impact=null,impactFired=false,revealing=false,truckRoot=null,truckScale=null,cameraStart=null;
  const overlay=makeOverlay(documentRef,stage,()=>timeline.skip());

  function clearImpact(){
    if(impact){disposeTree(impact.group);impact=null;}
  }
  function restoreTruckScale(){
    const root=options.getTruckRoot?.()??truckRoot;
    if(root&&truckScale)root.scale.copy(truckScale);
    truckRoot=null;truckScale=null;
  }
  function applySpaceTitle(){
    worldRoot.visible=false;spaceGroup.visible=true;scene.background=spaceBackground;scene.fog=null;
    body.classList.add('comet-space-title','world-visible');
    body.classList.remove('comet-opening-active','preview-world-visible','cinematic');
    camera.position.set(0,15,330);camera.fov=58;camera.updateProjectionMatrix();camera.lookAt(0,0,-230);
    earth.rotation.set(0,0,0);earth.userData.clouds.rotation.set(0,0,0);
    comet.position.set(-112,15,142);comet.rotation.set(0,0,0);comet.scale.setScalar(1);
    comet.userData.tail.scale.set(1,1,1);
    comet.userData.core.material.opacity=.96;comet.userData.halo.material.opacity=.2;
    comet.userData.fire.material.opacity=.08;
  }
  function setIdle(now){
    const reduced=Boolean(options.getReducedMotion?.());
    earth.rotation.y=reduced?0:now*.000075;
    earth.userData.clouds.rotation.y=reduced?0:-now*.00012;
    if(!reduced){
      comet.position.set(-112+Math.sin(now*.00011)*7,15+Math.sin(now*.00017)*3,142);
      comet.rotation.z=Math.sin(now*.0003)*.12;
    }
    camera.position.set(0,15,330);camera.lookAt(0,0,-230);
  }
  function worldFov(){return Number(options.getFov?.())||originalFov;}
  function restoreWorld(){
    spaceGroup.visible=false;worldRoot.visible=originalWorldVisible;
    scene.background=originalBackground;scene.fog=originalFog;
    camera.fov=worldFov();camera.updateProjectionMatrix();
    body.classList.remove('comet-space-title','comet-opening-active');
    body.classList.add('world-visible');
  }
  function makeImpact(){
    const state=options.getTruckState?.();
    if(!state?.position)return null;
    const group=new THREE.Group();
    const crater=new THREE.Mesh(new THREE.CircleGeometry(11,64),new THREE.MeshBasicMaterial({
      color:0x211a16,transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide
    }));
    crater.rotation.x=-Math.PI/2;crater.position.y=.08;
    const rim=new THREE.Mesh(new THREE.RingGeometry(8,13,64),new THREE.MeshBasicMaterial({
      color:0xffa263,transparent:true,opacity:.78,blending:THREE.AdditiveBlending,
      depthWrite:false,side:THREE.DoubleSide
    }));
    rim.rotation.x=-Math.PI/2;rim.position.y=.16;
    const core=new THREE.Mesh(new THREE.SphereGeometry(2.6,24,18),new THREE.MeshBasicMaterial({
      color:0xffe2ad,transparent:true,opacity:.95,blending:THREE.AdditiveBlending,depthWrite:false
    }));
    core.position.y=2.4;
    const random=seededRandom('long-haul-impact-debris'),positions=new Float32Array(240*3);
    for(let i=0;i<240;i++){
      const offset=i*3,angle=randomUnit(random)*Math.PI*2,radius=2+randomUnit(random)*13;
      positions[offset]=Math.cos(angle)*radius;
      positions[offset+1]=randomUnit(random)*8;
      positions[offset+2]=Math.sin(angle)*radius;
    }
    const dustGeometry=new THREE.BufferGeometry();
    dustGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    const dust=new THREE.Points(dustGeometry,new THREE.PointsMaterial({
      color:0xd9a47c,size:1.7,sizeAttenuation:true,transparent:true,opacity:.52,depthWrite:false
    }));
    const shards=[];
    for(let i=0;i<12;i++){
      const shard=new THREE.Mesh(new THREE.IcosahedronGeometry(.35+randomUnit(random)*.55,0),new THREE.MeshStandardMaterial({
        color:i%2?0x6a5446:0x9c684a,roughness:1
      }));
      const angle=randomUnit(random)*Math.PI*2,speed=5+randomUnit(random)*12;
      shard.position.set(Math.cos(angle)*.8,1+randomUnit(random)*2,Math.sin(angle)*.8);
      group.add(shard);
      shards.push({
        mesh:shard,
        velocity:new THREE.Vector3(Math.cos(angle)*speed,4+randomUnit(random)*8,Math.sin(angle)*speed),
        spin:new THREE.Vector3(randomUnit(random)*6,randomUnit(random)*6,randomUnit(random)*6)
      });
    }
    group.add(crater,rim,core,dust);
    const ground=Number(options.getGroundHeight?.(state.position.x,state.position.z));
    group.position.set(state.position.x,Number.isFinite(ground)?ground:state.position.y,state.position.z);
    dynamicRoot.add(group);
    return {group,crater,rim,core,dust,shards,age:0};
  }
  function updateImpact(dt){
    if(!impact)return;
    impact.age+=dt;
    const progress=clamp(impact.age/3.2);
    impact.rim.scale.setScalar(1+impact.age*2.6);
    impact.rim.material.opacity=.78*(1-progress);
    impact.core.scale.setScalar(1+progress*3.5);
    impact.core.material.opacity=.95*(1-progress);
    impact.dust.position.y=impact.age*3.2;
    impact.dust.scale.setScalar(1+progress*1.7);
    impact.dust.material.opacity=.52*(1-progress);
    impact.crater.material.opacity=.5*(1-progress);
    for(const shard of impact.shards){
      shard.velocity.y-=12*dt;
      shard.mesh.position.addScaledVector(shard.velocity,dt);
      shard.mesh.rotation.x+=shard.spin.x*dt;
      shard.mesh.rotation.y+=shard.spin.y*dt;
      shard.mesh.rotation.z+=shard.spin.z*dt;
    }
    if(impact.age>3.5)clearImpact();
  }
  function beginReveal(){
    spaceGroup.visible=false;worldRoot.visible=originalWorldVisible;
    truckRoot=options.getTruckRoot?.()??null;
    if(truckRoot){
      truckScale=truckRoot.scale.clone();
      truckRoot.scale.copy(truckScale).multiplyScalar(.012);
    }
    cameraStart=camera.position.clone();
    if(mode==='launch')impact=makeImpact();
    body.classList.add('comet-opening-active');
    revealing=true;
  }
  function updateReveal(state){
    const progress=smooth(state.revealProgress),truck=options.getTruckState?.();
    if(!truck?.position)return;
    const root=options.getTruckRoot?.()??truckRoot;
    if(root&&truckScale)root.scale.copy(truckScale).multiplyScalar(lerp(.012,1,progress));
    const position=new THREE.Vector3(truck.position.x,truck.position.y,truck.position.z);
    const forward=new THREE.Vector3(Math.sin(truck.heading),0,Math.cos(truck.heading));
    const target=position.clone().addScaledVector(forward,-31).add(new THREE.Vector3(0,11,0));
    const look=position.clone().addScaledVector(forward,23).add(new THREE.Vector3(0,2.4,0));
    camera.position.lerpVectors(cameraStart,target,progress);
    camera.lookAt(look);
    camera.fov=lerp(72,worldFov(),progress);camera.updateProjectionMatrix();
  }
  function completeLaunch(state){
    const fresh=mode==='launch';
    mode='gameplay';overlay.root.hidden=true;restoreWorld();
    restoreTruckScale();
    if(fresh){
      const speed=(Number(options.getMaxSpeed?.())||0)*COMET_LAUNCH_SPEED_FRACTION;
      const host=globalThis.window??globalThis;
      host.__longHaulCometImpactLaunchSpeed=speed;
    }
    try{options.finishLaunchIntro?.(Boolean(state.skipped));}
    finally{
      const host=globalThis.window??globalThis;
      delete host.__longHaulCometImpactLaunchSpeed;
    }
  }
  function returnToTitle(){
    clearImpact();restoreTruckScale();
    const host=globalThis.window??globalThis;delete host.__longHaulCometImpactLaunchSpeed;
    mode='title';timeline.reset();lastNow=null;impactFired=false;revealing=false;cameraStart=null;
    overlay.root.hidden=true;applySpaceTitle();
  }
  function start(){
    if(mode==='launch'||mode==='resume')return false;
    clearImpact();restoreTruckScale();
    timeline=createCometOpeningTimeline({reducedMotion:Boolean(options.getReducedMotion?.())});
    timeline.start();mode='launch';lastNow=null;impactFired=false;revealing=false;cameraStart=null;
    applySpaceTitle();overlay.root.hidden=false;overlay.title.textContent='COMET APPROACH';
    body.classList.add('comet-opening-active');
    return true;
  }
  function resume(){
    if(mode==='launch'||mode==='resume')return false;
    clearImpact();restoreTruckScale();
    timeline=createCometOpeningTimeline({reducedMotion:Boolean(options.getReducedMotion?.())});
    timeline.startResume();mode='resume';lastNow=null;impactFired=false;revealing=false;cameraStart=null;
    applySpaceTitle();overlay.root.hidden=false;overlay.title.textContent='RESTORING YOUR HAUL';
    body.classList.add('comet-opening-active');
    return true;
  }
  function update(now,sceneId){
    const dt=lastNow===null?0:clamp((now-lastNow)/1000,0,.05);lastNow=now;
    if((mode==='launch'||mode==='resume')&&sceneId==='title'){returnToTitle();return;}
    if(mode==='gameplay'&&sceneId==='title'){returnToTitle();return;}
    if(mode==='title'){
      if(sceneId==='generating'||sceneId==='driving'){restoreWorld();mode='gameplay';return;}
      setIdle(now);return;
    }
    if(mode==='launch'||mode==='resume'){
      if(options.shouldSkip?.())timeline.skip();
      const worldReady=sceneId==='driving'&&Boolean(options.isWorldReady?.());
      const state=timeline.update(dt,{worldReady});
      if(state.phase==='orbit'||state.phase==='approach'||state.phase==='atmosphere'){
        const startPoint=new THREE.Vector3(-112,15,142),controlA=new THREE.Vector3(-80,42,22);
        const controlB=new THREE.Vector3(58,30,-94),endPoint=new THREE.Vector3(38,1,-216);
        const position=bezier(THREE,startPoint,controlA,controlB,endPoint,state.progress);
        comet.position.copy(position);
        const away=position.clone().sub(earth.position).normalize();
        comet.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),away);
        comet.rotateZ(now*.0023);
        comet.scale.setScalar(1+state.heat*.32);
        comet.userData.tail.scale.set(1,1,state.tailScale);
        comet.userData.core.material.opacity=.78+state.heat*.2;
        comet.userData.halo.material.opacity=.15+state.heat*.26;
        comet.userData.fire.material.opacity=.05+state.heat*.22;
        comet.userData.particles.material.opacity=.42+state.heat*.45;
        earth.scale.setScalar(1+state.progress*.12);
        earth.rotation.y=now*.0001;earth.userData.clouds.rotation.y=-now*.00015;
        const toward=earth.position.clone().sub(position).normalize();
        camera.position.copy(position.clone().addScaledVector(toward,-49).add(new THREE.Vector3(0,12,0)));
        camera.lookAt(position.clone().addScaledVector(toward,104));
        camera.fov=lerp(58,72,state.progress);camera.updateProjectionMatrix();
        if(state.cameraShake>0){
          camera.position.x+=Math.sin(now*.055)*state.cameraShake*.22;
          camera.position.y+=Math.cos(now*.063)*state.cameraShake*.12;
        }
      }else if(state.mode==='impact'){
        comet.position.set(38,1,-216);
        const away=comet.position.clone().sub(earth.position).normalize();
        comet.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),away);
        if(state.cameraShake>0){
          camera.position.x+=Math.sin(now*.075)*state.cameraShake*.18;
          camera.position.y+=Math.cos(now*.067)*state.cameraShake*.12;
        }
      }
      if(state.mode==='impact'&&!impactFired){
        impactFired=true;options.onImpact?.();
      }
      if(state.mode==='reveal'){
        if(!revealing)beginReveal();
        updateReveal(state);
      }else if(state.mode==='complete'&&revealing)updateReveal(state);
      updateImpact(dt);
      overlay.bar.style.width=Math.round(state.progress*100)+'%';
      overlay.flash.style.opacity=String(state.impactFlash||0);
      if(state.mode==='impact')overlay.title.textContent='IMPACT';
      else if(state.mode==='reveal')overlay.title.textContent=mode==='resume'?'YOUR HAUL CONTINUES':'THE ROAD BEGINS';
      if(state.complete)completeLaunch(state);
    }else updateImpact(dt);
  }
  function getState(){
    const state=timeline.snapshot();
    return {mode,phase:state.phase,progress:state.progress,revealProgress:state.revealProgress,
      startProgress:COMET_START_PROGRESS,impactFired,worldVisible:worldRoot.visible,ownsTitleScene:true};
  }
  return {
    ownsTitleScene:true,
    ownsCamera:()=>mode==='title'||mode==='launch'||mode==='resume',
    startProgress:COMET_START_PROGRESS,
    isLaunching:()=>mode==='launch'||mode==='resume',
    isCometLaunch:()=>mode==='launch',
    isResume:()=>mode==='resume',
    start,resume,skip:()=>timeline.skip(),update,returnToTitle,getState
  };
}
