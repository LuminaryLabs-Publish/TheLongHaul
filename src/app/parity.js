// Only loaded inside the comparison frame, before the app reads any saves.
(() => {
  const store=new Map();
  Object.defineProperty(window,'localStorage',{value:{
    getItem:key=>store.get(key)??null,
    setItem:(key,value)=>store.set(key,String(value)),
    removeItem:key=>store.delete(key),clear:()=>store.clear()
  }});
  const fork=location.search==='?parity=fork';
  const seed=fork?'haul-procedural-safe-1-3b5b5':'haul-legacy-yard-1-3b5b5';
  window.installParitySeed=()=>{newSeed=()=>seed;};
  window.runParity=async()=>{
    await LongHaulForest.readyPromise;
    Object.assign(settings,{sound:false,quality:true,reducedEffects:false});
    updateArcadeWeather=()=>{arcadeWeatherTime=arcadeWeatherAmount=0;rainMesh.visible=false;};
    const render=renderer.render.bind(renderer);
    let placed=false,frames=0,done=false;
    const times=[];
    renderer.render=function(world,eye){
      if(done||world!==scene||eye!==camera||currentScene()!=='driving')return render(world,eye);
      if(course.seed!==seed)throw Error('Unexpected benchmark seed: '+course.seed);
      if(launchIntro.active)finishLaunchIntro();
      if(!placed){
        if(fork){
          const a=playableRoadV3Point(course,310);
          engine.n.longHaulTruck.teleport({x:a.x,y:a.y+readDynamics().suspension.travel,
            z:a.z,heading:a.heading,speed:0,groundHeight:a.y,groundNormal:groundSample(a).normal});
        }
        placed=true;
        return render(world,eye);
      }
      const p=readTruck().position;
      if(fork && (lastCellKey!==Math.floor(p.x/CELL_SIZE)+':'+Math.floor(p.z/CELL_SIZE)
        ||LongHaulForest.getState().visible<1000 ||
        ![...cellHosts.values()].some(e=>e.patch.roads.some(r=>r.type==='loading-shortcut'&&r.a.progress>=350&&r.a.progress<380))))
        return render(world,eye);
      camera.position.set(...(fork?[53.667,110.994,-289.22]:[-136.35,-27.61,77.85]));
      camera.lookAt(...(fork?[60.98,106.85,-310.1]:[-138,-33,61.67]));
      camera.fov=58;camera.aspect=16/9;camera.updateProjectionMatrix();
      if(renderer.domElement.width!==960||renderer.domElement.height!==540){
        renderer.setPixelRatio(1);renderer.setSize(960,540,false);
      }
      const start=performance.now();
      render(world,eye);
      times.push(performance.now()-start);
      if(++frames<10)return;
      done=true;
      const canvas=renderer.domElement;
      const info=['TLH P1',seed,canvas.width+'×'+canvas.height,'Three '+THREE.REVISION,
        'quality '+settings.quality,'weather '+arcadeWeatherAmount,'clouds '+LongHaulPresentation.getState().cloudSeed,
        'camera '+camera.position.toArray(),'sun '+sun.position.toArray().map(x=>x.toFixed(1)),
        'render CPU median '+times.sort((a,b)=>a-b)[5].toFixed(2)+' ms (10 frames)'];
      parent.showFrame(canvas.toDataURL(),info.join(' · '));
    };
    document.getElementById('start-btn').click();
  };
})();
