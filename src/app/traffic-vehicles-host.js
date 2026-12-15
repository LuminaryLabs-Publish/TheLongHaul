/* Product-owned traffic presentation. Loaded AFTER illustrated materials and
 * the road host. Never replaces the traffic controller, its collision classes,
 * velocities, near-miss identities, route generation, or NexusEngine state. */
(() => {
  const initial = {source:TRAFFIC_FLEET_SOURCE.id,status:'unavailable',pool:0,degraded:[]};
  const report = window.LongHaulTrafficArt = {getState:()=>({...initial})};
  try {
    const factory=createTrafficVehicleFactory({THREE,materials});factory.prewarm();
    const oldUpdate=arcadeTrafficUpdate;
    const slots=[];
    for(let i=0;i<arcadeVehicles.length;i++){
      const vehicle=arcadeVehicles[i],legacy=vehicle.group;
      const root=new THREE.Group();root.name=`LH_TrafficPool_${i}`;root.visible=false;
      legacy.removeFromParent();arcadeTrafficRoot.add(root);vehicle.group=root;
      slots.push({vehicle,root,legacy,visuals:new Map(),selected:null,lastId:null});
    }
    function select(slot,id){
      if(slot.selected==='legacy')return null;
      if(slot.selected===id)return slot.visuals.get(id);
      let visual=slot.visuals.get(id);
      if(!visual){visual=factory.createVehicle(id);visual.root.visible=false;
        slot.root.add(visual.root);slot.visuals.set(id,visual)}
      if(slot.selected)slot.visuals.get(slot.selected).root.visible=false;
      visual.root.visible=true;slot.selected=id;return visual;
    }
    // Swap the batched silhouette for disjoint panels only on first contact.
    // All clones using shared template geometry stay read-only until dented.
    const damaged=new Map();
    function installDamage(v,slot,active){
      const owned=[],loose=[];
      v.restoreBody=()=>{
        for(const g of owned)g.dispose();
        for(const p of loose)p.removeFromParent();
        active.root.visible=true;
        active.reset();
        damaged.delete(v);v.crumple=v.restoreBody=null;
      };
      v.comicBreakup=()=>loose.length?loose.filter(p=>p.visible).map(p=>p.clone(true)):factory.createBreakup(slot.selected);
      v.crumple=event=>{
        if(!event?.point||event.closingSpeed<2)return;
        if(!damaged.has(v)){
          damaged.set(v,true);
          active.root.visible=false;
          loose.push(...factory.createBreakup(slot.selected));
          for(const part of loose)slot.root.add(part);
        }
        const contact=slot.root.worldToLocal(new THREE.Vector3().copy(event.point));
        const force=Math.min(1,event.closingSpeed/29),pieces=[];
        const side=contact.x<0?'left':'right';
        const front=contact.z>v.collider.length*.22;
        for(const part of loose){
          if(!part.visible)continue;
          const wheel=part.name.includes('_wheel_'),near=part.position.distanceTo(contact);
          const glass=part.name.endsWith('glass');
          const shed=glass?force>.78:wheel?near<1.9:part.name.endsWith('door-'+side)?Math.abs(contact.x)>.65&&Math.abs(contact.z)<v.collider.length*.38:
            front?part.name.endsWith('hood')||part.name.endsWith('bumper'):contact.z< -1.6&&part.name.endsWith('rear');
          if(force>.59&&shed){
            pieces.push(part.clone(true));part.visible=false;
            continue;
          }
          if(wheel)continue;
          for(const mesh of part.children){
            const geo=mesh.geometry;if(!geo?.clone)continue;
            const pos=geo.getAttribute('position'),pt=new THREE.Vector3(),origin=contact.clone().sub(part.position);
            let copy=null;
            for(let i=0;i<pos.count;i++){
              pt.fromBufferAttribute(pos,i);
              const weight=Math.max(0,1-pt.distanceTo(origin)/2.25);
              if(!weight)continue;
              if(!copy){copy=geo.clone();owned.push(copy);mesh.geometry=copy;}
              const d=weight*weight*force*.42;
              copy.attributes.position.setXYZ(i,pt.x-d*contact.x*.54,pt.y-d*.3,pt.z-d*Math.sign(contact.z));
            }
            if(copy){copy.computeVertexNormals();copy.computeBoundingSphere()}
          }
        }
        // A deformed corner folds up relative to the supported frame.
        const failed=loose.find(part=>part.visible&&part.name.includes('_wheel_')&&part.position.distanceTo(contact)<2.1);
        if(failed){
          const rise=Math.min(.21,force*.24);
          failed.position.y=Math.min(active.profile.wheelRadius+.23,failed.position.y+rise);
          failed.rotation.z=Math.sign(failed.position.x)*force*.31;
        }
        if(force>.6&&['box','van','pickup','semi'].includes(slot.selected)&&!v.spilled){
          v.spilled=true;
          for(let i=0;i<3;i++){
            const parcel=new THREE.Mesh(parcelBox??=new THREE.BoxGeometry(.66,.51,.62),materials.truckRed);parcel.position.set(i-1,2,-1);pieces.push(parcel);
          }
        }
        if(pieces.length)spawnComicBreakup(v,event,{x:v.comicFlight.vx,z:v.comicFlight.vz},pieces);
        debrisPuff(event.point,0);
      };
      v.spilled=false;
    }
    let parcelBox;
    arcadeTrafficUpdate=function updateAuthoredTraffic(dt){
      const outcome=oldUpdate(dt);
      if(!arcadeTrafficRoot.visible || simulationFrozen())return outcome;
      const truck=readTruck();
      for(let i=0;i<slots.length;i++){
        const slot=slots[i],v=slot.vehicle;
        if(!v.active||!slot.root.visible)continue;
        if(v.id!==slot.lastId){
          const serial=Number(String(v.id??'').split(':').pop())||0;
          const climate=globalThis.LongHaulEnvironment;
          const profile=v.profileId??(climate&&v.kind===2?
            (hashText(String(v.id)+':fleet')/4294967296<climate.settings['traffic.van']?'van':'pickup'):
            trafficVariantForClass(v.kind,i,serial));
          try{select(slot,profile)}catch(error){
            if(slot.selected)slot.visuals.get(slot.selected)?.root.removeFromParent();
            slot.legacy.visible=true;slot.root.add(slot.legacy);slot.selected='legacy';
            initial.status='degraded';initial.degraded.push({slot:i,reason:String(error)});
            console.warn('Traffic variant failed; restoring this slot to its original model.',error);
          }
          slot.lastId=v.id;
        }
        const active=slot.visuals.get(slot.selected);
        if(!active)continue;
        const distance=Math.hypot(v.group.position.x-truck.position.x,v.group.position.z-truck.position.z);
        if(!v.restoreBody)installDamage(v,slot,active);
        if(damaged.has(v))continue;
        active.pivot.rotation.y=v.articulation?.swing||0;
        active.setDistance(distance);
        active.spin(dt,v.speed,v.turn||0,globalThis.performance?.now?.()/1000||0,v.wheels,globalThis.LongHaulEnvironment?.daylight??1);
        if(v.comicFlight && v.comicFlight.power>.3){
          for(const wheel of active.rotors)if(wheel.position.z>0)wheel.position.y-=dt*.12;
        }
      }
      return outcome;
    };
    initial.status='authored';initial.pool=slots.length;initial.variants=TRAFFIC_FLEET_SOURCE.vehicleIds;
    initial.geometry=factory.stats();
    report.getState=()=>({...initial,active:slots.filter(s=>s.vehicle.active&&s.vehicle.group.visible)
      .map(s=>({slot:slots.indexOf(s),type:s.selected,lod:s.visuals.get(s.selected)?.lod??'none'}))});
  }catch(error){
    initial.status='fallback';initial.reason=String(error);
    console.warn('Traffic art assembly failed; original road vehicles remain.',error);
  }
})();