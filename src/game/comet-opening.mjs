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
  // Equirectangular map on the sphere. Keep coastlines attached as Earth turns.
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#155eaa';ctx.fillRect(0,0,1024,512);
  const continents=[
    [-166,65,-139,70,-109,71,-83,67,-59,52,-74,43,-81,26,-94,30,-89,18,-78,8,-101,17,-117,33,-126,50,-145,59,-168,55],
    [-81,9,-64,11,-49,1,-35,-6,-47,-25,-56,-36,-67,-55,-75,-45,-71,-22,-81,-5],
    [-17,18,-8,34,11,37,33,31,43,12,51,11,40,-8,33,-26,19,-35,11,-19,8,3,-8,5],
    [-10,36,-8,45,6,52,19,70,39,67,66,73,112,73,159,65,176,61,141,48,124,32,106,10,99,23,79,7,68,25,52,28,44,13,33,36,24,40,19,46,13,38,3,43],
    [113,-22,133,-12,137,-17,144,-11,153,-26,139,-38,130,-32,115,-34],
    [-73,78,-48,83,-20,79,-43,60],[-180,-68,-90,-73,0,-68,100,-66,180,-70,180,-90,-180,-90]
  ];
  const random=seededRandom('long-haul-earth-land');
  for(const points of continents){
    ctx.beginPath();
    for(let i=0;i<points.length;i+=2)ctx.lineTo((points[i]+180)*1024/360,(90-points[i+1])*512/180);
    ctx.closePath();ctx.fillStyle=points[1]>75||points[1]<-60?'#ecffff':'#589564';ctx.fill();
    ctx.save();ctx.clip();
    for(let i=0;i<2400;i++){
      const y=randomUnit(random)*512;
      ctx.fillStyle=y>156&&y<220?'#daba7899':'#a7bd6844';
      ctx.fillRect(randomUnit(random)*1024,y,12,7);
    }
    ctx.restore();
  }
  planet.material.color.set(0xffffff);planet.material.map=new THREE.CanvasTexture(canvas);
  planet.material.map.colorSpace=THREE.SRGBColorSpace;
  planet.rotation.y=.06;
  const layer=document.createElement('canvas');layer.width=1024;layer.height=512;
  const air=layer.getContext('2d');
  // Narrow, curved high-altitude cloud bands on a second rotating shell.
  const mist=air.createRadialGradient(0,0,0,0,0,1);
  mist.addColorStop(0,'rgba(245,252,255,.24)');mist.addColorStop(1,'rgba(245,252,255,0)');
  air.fillStyle=mist;
  for(let i=0;i<135;i++){
    const x=randomUnit(random)*1024,y=40+randomUnit(random)*432;
    for(let j=0;j<32;j++){
      const a=j/32;
      air.setTransform(5+randomUnit(random)*10,0,0,2+randomUnit(random)*6,
        x+j*2,y+10*Math.sin(a*4+x)+randomUnit(random)*9);
      air.fillRect(-1,-1,2,2);
    }
  }
  const clouds=new THREE.Mesh(new THREE.SphereGeometry(71,48,36),new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(layer),transparent:true,depthWrite:false
  }));

  const atmosphere=new THREE.Mesh(new THREE.SphereGeometry(73,40,30),new THREE.MeshBasicMaterial({
    color:0x43aaff,transparent:true,opacity:.2,side:THREE.BackSide,
    blending:THREE.AdditiveBlending,depthWrite:false
  }));
  group.add(clouds,atmosphere);
  group.userData.clouds=clouds;
  return group;
}

function makeComet(THREE){
 const material=new THREE.ShaderMaterial({
   uniforms:{time:{value:0},intensity:{value:1}},transparent:true,depthWrite:false,
   blending:THREE.AdditiveBlending,
   vertexShader:`
     varying vec3 p;
     void main(){
       p=position;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
   fragmentShader:`
     uniform float time,intensity;
     varying vec3 p;
     float hash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
     float noise(vec2 q){
       vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
       return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                  mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
     }
     void main(){
       vec2 q=p.xy*5.;
       float r=length(p.xy);
       vec2 flow=normalize(q+0.0001)*time*3.;
       float n=noise(q-flow)*.6+noise(q*2.3-flow*2.)*.28+noise(q*5.-flow*4.)*.12;
       float fire=1.-smoothstep(.28,.99,r+.45*(.5-n));
       vec3 color=mix(vec3(1.,.075,.008),vec3(1.,.76,.12),fire);
       color=mix(color,vec3(1.,.99,.86),smoothstep(.72,.98,fire));
       gl_FragColor=vec4(color,intensity*fire*(1.-smoothstep(.86,1.,r)));
     }`
 });
 return new THREE.Mesh(new THREE.SphereGeometry(1,36,24),material);
}
export { makeStars, makeEarth, makeComet };
export function landingBoost(seconds,forward) {
  const error=forward?Math.abs(seconds):Infinity;
  if(error<=.100001)return {grade:'Perfect',mph:100,power:3};
  if(error<=.200001)return {grade:'Great',mph:70,power:0};
  if(error<=.320001)return {grade:'Good',mph:45,power:0};
  return {grade:'Rolling',mph:20,power:0};
}
