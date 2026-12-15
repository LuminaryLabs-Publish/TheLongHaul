    const cellRealizeQueue=[],cellReleaseQueue=[],queuedCellRealizations=new Set(),queuedCellReleases=new Set(),streamingVisualCells=new Map();
    let activeWorldCells=[],activeWorldIds=new Set(),cellTargetsDirty=true,grassDirty=false;
    const cellDecorationQueue=[];
    let cellCommitInProgress=false, obstacleRefreshPending=false;
    function refreshActiveWorldCells(){activeWorldCells=engine.n.coreWorld.getActiveCells(WORLD_ID);activeWorldIds=new Set(activeWorldCells.map(c=>c.id));cellTargetsDirty=true;refreshObstacles()}
    function setCellStreamingTargets(cells=[]){streamingVisualCells.clear();for(const cell of cells)streamingVisualCells.set(cell.id,cell);cellTargetsDirty=true}
    function resetCellStreamingQueues(){cellRealizeQueue.length=0;cellReleaseQueue.length=0;cellDecorationQueue.length=0;queuedCellRealizations.clear();queuedCellReleases.clear();streamingVisualCells.clear();activeWorldCells=[];activeWorldIds.clear();cellTargetsDirty=true;lastStreamingPlanKey="";lastTerrainCoverageKey="";streamingQueued=0}
    function realizeCell(patch,options={}){
      const visualOnly=options.visualOnly===true,owned={geometries:[],textures:[],materials:[]},group=new THREE.Group(),terrain=options.reusedTerrain??createTerrainMesh(patch);
      owned.geometries.push(terrain.geometry);group.add(terrain.mesh);
      if(!visualOnly){for(const depot of patch.depots)group.add(createDepot(depot,owned));for(const sign of patch.signs)group.add(createSign(sign,owned));for(const rock of patch.rocks)group.add(mesh(geometries.sphere,materials.rock,{x:rock.x,y:rock.y+.7,z:rock.z},{x:1.4,y:.75,z:1.2}))}
      const obstacles=visualOnly?[]:[...patch.vegetation.map(tree=>({id:tree.id,x:tree.position[0],z:tree.position[2],y:tree.position[1],height:6,radius:tree.obstacleRadius,kind:"tree"})),...patch.rocks.map(rock=>({id:rock.id,x:rock.x,z:rock.z,y:rock.y,height:1.5,radius:rock.radius,kind:"rock"}))];
      const entry={group,owned,obstacles,visualOnly,patch,terrain,decorationStage:0};cellRoot.add(group);cellHosts.set(patch.cellId,entry);cellDecorationQueue.push({id:patch.cellId,entry});refreshObstacles();
    }
    function decorateCell(job){
      const entry=cellHosts.get(job.id);if(entry!==job.entry)return;
      const {patch,visualOnly,group,owned}=entry;
      if(entry.decorationStage++===0){const data=visualOnly?patch.farTrees:patch.nearTrees;if(data?.positions.length){const geometry=new THREE.BufferGeometry();for(const [field,name] of [['positions','position'],['colors','color'],['normals','normal']])geometry.setAttribute(name,new THREE.BufferAttribute(data[field],3));geometry.setIndex(new THREE.BufferAttribute(data.indices,1));geometry.computeBoundingSphere();group.add(new THREE.Mesh(geometry,materials.tree));owned.geometries.push(geometry)}cellDecorationQueue.push(job);return}
      if(!visualOnly&&entry.decorationStage===2){
        if(patch.lamps?.length)globalThis.addRegionalLamps?.(THREE,entry);
        const grass=[],items=patch.verge??patch.grass;
        const stride=patch.verge?(settings.quality===false?3:1):settings.graphicsQuality==="High"?1:settings.graphicsQuality==="Medium"?2:3;
        for(let i=0;i<items.length;i+=stride){
          const item=items[i];
          grass.push({id:item.id,matrix:matrixArray(item.position,item.scale,item.rotation)});
        }
        batches.replaceCell("grass",job.id,grass);grassDirty=true;
      }
    }
    function releaseCell(cellId){const entry=cellHosts.get(cellId);if(!entry)return;entry.group.removeFromParent();for(const instance of entry.owned.instances??[])instance.dispose();for(const g of entry.owned.geometries)g.dispose();for(const t of entry.owned.textures)t.dispose();for(const m of entry.owned.materials)m.dispose();cellHosts.delete(cellId);batches.removeCell("grass",cellId);grassDirty=true;refreshObstacles()}
    const obstacleGrid=new Map();
    function obstacleCandidates(position,radius=45){const found=[];for(let x=Math.floor((position.x-radius)/32);x<=Math.floor((position.x+radius)/32);x++)for(let z=Math.floor((position.z-radius)/32);z<=Math.floor((position.z+radius)/32);z++)for(const obstacle of obstacleGrid.get(`${x}:${z}`)||[])found.push(obstacle);return found}
    // Avoid O(cell count × prop count × road query) repeated collision-grid rebuilds.
    // World streaming reuses obstacle objects; invalidate cached occupancy when
    // the procedural road directory advances to a new revision.
    const proceduralObstacleClearanceCache=new WeakMap();
    function proceduralObstacleAllowed(obstacle){
      if(!Number.isFinite(obstacle?.x)||!Number.isFinite(obstacle?.z))return false;
      const revision=course?.endless?.revision??0,seed=course?.seed;
      const cached=proceduralObstacleClearanceCache.get(obstacle);
      if(cached?.revision===revision&&cached.seed===seed)return cached.allowed;
      const allowed=roadSceneryPositionAllowed(course,obstacle.x,obstacle.z,
        Math.max(.5,Number(obstacle.radius)||.5)+1.5);
      proceduralObstacleClearanceCache.set(obstacle,{revision,seed,allowed});
      return allowed;
    }
    function refreshObstacles(){
      if(cellCommitInProgress){obstacleRefreshPending=true;return}
      obstacleRefreshPending=false;activeObstacles=[];for(const id of activeWorldIds){const entry=cellHosts.get(id);if(entry&&!entry.visualOnly)activeObstacles.push(...entry.obstacles)}if(course?.seed?.startsWith('haul-procedural-safe-')){activeObstacles=activeObstacles.filter(proceduralObstacleAllowed)}obstacleGrid.clear();for(const obstacle of activeObstacles){const key=`${Math.floor(obstacle.x/32)}:${Math.floor(obstacle.z/32)}`;const list=obstacleGrid.get(key)||[];list.push(obstacle);obstacleGrid.set(key,list)}}
    function reconcileCells(maximum=1){
      if(!course||!engine.n.coreWorld.getWorldDefinition(WORLD_ID))return{realized:0,released:0,pending:0};
      if(cellTargetsDirty){
        cellTargetsDirty=false;preparation.takeReady({maximum:104});preparation.takeReleased();const targets=new Map(streamingVisualCells);for(const cell of activeWorldCells)targets.set(cell.id,cell);
        // Drop stale queued work immediately when the intended window changes.
        for(let i=cellRealizeQueue.length-1;i>=0;i--)if(!targets.has(cellRealizeQueue[i].id)){
          queuedCellRealizations.delete(cellRealizeQueue[i].id);cellRealizeQueue.splice(i,1)
        }
        for(const id of cellHosts.keys())if(!targets.has(id)&&!queuedCellReleases.has(id)){queuedCellReleases.add(id);cellReleaseQueue.push(id)}
        for(const cell of targets.values()){const host=cellHosts.get(cell.id);if(preparation.hasPatch(cell.id)&&(!host||host.visualOnly!==!activeWorldIds.has(cell.id))&&!queuedCellRealizations.has(cell.id)){queuedCellRealizations.add(cell.id);cellRealizeQueue.push(cell)}}
        const state=worldObserver();cellRealizeQueue.sort((a,b)=>{const activeA=activeWorldIds.has(a.id)?0:1,activeB=activeWorldIds.has(b.id)?0:1;return activeA-activeB||Math.hypot((a.bounds.minX+a.bounds.maxX)/2-state.position.x,(a.bounds.minZ+a.bounds.maxZ)/2-state.position.z)-Math.hypot((b.bounds.minX+b.bounds.maxX)/2-state.position.x,(b.bounds.minZ+b.bounds.maxZ)/2-state.position.z)});
      }
      let realized=0,released=0,processed=0;const start=performance.now(),limit=Math.max(0,maximum);
      cellCommitInProgress=true;
      try{
        while(processed<limit&&performance.now()-start<2){
          // An entering physics cell gets first claim on the frame, not a distant eviction.
          const activeNext=activeWorldIds.has(cellRealizeQueue[0]?.id);
          if(!activeNext&&cellReleaseQueue.length){const id=cellReleaseQueue.shift();queuedCellReleases.delete(id);if(!streamingVisualCells.has(id)&&!activeWorldIds.has(id)){releaseCell(id);released++}processed++;continue}
          if(cellRealizeQueue.length){
            const cell=cellRealizeQueue.shift();queuedCellRealizations.delete(cell.id);processed++;
            if(!streamingVisualCells.has(cell.id)&&!activeWorldIds.has(cell.id))continue;
            const patch=preparation.getPatch(cell.id);if(!patch)continue;
            const visualOnly=!activeWorldIds.has(cell.id),host=cellHosts.get(cell.id);
            if(host&&host.visualOnly===visualOnly)continue;
            let reusedTerrain;
            if(host?.terrain&&host.patch.terrain===patch.terrain){
              const index=host.owned.geometries.indexOf(host.terrain.geometry);
              if(index>=0){
                reusedTerrain=host.terrain;
                reusedTerrain.mesh.removeFromParent();
                // Ownership moves to the replacement. All other visuals/colliders retire normally.
                host.owned.geometries.splice(index,1);
              }
            }
            try{if(host)releaseCell(cell.id);realizeCell(patch,{visualOnly,reusedTerrain});}
            catch(error){if(reusedTerrain&&!cellHosts.get(cell.id)?.owned.geometries.includes(reusedTerrain.geometry))reusedTerrain.geometry.dispose();throw error;}
            realized++;continue;
          }
          if(cellDecorationQueue.length){decorateCell(cellDecorationQueue.shift());processed++;continue}break;
        }
      }finally{
        cellCommitInProgress=false;
        if(obstacleRefreshPending)refreshObstacles();
      }
      if(grassDirty){flushBatch("grass");grassDirty=false}
      return{realized,released,pending:cellRealizeQueue.length+cellReleaseQueue.length+cellDecorationQueue.length};
    }

    const audio={context:null,master:null,engineOsc:null,engineGain:null,windSource:null,windGain:null,enabled:settings.sound,ensure(){if(!this.enabled)return;if(this.context){try{if(this.context.state!=="running")this.context.resume()?.catch(()=>{})}catch{}return}try{const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return;this.context=new Context();this.master=this.context.createGain();this.master.gain.value=.55*(settings.masterVolume??100)/100;this.master.connect(this.context.destination);this.engineOsc=this.context.createOscillator();this.engineOsc.type="sawtooth";const filter=this.context.createBiquadFilter();filter.type="lowpass";filter.frequency.value=420;this.engineGain=this.context.createGain();this.engineGain.gain.value=0;this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);this.engineOsc.start();const length=this.context.sampleRate*2,buffer=this.context.createBuffer(1,length,this.context.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*.25;this.windSource=this.context.createBufferSource();this.windSource.buffer=buffer;this.windSource.loop=true;const windFilter=this.context.createBiquadFilter();windFilter.type="lowpass";windFilter.frequency.value=800;this.windGain=this.context.createGain();this.windGain.gain.value=.01;this.windSource.connect(windFilter).connect(this.windGain).connect(this.master);this.windSource.start()}catch{this.context=null}},update(speed,throttle,active){if(!this.context||!this.engineGain)return;const now=this.context.currentTime,effects=(settings.effectsVolume??100)/100,gain=this.enabled&&active?(.018+clamp(Math.abs(speed)/32,0,1)*.045)*effects:0;this.engineGain.gain.setTargetAtTime(gain,now,.07);this.engineOsc.frequency.setTargetAtTime(52+Math.abs(speed)*2.7+throttle*(15+(readTruck()?.cargoMass??0)*.001),now,.05);this.windGain?.gain.setTargetAtTime(this.enabled&&active?(.008+clamp(Math.abs(speed)/30,0,1)*(.03+arcadeWetness*.016))*effects*(globalThis.LongHaulEnvironment?(.64+.6*LongHaulEnvironment.settings['weather.wind']+.42*LongHaulEnvironment.settings['ground.dust']+.4*LongHaulEnvironment.settings['audio.wind']+.16*LongHaulEnvironment.settings['weather.gust']*Math.sin(now*1.7)):1):0,now,.1)},tone(f=440,d=.12,type="sine",g=.1,delay=0){if(!this.enabled)return;this.ensure();if(!this.context||!this.master)return;try{const o=this.context.createOscillator(),a=this.context.createGain(),now=this.context.currentTime+delay;o.type=type;o.frequency.setValueAtTime(f,now);a.gain.setValueAtTime(.0001,now);a.gain.exponentialRampToValueAtTime(g*(settings.effectsVolume??100)/100,now+.012);a.gain.exponentialRampToValueAtTime(.0001,now+d);o.connect(a).connect(this.master);o.start(now);o.stop(now+d+.03)}catch{}},wrong(){this.tone(150,.22,"square",.08);this.tone(108,.28,"square",.07,.13)},freight(cue){
      const notes={pickup:[185,370],clean:[395,590,790],miss:[294,196],repair:[155,220,330],paid:[520,785]};
      notes[cue]?.forEach((hz,i)=>this.tone(hz,cue==='paid'?.34:.14,cue==='paid'?'sine':'triangle',.08,i*.12));
      if(cue==='pickup')this.tone(100,.08,'sawtooth',.04);
    },good(){this.tone(330,.28,"sine",.12);this.tone(440,.38,"sine",.11,.1);this.tone(660,.48,"sine",.1,.2)},hit(){this.tone(72,.18,"sawtooth",.15)},click(){this.tone(260,.06,"square",.04)}};

    function newSeed(previous=""){const values=new Uint32Array(2);try{crypto.getRandomValues(values)}catch{values[0]=Date.now()>>>0;values[1]=Math.floor(Math.random()*0xffffffff)}let seed=`haul-procedural-safe-pass1-${values[0].toString(36)}-${values[1].toString(36)}`;
      const requested=new URLSearchParams(globalThis.location?.search??'').get('region');
      const regions=globalThis.LongHaulRegions;
      const start=requested&&regions?.catalog.some(p=>p.id===requested)?requested:null;
      if(!regions)return seed===previous?seed+"-next":seed;
      const route=!start&&regions.territorySeed?regions.territorySeed(seed):regions.endlessSeed(seed,start);
      return route===previous?regions.endlessSeed(seed+'-next',start):route;
    }
    function seedCode(seed){return hashText(seed).toString(36).toUpperCase().padStart(7,"0").slice(0,7)}function formatTime(seconds){const safe=Math.max(0,finite(seconds));const min=Math.floor(safe/60),sec=Math.floor(safe%60),tenths=Math.floor((safe-Math.floor(safe))*10);return safe<60?`${min}:${String(sec).padStart(2,"0")}.${tenths}`:`${min}:${String(sec).padStart(2,"0")}`}function formatDistance(value){return `${(Math.max(0,finite(value))/1609.344).toFixed(2)} mi`}
