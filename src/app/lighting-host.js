/* Long Haul presentation lighting. Nexus owns time/weather state; this host
 * alone writes global Three light colors, intensity and sun direction.
 * The existing shadow scheduler only supplies a snapped camera-relative anchor. */
(() => {
  'use strict';
  const policy=globalThis.LongHaulToonStyle?.illumination;
  if(!policy)throw Error('Illustrated illumination policy is missing');
  const fill=worldRoot.children.find(node=>node.isDirectionalLight&&node!==sun);
  const mix=(a,b,t)=>a+(b-a)*t;
  const setColors=()=>{
    sun.color.set(policy.sunColor);
    hemi.color.set(policy.skyColor);
    hemi.groundColor.set(policy.groundColor);
    if(fill){fill.color.set(policy.fillColor);fill.castShadow=false;}
  };
  setColors();
  const tones=[
    [sun.color,policy.sunColor,0xc7d6e6],
    [hemi.color,policy.skyColor,0xbacde0],
    [hemi.groundColor,policy.groundColor,0x726f67],
    ...(fill?[[fill.color,policy.fillColor,0xb6c6d8]]:[])
  ].map(([target,clear,storm])=>({target,clear:new THREE.Color(clear),storm:new THREE.Color(storm)}));
  const sunGold=new THREE.Color(0xffcf92),skyBlue=new THREE.Color(0x95caff);
  tones[0].clear.lerp(sunGold,.71);
  tones[1].clear.lerp(skyBlue,.6);
  const prior=arcadeVisualFrame;
  let updates=0,weather=0;
  arcadeVisualFrame=function finalIlluminationFrame(now){
    prior(now); // Existing host chooses shadow candidates and its snapped anchor.
    const amount=clamp(arcadeWeatherAmount,0,1);
    if(amount!==weather||updates===0){
      weather=amount;
      for(const tone of tones)tone.target.copy(tone.clear).lerp(tone.storm,weather);

    }
    const base=policy.clear,rain=policy.rain;
    sun.intensity=mix(base.sun*1.19,rain.sun,weather);
    hemi.intensity=mix(base.hemisphere*.86,rain.hemisphere,weather);
    if(fill)fill.intensity=mix(base.fill,rain.fill,weather);
    const focus=(typeof worldPresentationActive==='function'?worldPresentationActive():currentScene()==='driving'&&course)
      ?window.__longHaulShadowFocus??(typeof worldObserver==='function'?worldObserver():readTruck()).position:null;
    const region=globalThis.LongHaulEnvironment;
    if(region){
      sun.intensity*=region.daylight*(.86+.18*region.settings['lighting.sun']);
      hemi.intensity*=(.28+.72*region.daylight)*(.85+.27*region.settings['lighting.sky']);
      if(fill)fill.intensity*=region.daylight*(.75+.5*region.settings['lighting.fill']);
    }
    if(focus){
      sun.position.set(focus.x-112,focus.y+165,focus.z-98);
      sun.target.position.set(focus.x,focus.y,focus.z);
      sun.target.updateMatrixWorld();
    }
    updates++;
  };
  window.LongHaulIllumination={getState:()=>({owner:'long-haul:lighting-host',
    updates,weather,sun:sun.intensity,hemisphere:hemi.intensity,
    fill:fill?.intensity??0,shadowFocus:window.__longHaulShadowFocus??null})};
})();
