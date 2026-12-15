/* Shared surface lighting for the actual Three.js r165 host. Nexus owns game
 * state; this adapter owns GPU materials. No provider or engine substitution. */
(() => {
  'use strict';
  const style=globalThis.LongHaulToonStyle;
  if(!style)throw Error('Long Haul toon style must load before the surface adapter');
  const state={enabled:true,style:style.id,bands:4,levels:[...style.levels],thresholds:[...style.thresholds],
    materials:0,frames:0,skipped:0,errors:0,visible:{}};
  window.LongHaulCelShading={getState:()=>({...state,visible:{...state.visible},levels:[...state.levels],thresholds:[...state.thresholds]})};
  const patched=new WeakSet(),skipped=new WeakSet();
  const direction=new THREE.Vector3(),viewSun=new THREE.Vector3(.4,.7,.5);
  const sunUniform={value:viewSun};
  const supported=m=>m&&(m.isMeshStandardMaterial||m.isMeshPhysicalMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial||m.isMeshToonMaterial);
  const shared={uLHRoad:{value:new THREE.Vector4(1,1,1,1)},uLHSeason:{value:new THREE.Vector3(1,1,1)},uLHClimate:{value:new THREE.Vector4(1,0,.3,0)},uLHWeather:{value:0},uLHCastShade:{value:style.illumination.shadowedSunFactor},
    uLHLevels:{value:new THREE.Vector4(...style.levels)},uLHThresholds:{value:new THREE.Vector3(...style.thresholds)},
    uLHSoftness:{value:style.softness},uLHShadow:{value:new THREE.Vector3(...style.shadowTint)},
    uLHMid:{value:new THREE.Vector3(...style.midTint)},uLHHighlight:{value:new THREE.Vector3(...style.highlightTint)}};
  // Continuous world coordinates keep the grain fixed as tiles are rebuilt.
  const groundNoise=`
    float lhHash(vec2 cell){
      vec3 p=fract(cell.xyx*vec3(.1031,.1030,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    float lhNoise(vec2 point){
      vec2 i=floor(point),f=fract(point);
      f=f*f*(3.0-2.0*f);
      return mix(mix(lhHash(i),lhHash(i+vec2(1,0)),f.x),
                 mix(lhHash(i+vec2(0,1)),lhHash(i+vec2(1,1)),f.x),f.y)-.5;
    }`;
  const detail={};
  if(typeof document!=='undefined'&&document.currentScript?.src){
    const base=new URL('../../assets/surfaces/',document.currentScript.src);
    for(const [kind,file] of [['road','asphalt.png'],['terrain','grass.png']]){
      const ready={value:0};
      const map=new THREE.TextureLoader().load(new URL(file,base).href,()=>{ready.value=1});
      map.wrapS=map.wrapT=THREE.RepeatWrapping;
      map.anisotropy=4;
      detail[kind]={uLHGrain:{value:map},uLHReady:ready};
    }
  }
  const groundFinish={
    terrain:`
      float meadow=lhNoise(lhXZ*.039+lhNoise(lhXZ*.12)*.38);
      float tuft=lhNoise(lhXZ*.61)*(1.0-smoothstep(.4,2.5,lhPixel));
      vec3 cover=texture2D(uLHGrain,lhXZ/13.+.12*meadow).rgb-.5;
      cover+=.63*(texture2D(uLHGrain,mat2(.84,.54,-.54,.84)*lhXZ/29.).gbr-.5);
      float mixField=lhNoise(lhXZ*.011+meadow*.36);
      float bank=1.-abs((normal*mat3(viewMatrix)).y);
      float strata=sin((cameraPosition-vViewPosition*mat3(viewMatrix)).y*.75+meadow*4.);
      lhBody*=1.+.13*strata*smoothstep(.1,.6,bank)*(1.-smoothstep(.3,2.,lhPixel));
      float soil=smoothstep(.18,.52,bank+meadow*.24+mixField*.36);
      vec3 pasture=mix(vec3(.65,.88,.68),vec3(1.41,1.18,.69),smoothstep(-.32,.28,mixField+meadow*.5));
      lhBody=mix(lhBody*uLHSeason,vec3(.78,.84,.9),uLHClimate.y);
      // Deep green understory shifts toward slate and ochre at exposed cuts.
      vec3 shale=mix(vec3(.097,.113,.136),vec3(.34,.236,.159),clamp(.46+.29*strata+meadow,0.,1.));
      float cliff=smoothstep(.07,.32,bank+meadow*.09);
      vec3 forestFloor=mix(vec3(.26,.48,.52),vec3(.92,.71,.43),smoothstep(-.3,.35,mixField+meadow*.51));
      lhBody*=mix(pasture*forestFloor,vec3(.9,.69,.53),soil);
      lhBody=mix(lhBody,shale*lhBand*lhShadowFactor,cliff);
      lhBody*=max(.32,1.+.27*tuft+.24*meadow+dot(cover,vec3(.91,.51,-.18))*uLHReady);`,
    road:`
      float aggregate=lhNoise(lhXZ*6.0)*(1.0-smoothstep(.04,.2,lhPixel));
      vec3 detailSample=texture2D(uLHGrain,lhXZ/8.).rgb-.5;
      detailSample+=.65*(texture2D(uLHGrain,mat2(.8,.6,-.6,.8)*lhXZ/19.).rgb-.5);
      float wear=dot(detailSample,vec3(.87,.32,-.17))*uLHReady;
      float across=abs(vLHPaving.x-.5)*2.;
      float edge=smoothstep(.85,.998,across);
      float tracks=sin(across*31.416);
      float dry=1.-uLHWeather*.6;
      // Painted edge ticks stay attached to the arc-length UVs; attenuate the
      // pattern before it reaches subpixel frequency.
      float roadPhase=vLHPaving.y*4.;
      float tooth=(1.-smoothstep(.07,.21,abs(fract(roadPhase)-.5)))*(1.-smoothstep(.12,.48,fwidth(roadPhase)));
      float rumble=smoothstep(.918,.932,across)*(1.-smoothstep(.967,.981,across));
      float verge=smoothstep(.979,.985,across);
      float skyBreak=lhNoise(lhXZ*.016+lhNoise(lhXZ*.09)*.06);
      lhBody*=vec3(.89,.99,1.11)*mix(.63,1.16,smoothstep(-.23,.15,skyBreak));
      lhBody=mix(lhBody,vec3(.91,.47,.094)*lhShadowFactor,(.74*rumble*tooth+.86*verge)*clamp(.89+wear*.42,.45,1.));
      lhBody*=max(.48,1.+.19*lhNoise(lhXZ*.27)+.23*uLHRoad.x*aggregate+wear*(.55+1.45*uLHClimate.z)-.09*uLHRoad.y*tracks*tracks);
      lhBody+=vec3(.034,.024,.014)*edge*dry*uLHRoad.z*(1.+wear);
      // Wet aggregate breaks up both sky reflections and the solar streak.
      vec3 wetEye=normalize(vViewPosition);
      float sky=pow(1.-clamp(dot(normal,wetEye),0.,1.),4.);
      float streak=pow(max(0.,dot(reflect(-wetEye,normal),normalize(uLHFourBandSun))),32.);
      float film=uLHWeather*smoothstep(-.45,.48,wear+.35*tracks*tracks+.21);
      lhBody*=1.-.19*uLHWeather*uLHRoad.w;
      lhBody+=film*(vec3(.19,.26,.33)*sky+vec3(.68,.52,.31)*streak*lhShadowFactor);
      lhBody=mix(lhBody,vec3(.64,.7,.74),uLHClimate.y*.36);
      lhBody+=uLHClimate.w*vec3(.14,.068,.022)*pow(max(0.,cos(lhXZ.y*.09817477)),8.)*smoothstep(.2,.94,across);`
  };
  // Weathered ledges and broken leaf masses share a single draw per lot.
  groundFinish.grove=`
    vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec2 st=world.xz+world.y*vec2(.41,.83);
    float grain=lhNoise(st*1.74);
    float chips=lhNoise(st*.35+grain*.26);
    float crack=fract(world.y*.47+lhXZ.x*.071+chips*.43+grain*.14);
    float veins=smoothstep(.04,.17,crack)*(1.-smoothstep(.23,.87,lhPixel));
    float leaves=step(.035,max(lhPigment.g-lhPigment.r,lhPigment.r-lhPigment.b-.19));
    float mottled=step(.08,grain+chips*.73)*.51+grain*.41+chips*.7;
    lhBody*=mix(.67+.29*veins+chips*.64+grain*.19,.81+mottled,leaves);
    lhBody+=vec3(.098,.067,.029)*smoothstep(.25,.5,chips+grain*.37)*lhFacing;
    lhBody=mix(lhBody,vec3(.68,.77,.87),uLHClimate.y*lhFacing);`;
  function role(m){return m.userData?.lhCelKind||(m.alphaTest>0?'foliage':m.metalness>.4?'metal':'structure');}
  function eligible(m,obj){
    const policy=style.roles[role(m)]??style.roles.structure;
    return supported(m)&&!m.userData?.noCelShading&&!obj?.userData?.noCelShading&&!m.wireframe&&
      m.blending===THREE.NormalBlending&&
      ((!m.transparent&&m.opacity>=1&&m.depthWrite!==false)||policy.blend===true);
  }
  function apply(m,obj){
    if(!m)return;
    const kind=role(m),policy=style.roles[kind]??style.roles.structure;
    if(!eligible(m,obj)){
      if(!skipped.has(m)){skipped.add(m);state.skipped++;}
      const exclusion=m.isShaderMaterial?'atmosphere/custom':m.transparent?'transparent/effect':'unlit/sign';
      state.visible[exclusion]=(state.visible[exclusion]??0)+1;return;
    }
    state.visible[kind]=(state.visible[kind]??0)+1;
    if(patched.has(m))return;
    const finish=groundFinish[kind];
    const previous=m.onBeforeCompile;
    m.onBeforeCompile=function sharedToonLighting(shader,context){
      previous?.call(this,shader,context);
      if(finish){
        Object.assign(shader.uniforms,detail[kind]??{uLHGrain:{value:null},uLHReady:{value:0}});
        shader.fragmentShader='uniform sampler2D uLHGrain; uniform float uLHReady;\n'+shader.fragmentShader;
        if(kind==='road'){
          shader.vertexShader='varying vec2 vLHPaving;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vLHPaving=uv;');
          shader.fragmentShader='varying vec2 vLHPaving;\n'+shader.fragmentShader;
        }
      }
      if(!shader.fragmentShader.includes('#include <normal_fragment_begin>')||!shader.fragmentShader.includes('#include <opaque_fragment>')){
        state.errors++;throw Error(`Unsupported toon shader chunks: ${this.type}`);
      }
      Object.assign(shader.uniforms,shared,{uLHFourBandSun:sunUniform,
        uLHShadeFloor:{value:policy.shadeFloor??.48},uLHBandBias:{value:policy.bias},
        uLHSpecular:{value:policy.specular},uLHRim:{value:policy.rim}});
      // Toon assets retain their maps/instances but don't quantize light twice.
      shader.fragmentShader=shader.fragmentShader.replace('#include <gradientmap_pars_fragment>',
        'vec3 getGradientIrradiance(vec3 normal,vec3 lightDirection){return vec3(max(0.0,dot(normal,lightDirection)));}');
      // Intercept the existing directional shadow sample (no extra PCF lookup).
      // All other standard Three lighting and material chunks are preserved.
      const lightChunk=THREE.ShaderChunk.lights_fragment_begin;
      const sourceShadow='directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
      if(!lightChunk.includes(sourceShadow))throw Error('Three directional shadow source changed');
      const trackedShadow=`float lhVisible = ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
        directLight.color *= lhVisible;
        lhCastVisibility=min(lhCastVisibility,lhVisible);`;
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',
        'float lhCastVisibility=1.0;\n'+lightChunk.replace(sourceShadow,trackedShadow));
      shader.fragmentShader=`${finish?groundNoise:""}\nuniform vec3 uLHFourBandSun,uLHThresholds,uLHShadow,uLHMid,uLHHighlight;
        uniform vec4 uLHLevels;
        uniform vec4 uLHRoad; uniform vec3 uLHSeason; uniform vec4 uLHClimate; uniform float uLHBandBias,uLHSoftness,uLHSpecular,uLHRim,uLHShadeFloor,uLHCastShade,uLHWeather;\n`+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 lhPigment=clamp(diffuseColor.rgb,0.0,1.0);
        vec3 lhLumaWeights=vec3(.2126,.7152,.0722);
        float lhPigmentLuma=dot(lhPigment,lhLumaWeights);
        vec3 lhDiffuse=max(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,vec3(0.0));
        float lhDiffuseWeight=1.0;
        #ifdef STANDARD
          lhDiffuseWeight=max(.04,1.0-metalnessFactor);
        #endif
        float lhEngineLight=dot(lhDiffuse,lhLumaWeights)/max(.001,lhPigmentLuma*lhDiffuseWeight);
        // Fully metallic surfaces derive illumination from their real reflected
        // specular light, including shadows; never from an unshadowed fake sun.
        #ifdef STANDARD
          lhEngineLight=mix(lhEngineLight,dot(reflectedLight.directSpecular+reflectedLight.indirectSpecular,lhLumaWeights)/max(.02,lhPigmentLuma),smoothstep(.85,1.0,metalnessFactor));
        #endif
        // Form shading remains readable even when the sun is behind the face.
        // A true caster is darkened independently by lhCastVisibility.
        float lhFacing=max(dot(normal,normalize(uLHFourBandSun)),0.0);
        float lhForm=clamp(max(uLHShadeFloor,.60+.40*lhFacing)+uLHBandBias,0.0,1.0);
        // Let the real light field soften the bands without losing the
        // illustrated silhouette or applying cast visibility twice.
        float lhResponse=smoothstep(.12,1.05,lhEngineLight);
        float lhLight=clamp(lhForm+.16*(lhResponse-.5)-.04*uLHWeather,0.,1.);
        float lhWidth=max(uLHSoftness,min(.04,fwidth(lhLight)));
        vec3 lhSteps=smoothstep(uLHThresholds-vec3(lhWidth),uLHThresholds+vec3(lhWidth),vec3(lhLight));
        float lhBand=uLHLevels.x+dot(lhSteps,uLHLevels.yzw-uLHLevels.xyz);
        vec3 lhTint=mix(uLHShadow,uLHMid,lhSteps.x);
        lhTint=mix(lhTint,vec3(1.0),lhSteps.y);
        lhTint=mix(lhTint,uLHHighlight,lhSteps.z);
        vec3 lhToon=lhPigment*lhBand;
        float lhShadowFactor=mix(uLHCastShade,1.0,clamp(lhCastVisibility,0.0,1.0));
        vec3 lhReflected=max(reflectedLight.directSpecular+reflectedLight.indirectSpecular,vec3(0.0));
        float lhSpecLuma=dot(lhReflected,lhLumaWeights);
        vec3 lhSpecular=lhReflected/max(1.0,max(lhReflected.r,max(lhReflected.g,lhReflected.b)));
        lhSpecular*=uLHSpecular*smoothstep(.025,.075,lhSpecLuma);
        float lhRim=pow(1.0-clamp(abs(dot(normal,normalize(vViewPosition))),0.0,1.0),3.0);
        lhRim*=uLHRim*lhShadowFactor*smoothstep(.0,.7,dot(normal,uLHFourBandSun));
        // Reflected diffuse and specular terms already include Three shadows.
        vec3 lhBody=mix(lhToon*lhTint*lhShadowFactor,lhDiffuse,.18);
        ${finish?`
          vec2 lhXZ=(cameraPosition-vViewPosition*mat3(viewMatrix)).xz;
          float lhPixel=length(fwidth(lhXZ));
          ${finish}`:""}
        float sunlight=lhFacing*lhShadowFactor;
        lhBody*=mix(vec3(.73,.85,1.1),vec3(1.23,1.055,.83),sunlight)*(1.-uLHWeather*.18);
        lhBody*=mix(vec3(.06,.115,.22),vec3(1.),uLHClimate.x);
        outgoingLight=max(lhBody+lhSpecular+lhPigment*lhRim,vec3(0.0))+totalEmissiveRadiance;
        #include <opaque_fragment>`);
    };
    const priorKey=m.customProgramCacheKey?.bind(m);
    m.customProgramCacheKey=()=>`${priorKey?priorKey():''}|lit3|${style.id}|${kind}`;
    m.needsUpdate=true;patched.add(m);state.materials++;
  }
  const previousRender=renderer.render.bind(renderer);
  renderer.render=function renderToonWorld(renderScene,renderCamera){
    if(renderScene===scene&&renderCamera===camera){
      state.visible={};
      // Includes scene-level traffic, pickups and pooled debris, not only cells.
      scene.traverseVisible(obj=>{
        if(!obj.isMesh)return;
        if(Array.isArray(obj.material))for(const m of obj.material)apply(m,obj);
        else apply(obj.material,obj);
      });
      camera.updateMatrixWorld();direction.copy(sun.position).sub(sun.target.position).normalize();
      viewSun.copy(direction).transformDirection(camera.matrixWorldInverse);
      shared.uLHWeather.value=Math.max(0,Math.min(1,typeof arcadeWeatherAmount==='number'?arcadeWeatherAmount:0));
      const env=globalThis.LongHaulEnvironment;
      if(env)shared.uLHSeason.value.fromArray(env.seasonTint);
      else shared.uLHSeason.value.set(1,1,1);
      if(env){
        const s=env.settings;
        shared.uLHRoad.value.set(.56+s['roads.aggregate']+.28*s['roads.gravel'],
          .55+.66*s['roads.grooves']+.22*s['roads.stains'],
          .45+.7*s['roads.dust']+.43*s['roads.shoulder'],.5+s['roads.reflectivity']);
        const damage=.5*env.wear+.2*s['roads.cracks']+.15*s['roads.tar']+.15*s['roads.age'];
        shared.uLHClimate.value.set(env.daylight*(.9+.2*s['lighting.exposure']),env.snow,damage,
          (1-env.daylight)*s['infrastructure.lamp']*(.6+env.dev)*s['lighting.lampIntensity']);
        if(env.precipitationOverride||env.wet>0)shared.uLHWeather.value=env.wet;
      }else {shared.uLHClimate.value.set(1,0,.3,0);shared.uLHRoad.value.set(1,1,1,1);}
      state.frames++;
    }
    return previousRender(renderScene,renderCamera);
  };
})();
