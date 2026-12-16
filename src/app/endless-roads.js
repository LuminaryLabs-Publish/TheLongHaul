// Endless road host adapter. Loaded after the established host, before user
// entry is enabled. Campaign and the generated base runtime remain untouched.
(() => {
  const isV3 = () => course?.generatorVersion === ROAD_V3_VERSION && course?.terrainAware;
  const safeProcedural=()=>course?.seed?.startsWith('haul-procedural-safe-')===true;
  const isModular = () => course?.generatorVersion === ROAD_GENERATOR_VERSION || isV3();
  // New runs use terrain-aware V3; ?road=v2 retains a V2 fallback.
  // Resume always honors the checkpoint's original generator.
  // New sessions now use the terrain-following winding alignment. Saved V1/V2
  // journeys keep their exact generator and coordinates; ?road=v2 is a safe
  // explicit fallback for baseline and compatibility comparisons.
  const roadV2Fallback = /(?:^|[?&])road=v2(?:&|$)/.test(typeof location === 'undefined' ? '' : location.search);
  const previousPoint = endlessHighwayPoint, previousProgress = endlessHighwayProgress;
  const previousAdvance = advanceEndlessHighway;
  endlessHighwayPoint = function(source,progress,lateral=0,route='safe') {
    return source?.generatorVersion === ROAD_V3_VERSION
      ? playableRoadV3Point(source,progress,lateral,route)
      : previousPoint(source,progress,lateral,route);
  };
  endlessHighwayProgress = function(source,position) {
    if(source?.generatorVersion !== ROAD_V3_VERSION)return previousProgress(source,position);
    const hint=Number.isFinite(source?.endless?.furthestProgress)?source.endless.furthestProgress:null;
    return playableRoadV3Progress(source,position,hint)??0;
  };
  advanceEndlessHighway = function(source,positionOrProgress) {
    return source?.generatorVersion === ROAD_V3_VERSION
      ? advancePlayableRoadV3Course(source,positionOrProgress)
      : previousAdvance(source,positionOrProgress);
  };
  generateEndlessCourse = function(seed,saved=freightResumeCheckpoint) {
    const progress=saved?.journey.progress ?? 0;
    const generatorVersion=saved ? saved.journey.generatorVersion ?? LEGACY_ROAD_VERSION
      : roadV2Fallback ? ROAD_GENERATOR_VERSION : ROAD_V3_VERSION;
    const value=generatorVersion===ROAD_V3_VERSION
      ? engine.n.longHaulRoadV3.buildPlayable(seed,{progress})
      : createEndlessHighway(seed,{progress,generatorVersion});
    if(saved)value.origin={...value.origin,...saved.truck.position,heading:saved.truck.heading};
    return value;
  };

  const pendingShoulders = new WeakMap();
  const previousRibbon = ribbonGeometry;
  ribbonGeometry = function(roads, widthScale, yOffset) {
    if (!roads.length || !roads[0].modular) return previousRibbon(roads, widthScale, yOffset);
    const raw = roadRibbonData(roads, widthScale, yOffset, isV3()&&safeProcedural());
    // Reject only genuinely elevated road triangles intruding over the terminal exit.
    // The at-grade highway merge and existing collision surface remain intact.
    const data = clearOverheadRoadTriangles(raw,terminalExitSegments(course));
    const geometry = new THREE.BufferGeometry();
    if(widthScale>1 && isV3() && safeProcedural()){
      const visible=projectFreightShoulders(course,roads,data);
      if(visible!==data)pendingShoulders.set(geometry,visible);
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
    geometry.setIndex(data.indices); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
    return geometry;
  };

  // Batch small paint ribbons by material. Each endpoint uses the same normal
  // and lane profile as the surface, including between independently owned cells.
  const previousLine = _lhRoadLine;
  _lhRoadLine = function(group, segment, offset, width, material, dashed = false) {
    if (!segment.modular) return previousLine(group, segment, offset, width, material, dashed);
    if (dashed && Math.floor((segment.a.progress + .01) / 10) % 2) return;
    const points = [segment.a, segment.b], vertices = [];
    for (const p of points) {
      const taper = clamp((p.laneFactor - 3) / 2, 0, 1), five = segment.laneCount === 5;
      const edgeLine = five && Math.abs(offset) > 8;
      const outer = five && Math.abs(Math.abs(offset) - 5.1) < .1 && dashed;
      const lateral = edgeLine ? Math.sign(offset) * p.laneFactor * 1.7 : offset;
      const paintWidth = width * 1.7 * (outer ? taper : 1);
      for (const side of [-1, 1]) {
        // Existing markings use the opposite lateral normal to highway points.
        const v = -lateral + side * paintWidth / 2;
        vertices.push(p.x + p.nx * v, p.y + .155 + p.bank * v, p.z + p.nz * v);
      }
    }
    const queue = group.userData.roadPaint ??= new Map();
    const batch = queue.get(material) ?? { positions: [], indices: [] }, n = batch.positions.length / 3;
    batch.positions.push(...vertices); batch.indices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); queue.set(material, batch);
  };
  const concrete = new THREE.MeshStandardMaterial({ color: 0x798084, roughness: .94 });
  const rail = new THREE.MeshStandardMaterial({ color: 0xc4c7b9, roughness: .62 });
  const warmLight = new THREE.MeshBasicMaterial({ color: 0xffdc8e });

  // Bake the gallery into two shared, mipmapped atlases. Both reuse the
  // existing cell instance batches. No per-segment lights or texture churn.
  const lining = {};
  function galleryMaterial(roof) {
    const key=roof?'ceiling':'panels';
    if (lining[key]) return lining[key];
    if (typeof document==='undefined' || !THREE.CanvasTexture) return concrete;
    const tile=document.createElement('canvas');
    tile.width=tile.height=512;
    const c=tile.getContext('2d');
    if(!c?.createLinearGradient) return concrete;
    const band=(color,y,h,x=0,w=512)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
    const wash=c.createLinearGradient(0,0,0,512);
    for(const [i,t] of (roof?['#142131','#344154','#404d5c','#222f3e','#172432']:['#192b39','#536977','#869497','#6a7984','#24394b']).entries())wash.addColorStop(i*.25,t);
    band(wash,0,512);
    // Porous, stained concrete with cast joints, bolt wells and kick strip.
    let seed=841;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let n=0;n<4600;n++)band(rand()>.5?'#ffffff36':'#0000002c',rand()*512,rand()*3,rand()*512,rand()*1.6);
    for(let j=0;j<128;j++)band('#12243618',0,rand()*300,rand()*512,rand()*8);
    for(let j=0;j<512;j+=128){
      band('#0c1e2a7d',j,3);band('#cfdfdd60',j+3,1);
      for(const x of [14,498])for(const dy of [16,110]){
        band('#b3bfb5',j+dy,5,x,4);band('#24313e',j+dy,4,x,4);
      }
    }
    if(roof){
      for(const x of [45,161,350,457]){
        band('#14202c',0,512,x,12);band('#859294',0,512,x,2);
        band('#0e1a24',0,512,x+6,4);
      }
      band('#0c151d',3,12);band('#7b8b91',15,2);
    }else{
      band('#25384a',308,109);band('#162739',404,68);
      band('#f29c34',312,14);band('#ffdd94',311,3);band('#e6d6af',331,5);
      for(let x=0;x<512;x+=128){
        band('#14232d',55,38,x+3,122);band('#d99950',63,22,x+6,116);band('#fff7d5',68,12,x+9,110);
        band('#fff3c6',371,6,x+14,46);
      }
      for(const x of [0,505]){band('#23303b',0,512,x,7);band('#afc1bc',0,512,x,2);}
    }
    const texture=new THREE.CanvasTexture(tile);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=2;
    return lining[key]=new THREE.MeshStandardMaterial({map:texture,roughness:roof ? .62:.85,metalness:roof ? .27:.08,
      emissive:0xffffff,emissiveMap:texture,emissiveIntensity:roof ? .09:.22});
  }

  function structure(entry, segment, visualOnly) {
    const a = segment.a, b = segment.b, feature = a.structure;
    // Lightweight breakaway markers at 40 m stations. One owning cell
    // and one lateral road profile, no duplicated independent scenery grid.
    if(safeProcedural() && globalThis.LongHaulKit && segment.type==='endless-highway' &&
      a.progress>=0 && Math.floor((a.progress-.001)/40)!==Math.floor((b.progress-.001)/40)){
      const station=Math.ceil(a.progress/40)*40;
      const t=(station-a.progress)/(b.progress-a.progress);
      const at=k=>a[k]+(b[k]-a[k])*t;
      for(const side of [-1,1]){
        const lateral=side*(at('width')*.5+1.45);
        const point={x:at('x')+at('nx')*lateral,z:at('z')+at('nz')*lateral,y:at('y')+at('bank')*lateral};
        if(!Number.isFinite(point.x+point.y+point.z)||!roadStructurePositionAllowed(course,point,{ownerEdgeId:segment.edgeId,halfWidth:1}))continue;
        const post=LongHaulKit(THREE,'beacon');
        post.position.set(point.x,point.y-.08,point.z);
        post.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);
        post.scale.set(.48,station%200===0?.46:.285,.48);
        // Flatten the children so batchCellStatics can instance each paint.
        post.updateMatrix();
        for(const part of [...post.children]){
          part.applyMatrix4(post.matrix);entry.group.add(part);
        }
        entry.group.userData.reflectorCount=(entry.group.userData.reflectorCount??0)+1;
      }
    }
    if (!safeProcedural() && segment.chunk?.kind === 'construction' && segment.type === 'endless-highway' && Math.round(a.progress / 5) % 6 === 0 && a.laneFactor < 3.4) {
      for (const side of [-1, 1]) {
        const x = a.x + a.nx * side * 6.6, z = a.z + a.nz * side * 6.6;
        entry.group.add(mesh(geometries.cone, materials.yellow, { x, y: a.y + .65, z }, { x: .38, y: 1.1, z: .38 }));
        if (!visualOnly) entry.obstacles.push({ id: `${segment.id}:cone:${side}`, x, z, y: a.y, height: 1.3, radius: .4, kind: 'lane-hazard' });
      }
    }
    if (!['bridge','tunnel'].includes(feature) || b.structure !== feature) return;
    // No bridge decks, roofs, piers or guardrails over the depot's opening drive.
    // This also covers legacy checkpoint seeds that retain earlier V3 structure tags.
    if(course?.freightTerminal && a.progress<960)return;
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz), heading = Math.atan2(dx, dz);
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = (a.y + b.y) / 2 + .12;
    const nx = (a.nx + b.nx) / 2, nz = (a.nz + b.nz) / 2, width = (a.width + b.width) / 2;
    const bank = (a.bank + b.bank) / 2;
    const addBox = (lateral, height, sx, sy, sz, material = concrete) => {
      const item = mesh(geometries.box, material, { x: x + nx * lateral, y: y + height + bank * lateral, z: z + nz * lateral }, { x: sx, y: sy, z: sz }, { y: heading });
      item.rotation.order = 'YXZ'; item.rotation.x = -Math.atan2(b.y - a.y, length); item.receiveShadow = true; entry.group.add(item); return item;
    };
    if (feature === 'bridge') {
      // The deck is pitched along the centreline and rolled about its
      // local tangent. Allow room for the change of camber at either end,
      // so even a transition out of a bank never masks the asphalt.
      const margin=Math.abs(a.bank-b.bank)*width*.28;
      const slab=addBox(0, -.91-margin, width * 1.12, .85, length + .08);
      slab.rotation.z=Math.atan(bank*Math.cos(slab.rotation.x));
      for (const side of [-1, 1]) {
        const lateral=side*(width/2+1);
        const railPoint={x:x+nx*lateral,z:z+nz*lateral};
        // At-grade junctions must not be closed by the side rail of a road
        // that happens to carry a bridge flag. True elevated spans keep rails.
        if(bridgeRailAllowed(side,x,z,course?.interchanges)&&
            roadStructurePositionAllowed(course,railPoint,{ownerEdgeId:segment.edgeId,
              kind:'rail',roadY:y+bank*lateral,halfWidth:.55}))
          addBox(lateral,.62,.36,1.05,length+.1,rail);
      }
      // Support piers belong outside the pavement. Do not place a column
      // through any lower driving lane or at-grade crossing, including crossings
      // not registered as one of the authored interchange structures.
      if(Math.round(a.progress/5)%8===0&&bridgePierAllowed(x,z,course?.interchanges)){
        for(const side of [-1,1]){
          const lateral=side*(width/2+3.2);
          const foot={x:x+nx*lateral,z:z+nz*lateral};
          if(roadStructurePositionAllowed(course,foot,{ownerEdgeId:segment.edgeId,
            kind:'pier',roadY:y+bank*lateral,halfWidth:1.5,verticalReach:11.2}))
            addBox(lateral,-5,1.5,9,2.2);
        }
      }
    } else {
      const ceiling=course?.seed?.startsWith('haul-procedural-safe-pass1-')?12.8:8.2;
      // At a same-level crossing even a gallery may not put an overhead roof
      // or side wall through the road connecting into the tunnel.
      for(const side of [-1,1]){
        const lateral=side*(width/2+1.2);
        const wallPoint={x:x+nx*lateral,z:z+nz*lateral};
        if(roadStructurePositionAllowed(course,wallPoint,{ownerEdgeId:segment.edgeId,
          kind:'wall',roadY:y+bank*lateral,halfWidth:.8}))
          {
            addBox(lateral,ceiling/2,1.1,ceiling,length+.8,galleryMaterial(false));
            addBox(lateral-side*.59,1,.12,.14,length+.65,warmLight);
          }
      }
      if(roadStructurePositionAllowed(course,{x,z},{ownerEdgeId:segment.edgeId,
        kind:'roof',roadY:y,halfWidth:width/2})){
        addBox(0,ceiling+.4,width+3.5,.8,length+1.5,galleryMaterial(true));
        if(Math.round(a.progress/5)%4===0)addBox(0,ceiling-.08,8,.08,1,warmLight);
      }
    }

  }
  const priorRealize = realizeCell;
  realizeCell = function(patch, options = {}) {
    priorRealize(patch, options);
    const entry = cellHosts.get(patch.cellId); if (!entry || !isModular()) return;
    // Contact indexing has completed on the original ribbons.
    for(const geometry of entry.owned.geometries){
      const visible=pendingShoulders.get(geometry);
      if(!visible)continue;
      pendingShoulders.delete(geometry);
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(visible.positions,3));
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(visible.uvs,2));
      geometry.setIndex(visible.indices);
      geometry.deleteAttribute('normal');
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    }
    for (const [material, data] of entry.group.userData.roadPaint ?? []) {
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
      geometry.setIndex(data.indices); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
      entry.owned.geometries.push(geometry); entry.group.add(new THREE.Mesh(geometry, material));
    }
    delete entry.group.userData.roadPaint;
    for (const segment of patch.roads) structure(entry, segment, options.visualOnly);
    if (!options.visualOnly) refreshObstacles();
    batchCellStatics(entry);
  };

  // No jumps under a roof, roadblocks in a lane taper, or garage entrances on
  // elevated structures. The underlying challenge/deadline systems are retained.
  const priorPlan = planFreightEncounters;
  planFreightEncounters = function() {
    const events = priorPlan();
    if(safeProcedural())return events.filter(e=>!['ramp','roadblock','weave'].includes(e.kind));
    if (!isModular()) return events;
    return events.filter(event => {
      const feature = roadChunkAt(course.seed, event.absoluteProgress);
      return !['bridge', 'tunnel', 'lane-transition', 'construction'].includes(feature.kind);
    });
  };
  const priorProtected = freightProtectedProgress;
  freightProtectedProgress = function(progress) {
    if (priorProtected(progress)) return true;
    if (!isModular()) return false;
    const chunk = roadChunkAt(course.seed, progress), t = (progress - chunk.start) / chunk.length;
    return chunk.branch && (t < .18 || t > .82);
  };
  const priorGarageSite = arcadeGarageSite;
  arcadeGarageSite = function(edge, fraction, side) {
    if (edge.modular && ['bridge', 'tunnel', 'lane-transition', 'construction'].includes(edge.chunk?.kind)) return null;
    return priorGarageSite(edge, fraction, side);
  };

  const priorTraffic = arcadeTrafficUpdate;
  arcadeTrafficUpdate = function(dt) {
    if (simulationFrozen()) return priorTraffic(dt);
    if (isModular()) {
      // Reserve three through lanes throughout the run, so disappearing outer
      // lanes never force AI cars into each other or into a loading approach.
      for (let i = 0; i < arcadeVehicles.length; i++) {
        const v = arcadeVehicles[i];
        if (v.active && v.roadLaneId !== v.id) {
          const hazard = arcadeEncounters.find(event => event.path === v.path && Math.abs(event.distance - v.progress) < 100);
          // Keep the original spawn's ramp / roadblock escape lane. These
          // encounters are excluded from tapers and narrow structures above.
          if (!hazard || !['ramp', 'roadblock'].includes(hazard.kind)) v.lane = ((i % 3) - 1) * 3.4;
          v.roadLaneId = v.id;
        }
      }
    }
    priorTraffic(dt);
    if (isModular()) for (const v of arcadeVehicles) if (v.active && !v.comicFlight && v.group.visible) {
      const p = isV3() ? endlessHighwayPoint(course, endlessHighwayProgress(course,v.group.position)) : roadChunkSample(course.seed, -v.group.position.z);
      v.group.rotation.order = 'YXZ';
      v.group.rotation.x = -Math.atan(p.grade) * (v.direction < 0 ? -1 : 1);
      v.group.rotation.z = Math.atan(p.bank) * (v.direction < 0 ? -1 : 1);
    }
  };

  // The regular chase camera sits above the gallery roof. Ease it inside
  // before the portal rather than changing the player's selected camera mode.
  const priorCameraTarget = updateCameraTarget;
  updateCameraTarget = function(state, surface) {
    const progress = isV3() ? endlessHighwayProgress(course,state.position) : -state.position.z, chunk = isModular() && roadChunkAt(course.seed, progress);
    const mountain=course?.seed?.startsWith('haul-procedural-safe-pass1-');
    const t = mountain?((progress%3840)-1600)/220:chunk ? (progress - chunk.start) / chunk.length : 0;
    if (!chunk || (!mountain&&chunk.kind !== 'tunnel') || cameraMode !== 0 || t <= .08 || t >= .94) return priorCameraTarget(state, surface);
    const ease = value => { const x = clamp(value, 0, 1); return x * x * (3 - 2 * x); };
    const blend = ease((t - .08) / .1) * ease((.94 - t) / .1);
    const speed = Math.hypot(state.velocity?.x ?? 0, state.velocity?.z ?? 0);
    const distance = (18.3 + clamp(speed / 48, 0, 1) * .75) * (1 - blend) + 16 * blend;
    const eye = isV3() ? endlessHighwayPoint(course,progress-distance) : roadChunkSample(course.seed, progress-distance), look = isV3() ? endlessHighwayPoint(course,progress+24) : roadChunkSample(course.seed,progress+24);
    smoothing.setTarget('player-camera', {
      position: [eye.x + eye.nx * 1.2, eye.y + 5.8 + 3 * (1 - blend), eye.z + eye.nz * 1.2],
      lookPoint: [look.x, look.y + 2.8, look.z], fov: 60, mode: 'chase'
    });
  };

  const priorPost = postTickGameplay;
  let previousRoadPosition = null, lastStructureImpact = -Infinity, structureRun = null;
  postTickGameplay = function(surface, dt) {
    if (isModular() && !simulationFrozen() && currentScene() === 'driving') {
      if (structureRun !== runKey) { structureRun = runKey; previousRoadPosition = null; lastStructureImpact = -Infinity; }
      const truck = readTruck(), progress = isV3() ? endlessHighwayProgress(course,truck.position) : -truck.position.z, p = isV3() ? {...endlessHighwayPoint(course,progress),chunkId:roadChunkAt(course.seed,progress).id} : roadChunkSample(course.seed,progress);
      if(typeof arcadeRecoveryGrace!=="undefined"&&arcadeRecoveryGrace>0)previousRoadPosition=null;
      const terminalOpening = isV3() && !!course?.freightTerminal &&
        Number.isFinite(progress) && progress >= 0 && progress < 960;
      const contact = terminalOpening ? null :
        resolveRoadStructureContact(truck, previousRoadPosition, p);
      if (contact) {
        const { contacts, strength, ...resolved } = contact;
        engine.n.longHaulTruck.loadSnapshot({ ...engine.n.longHaulTruck.snapshot(), ...resolved });
        const now = readRun().rawTime;
        if (!(typeof arcadeRecoveryGrace!=="undefined"&&arcadeRecoveryGrace>0) && strength > 2 && now - lastStructureImpact > .7) {
          lastStructureImpact = now; spendTruckDamage(Math.min(12, 3 + strength * .25), 'road-structure');
          spendCargoDamage(2, 'road-structure'); resetArcadeCombo(contacts.includes('roof') ? 'ROOF CONTACT' : 'BARRIER CONTACT'); audio.hit();
          arcadeRecord('road-structure-contact', { contacts, strength, chunk: p.chunkId });
        }
      }
      previousRoadPosition = { ...readTruck().position };
    } else if (!isModular()) { previousRoadPosition = null; structureRun = null; }
    return priorPost(surface, dt);
  };
  const priorHorizon = realizeHorizonCell;
  realizeHorizonCell = function(patch) {
    priorHorizon(patch); if (!isModular() || isV3()) return;
    const geometry = horizonHosts.get(patch.cellId)?.group.userData.roadGeometry;
    if (!geometry) return;
    const positions = geometry.getAttribute('position'), profile = engine.n.longHaulWorldProfile.getState();
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), z = positions.getZ(i), p = roadChunkSample(course.seed, -z);
      positions.setY(i, p.y - horizonDrop(Math.hypot(x - patch.focus.x, z - patch.focus.z), profile) + 1.1);
    }
    positions.needsUpdate = true; geometry.computeBoundingSphere();
  };
  const baseText = render_game_to_text;
  window.render_game_to_text = () => {
    const value = JSON.parse(baseText());
    if (isModular()) {const progress=isV3()?endlessHighwayProgress(course,readTruck().position):-readTruck().position.z;value.road={generatorVersion:course.generatorVersion,feature:roadChunkAt(course.seed,progress),retainedFeatures:course.roadChunks.length,progress,terrainAware:isV3()};}
    return JSON.stringify(value);
  };
  // Read-only visual assembly used by the cinematic title/loading world.
  // The same bridge/tunnel/construction geometry is used by active road cells.
  window.LongHaulRoadPresentation = {
    decoratePreview(entry, patch) {
      for (const segment of patch.roads ?? []) structure(entry, segment, true);
    }
  };
  window.__longHaulRoadsReady = true;
})();
