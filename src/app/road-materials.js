// The existing world and camera stay authoritative. Extra views run before
// the main pass and never call the host loop. One pool per graphics preset.
(()=>{
 'use strict';
 const T=THREE,cache=new Map(),converted=new WeakMap(),seen=new WeakSet();
 const state={captures:0,probes:0,mirrors:0,planars:0,materials:0,age:0,mode:'',failure:null};
 const worldUp=new T.Vector3(0,1,0),eye=new T.Vector3(),ray=new T.Vector3(),aim=new T.Vector3();
 let cube,probe,reflection,rear,sky,lastMirror=-Infinity,lastPlanar=-Infinity,lastProbe=-Infinity,face=0;
 let priorRun=null,lastFinish=-1,lastPosition=null,lastTime=0,smudge=0;
 const matte=new T.MeshBasicMaterial({color:0x151515,transparent:true,opacity:.4,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
 const tracks=new T.InstancedMesh(new T.BoxGeometry(.28,.014,1),matte,144);
 tracks.frustumCulled=false;tracks.count=0;
 const stamp=new T.Object3D();let cursor=0;
 const rearCam=new T.PerspectiveCamera(41,3.6,.38,182),wetCam=new T.PerspectiveCamera(54,2,.3,165);
 const screen=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const mirror=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({depthTest:false,depthWrite:false,toneMapped:false,side:T.DoubleSide}));
 mirror.scale.x=-1;screen.add(mirror);
 const grime={value:0},rain={value:0},als={value:.8};
 function atlas(kind){
   if(cache.has(kind))return cache.get(kind);
   const n=kind==='road'?256:128,images=RoadFinish.finishMaps(kind,n),textures={};
   for(const [name,bytes] of Object.entries(images)){
     const tex=new T.DataTexture(bytes,n,n,T.RGBAFormat);tex.wrapS=tex.wrapT=T.RepeatWrapping;
     tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
     tex.name=kind+' '+name;tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
     if(name==='albedo')tex.colorSpace=T.SRGBColorSpace;
     tex.needsUpdate=true;textures[name]=tex;
   }
   cache.set(kind,textures);return textures;
 }
 function uv(geo,scale,paved){
   if(!geo||geo.attributes.uv)return;
   const pos=geo.attributes.position,normal=geo.attributes.normal;if(!pos)return;
   const data=new Float32Array(pos.count*2);
   for(let i=0;i<pos.count;i++){
     const side=!paved&&normal&&Math.abs(normal.getX(i))>.65;
     data[i*2]=(side?pos.getZ(i):pos.getX(i))*scale;
     data[i*2+1]=(paved||!normal||Math.abs(normal.getY(i))>.65?pos.getZ(i):pos.getY(i))*scale;
   }
   geo.setAttribute('uv',new T.BufferAttribute(data,2));
 }
 function finish(src,node,hero){
   const name=src.userData?.finish||'',role=src.userData?.lhCelKind;
   const vehicle=role==='vehicle'||hero,road=role==='road';
   const stone=src===materials.rock,wood=src===materials.trunk||src===materials.wood;
   const sign=/sign|placard|marker/i.test(node.name+' '+src.name);
   const wall=src===materials.brick||role==='structure';
   if(!vehicle&&!road&&!wood&&!stone&&!wall&&!sign&&!['foliage','metal','glass'].includes(role))return src;
   if(!src.color||src.isShaderMaterial||src.isMeshBasicMaterial||src.userData?.painted||src.wireframe)return src;
   uv(node.geometry,road?.19:vehicle?.7:.33,road);
   if(converted.has(src))return converted.get(src);
   const glass=role==='glass'||/glass|highlight/.test(name),chrome=/chrome|bright/.test(name),metal=chrome||/steel|grille|frame/.test(name)||role==='metal';
   const rubber=/rubber|sidewall|tireSide|dark|gap/.test(name);
   const lamp=/light|tail|amber/.test(name);
   const paint=vehicle&&!metal&&!glass&&!rubber&&!/light|tail|amber|wood|plank/.test(name);
   const m=road&&src.isMeshStandardMaterial?src:new (glass||paint?T.MeshPhysicalMaterial:T.MeshStandardMaterial)({
     color:src.color,vertexColors:src.vertexColors,side:src.side,map:src.map,alphaTest:src.alphaTest,
     transparent:src.transparent,opacity:src.opacity,emissive:src.emissive||0,emissiveIntensity:src.emissiveIntensity??0,
     depthWrite:src.depthWrite,flatShading:false
   });
   if(src!==m){
     m.name=src.name;m.userData={...src.userData};src.addEventListener('dispose',()=>{m.dispose();converted.delete(src)});
   }
   m.userData.painted=true;
   const maps=atlas(paint?'paint':rubber?'rubber':chrome?'brushed':metal?'metal':wood?'bark':stone?'stone':
     sign?'enamel':role==='foliage'?'leaf':wall?'masonry':'road');
   if(!m.map&&!glass)m.map=maps.albedo;
   if(!glass){
     m.normalMap=maps.normal;m.normalScale.setScalar(paint?.52:stone?.9:road?.55:metal?.34:.38);
     m.roughnessMap=maps.orm;m.aoMap=maps.orm;m.aoMapIntensity=vehicle?.78:.4;
     if(metal||paint)m.metalnessMap=maps.orm;
     if(stone||wood){m.displacementMap=maps.height;m.displacementScale=stone?.053:.015;m.displacementBias=-m.displacementScale*.5}
   }
   m.roughness=glass?.09:chrome?.17:metal?.39:paint?.35:rubber?.91:sign?.37:role==="foliage"?.68:.89;
   m.metalness=metal?.91:paint?.5:glass?.22:road?.06:.02;
   if(paint){m.clearcoat=.86;m.clearcoatRoughness=.16;m.clearcoatNormalMap=maps.normal;m.clearcoatNormalScale.setScalar(.16)}
   if(glass){m.transparent=true;m.opacity=.71;m.depthWrite=false;m.ior=1.51;m.clearcoat=.92}
   m.envMapIntensity=glass?1.21:metal?1.1:vehicle?.78:.35;
   if((vehicle&&!lamp&&!glass)||road){
     const before=m.onBeforeCompile;
     m.onBeforeCompile=function(shader,context){
       before?.call(this,shader,context);
       Object.assign(shader.uniforms,{haulDust:grime,haulRain:rain,haulLight:als});
       shader.vertexShader='varying vec3 haulLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhaulLocal=position;');
       shader.fragmentShader='varying vec3 haulLocal; uniform float haulDust,haulRain,haulLight;\n'+shader.fragmentShader;
       shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+(road?
         'float puddle=smoothstep(0.35,0.89,sin(haulLocal.x*.8+sin(haulLocal.z*.32))*.28+cos(haulLocal.z*1.9)*.09+.59); roughnessFactor=mix(roughnessFactor,.11,haulRain*puddle);diffuseColor.rgb*=1.-.22*haulRain;':
         'float mud=haulDust*(.78-.32*clamp(haulLocal.y,0.,2.))*(.6+.36*sin(haulLocal.z*4.+haulLocal.y*7.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.125,.067),mud);roughnessFactor+=mud*.25;'+
         (metal?'float oil=(1.-smoothstep(.25,1.08,abs(haulLocal.y)))*(.5+.5*sin(haulLocal.z*12.)); diffuseColor.rgb*=1.-.33*oil; roughnessFactor*=1.-.38*oil;':'' )));
     };
     m.customProgramCacheKey=()=>road?'road-aggregate-3':metal?'oiled-metal-4':'coachwork-4';
   }
   m.needsUpdate=true;converted.set(src,m);state.materials++;return m;
 }
 function surfaces(now){
   if(now-lastFinish<180)return;lastFinish=now;
   scene.traverseVisible(node=>{
     if(!node.isMesh||!node.material||seen.has(node))return;
     let hero=false;
     for(let parent=node.parent;parent;parent=parent.parent){
       if(parent===truckRig?.root||parent.name?.startsWith('Rival ')){hero=true;break}
       if(parent.name?.endsWith('_far')){seen.add(node);return}
     }
     if(Array.isArray(node.material))node.material=node.material.map(m=>finish(m,node,hero));
     else node.material=finish(node.material,node,hero);
     seen.add(node);
   });
 }
 function skyMap(){
   if(!sky){
     const {data,width,height}=RoadFinish.skyRadiance();
     sky=new T.DataTexture(data,width,height,T.RGBAFormat,T.FloatType);
     sky.mapping=T.EquirectangularReflectionMapping;sky.minFilter=sky.magFilter=T.LinearFilter;sky.needsUpdate=true;
   }
   return sky;
 }
 function release(){
   if(scene.environment===cube?.texture||scene.environment===sky)scene.environment=null;
   cube?.dispose();rear?.dispose();reflection?.dispose();
   cube=probe=rear=reflection=null;mirror.material.map=null;face=0;
   lastProbe=lastPlanar=lastMirror=-Infinity;
 }
 function setMode(mode){
   if(mode===state.mode)return;
   release();state.mode=mode;
   if(mode==='Idle')return;
   if(mode!=='Off')scene.environment=skyMap();
   if(mode==='High'){
     cube=new T.WebGLCubeRenderTarget(64,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType});
     probe=new T.CubeCamera(.6,145,cube);
     probe.coordinateSystem=renderer.coordinateSystem;probe.updateCoordinateSystem();
     reflection=new T.WebGLRenderTarget(288,144);
   }
 }
 function capture(target,view,index=0,hideRig=true){
   const saved=renderer.getRenderTarget(),env=scene.environment,visible=truckRig.root.visible,shadow=renderer.shadowMap.needsUpdate;
   try{
     if(hideRig)truckRig.root.visible=false;
     scene.environment=state.mode==='Off'?null:skyMap();renderer.shadowMap.needsUpdate=false;
     renderer.setRenderTarget(target,index);renderer.render(scene,view);state.captures++;
   }finally{
     renderer.setRenderTarget(saved);scene.environment=env;renderer.shadowMap.needsUpdate=shadow;truckRig.root.visible=visible;
   }
 }
 function extras(t,now){
   const high=state.mode==='High',p=t.position;
   if(Highway.duel()&&now-lastMirror>=(high?100:280)&&(!high||!rear||state.captures%3===0)){
     if(!rear){rear=new T.WebGLRenderTarget(high?360:180,high?100:50);mirror.material.map=rear.texture;mirror.material.needsUpdate=true}
     const h=t.trailer?.yaw??t.heading,back=t.trailer?12:4.3;
     rearCam.position.set(p.x-Math.sin(h)*back,p.y+2.55,p.z-Math.cos(h)*back);
     rearCam.lookAt(p.x-Math.sin(h)*60,p.y+1.32,p.z-Math.cos(h)*60);
     capture(rear,rearCam);lastMirror=now;state.mirrors++;return;
   }
   if(!high)return;
   if(rain.value>.28&&now-lastPlanar>310&&(state.captures%3===1||!Number.isFinite(lastPlanar))){
     const level=t.groundHeight;
     wetCam.position.copy(camera.position);wetCam.position.y=level*2-camera.position.y;
     camera.getWorldDirection(ray);ray.y*=-1;wetCam.lookAt(aim.copy(wetCam.position).add(ray));
     wetCam.aspect=camera.aspect;wetCam.fov=camera.fov;wetCam.updateProjectionMatrix();
     const clips=renderer.clippingPlanes;
     try{
       renderer.clippingPlanes=[new T.Plane(worldUp,-level-.03)];
       capture(reflection,wetCam,0,false);
       state.planars++;lastPlanar=now;
     }finally{renderer.clippingPlanes=clips}
     return;
   }
   if(now-lastProbe>115){
     probe.position.set(p.x,p.y+2.9,p.z);probe.updateMatrixWorld(true);
     capture(cube,probe.children[face],face);face=(face+1)%6;lastProbe=now;
     if(face===0){cube.texture.needsPMREMUpdate=true;scene.environment=cube.texture;state.probes++;state.lastFull=now}
   }
 }
 function mark(t){
   if(tracks.parent!==dynamicRoot)dynamicRoot.add(tracks);
   const p=t.position,d=lastPosition?Math.hypot(lastPosition.x-p.x,lastPosition.z-p.z):0;
   if(lastPosition&&d<.48)return;
   if((t.drift?.active||t.input.handbrake||t.input.brake&&t.speed>12)&&t.grounded&&d<6&&d>.05){
     const h=t.heading,c=Math.cos(h),s=Math.sin(h);
     for(const side of [-1,1]){
       const x=(p.x+lastPosition.x)/2+side*1.2*c-2.8*s,z=(p.z+lastPosition.z)/2-side*1.2*s-2.8*c;
       const floor=groundSample({x,y:p.y,z});
       stamp.position.set(x,floor.height+.065,z);stamp.quaternion.setFromUnitVectors(worldUp,eye.copy(floor.normal).normalize());
       stamp.rotateY(Math.atan2(p.x-lastPosition.x,p.z-lastPosition.z));stamp.scale.z=d*1.15;
       stamp.updateMatrix();tracks.setMatrixAt(cursor,stamp.matrix);cursor=(cursor+1)%144;tracks.count=Math.min(144,tracks.count+1);
     }
     tracks.instanceMatrix.needsUpdate=true;
   }
   lastPosition={...p};
 }
 function frame(sceneId,now){
   if(sceneId!=='driving'||!truckRig||!course?.endless){
     if(!['paused','settings'].includes(sceneId))setMode('Idle');return;
   }
   const t=readTruck(),dt=clamp((now-lastTime)/1000,0,.09);lastTime=now;
   if(priorRun!==arcadeAttemptId){cursor=tracks.count=smudge=0;lastPosition=null;priorRun=arcadeAttemptId}
   const mode=state.failure||settings.reflections==='Off'?'Off':settings.reducedEffects?'Low':settings.reflections||'Low';
   try{
     setMode(mode);surfaces(now);
     if(simulationFrozen())return;
     smudge=clamp(smudge+dt*((t.surface==='road'?.0007:.021)*Math.min(2,Math.abs(t.speed)/20)-arcadeWetness*.011),0,.7);
     grime.value=smudge;rain.value+=(arcadeWetness-rain.value)*(1-Math.exp(-dt*3.7));
     const tunnel=endlessHighwayPoint(course,endlessHighwayProgress(course,t.position)).structure==='tunnel';
     const target=tunnel?.21:.66+.24*(globalThis.LongHaulEnvironment?.daylight??1);
     als.value+=(target-als.value)*(1-Math.exp(-dt*4));scene.environmentIntensity=als.value;
     mark(t);extras(t,now);state.age=now-(state.lastFull||now);
   }catch(error){state.failure=String(error);setMode('Off');console.warn('Local finish fallback',error)}
 }
 function drawMirror(){
   document.body.classList.toggle('cb-duel',!!rear&&Highway.duel()&&!simulationFrozen());
   if(!rear||!Highway.duel()||simulationFrozen())return;
   const old=renderer.getViewport(new T.Vector4()),clear=renderer.autoClear;
   try{
     const w=Math.min(312,old.z*.29);renderer.autoClear=false;
     renderer.setViewport((old.z-w)/2,old.w-w/3.6-9,w,w/3.6);renderer.render(screen,lens);
   }finally{renderer.autoClear=clear;renderer.setViewport(old)}
 }
 window.RoadPaint={frame,mirror:drawMirror,wet:()=>state.mode==='High'?rain.value:0,
   plane:()=>Number.isFinite(lastPlanar)?reflection?.texture:null,stats:()=>({...state,maps:cache.size,dirt:smudge})};
})();
