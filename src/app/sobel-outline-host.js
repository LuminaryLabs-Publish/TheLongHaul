/* TLH world ink. One post-process over the existing Three.js scene + camera.
 * Source render keeps all authored toon materials; Sobel detects geometric
 * depth edges, including truck, traffic, terrain and architecture.
 * The DOM HUD remains crisp and untouched. No second gameplay renderer/loop. */
(() => {
  const inkStyle=globalThis.LongHaulToonStyle.outline;
  const status={enabled:false,mode:'depth-only-illustrated',width:0,height:0,draws:0,fallback:null};
  window.LongHaulOutlines={getState:()=>({...status})};
  if(!renderer?.setRenderTarget||!THREE?.DepthTexture||!THREE?.WebGLRenderTarget){
    status.fallback='Render target or depth textures unsupported';return;
  }
  const bufferSize=new THREE.Vector2();
  const sourceRender=renderer.render.bind(renderer);
  const originalTarget=()=>renderer.getRenderTarget?.()??null;
  let target=null,pass=null,quad=null,passCamera=null,failed=false,running=false;
  try {
    target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false});
    target.texture.name='LH_SobelColor';target.texture.colorSpace=THREE.SRGBColorSpace;
    target.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
    target.depthTexture.format=THREE.DepthFormat;
    target.depthTexture.name='LH_SobelDepth';
    const uniforms={
      tColor:{value:target.texture},tDepth:{value:target.depthTexture},
      texel:{value:new THREE.Vector2(1,1)},strength:{value:inkStyle.strength},
      depthGain:{value:inkStyle.depthGain},
      inkColor:{value:new THREE.Vector3(...inkStyle.color)},
      wetness:{value:0},planarMap:{value:null},usePlane:{value:0},projectionScale:{value:new THREE.Vector2(1,1)},
      cameraNear:{value:camera.near},cameraFar:{value:camera.far}
    };
    pass=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,transparent:false,
      uniforms,
      vertexShader:`varying vec2 uvScreen;
        void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.0,1.0);}`,
      fragmentShader:`uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform vec2 texel;
        uniform vec3 inkColor;
        uniform float strength,depthGain,cameraNear,cameraFar,wetness,usePlane;
        uniform vec2 projectionScale;
        uniform sampler2D planarMap;
        varying vec2 uvScreen;
        float viewDepth(vec2 uv){
          float raw=texture2D(tDepth,uv).x;
          float z=raw*2.0-1.0;
          return (2.0*cameraNear*cameraFar)/(cameraFar+cameraNear-z*(cameraFar-cameraNear));
        }
        void main(){
          vec2 p=texel;
          float center=viewDepth(uvScreen);
          float denom=max(1.0,center);
          float da=viewDepth(uvScreen+vec2(-p.x,-p.y))/denom;
          float db=viewDepth(uvScreen+vec2(0.,-p.y))/denom;
          float dc=viewDepth(uvScreen+vec2(p.x,-p.y))/denom;
          float dd=viewDepth(uvScreen+vec2(-p.x,0.))/denom;
          float df=viewDepth(uvScreen+vec2(p.x,0.))/denom;
          float dg=viewDepth(uvScreen+vec2(-p.x,p.y))/denom;
          float dh=viewDepth(uvScreen+vec2(0.,p.y))/denom;
          float di=viewDepth(uvScreen+vec2(p.x,p.y))/denom;
          float depthEdge=length(vec2(-da+dc-2.0*dd+2.0*df-dg+di,
            -da-2.0*db-dc+dg+2.0*dh+di))*depthGain;
          // Only depth-writing surfaces create ink. Fade small distant foliage.
          float shapeInk=smoothstep(.32,1.05,depthEdge);
          shapeInk*=1.0-.7*smoothstep(120.0,520.0,center);
          float distanceFade=1.0-.42*smoothstep(240.0,780.0,center);
          float edge=shapeInk*distanceFade;
          vec3 base=texture2D(tColor,uvScreen).rgb;
          // Reconstruct a view-space surface from the existing depth buffer.
          // Ray misses keep the underlying image-based specular contribution.
          vec3 v=vec3((uvScreen*2.-1.)/projectionScale,-1.)*center;
          vec3 normal=normalize(cross(dFdx(v),dFdy(v)));
          if(wetness>.02 && uvScreen.y<.57 && center<94. && normal.y>.46){
            vec3 dir=reflect(normalize(v),normal);
            vec3 samplePosition=v+normal*.12;
            vec3 reflected=base;
            float confidence=0.;
            for(int i=0;i<14;i++){
              float stepSize=.28+float(i)*.28;
              samplePosition+=dir*stepSize;
              if(samplePosition.z>-.1)break;
              vec2 point=.5-.5*projectionScale*samplePosition.xy/samplePosition.z;
              if(any(lessThan(point,vec2(.015)))||any(greaterThan(point,vec2(.985))))break;
              float hit=-samplePosition.z-viewDepth(point);
              if(hit>0.&&hit<stepSize*.9){
                reflected=texture2D(tColor,point).rgb;confidence=.72;break;
              }
            }
            if(confidence==0.&&usePlane>.5){
              reflected=texture2D(planarMap,vec2(uvScreen.x,1.-uvScreen.y)).rgb;confidence=.36;
            }
            float fresnel=.16+.84*pow(1.-clamp(dot(normalize(-v),normal),0.,1.),4.);
            base=mix(base,reflected,confidence*wetness*fresnel);
          }
          vec3 ink=inkColor;
          gl_FragColor=vec4(mix(base,ink,edge*strength),1.0);
          #include <colorspace_fragment>
        }`
    });
    quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),pass);
    quad.frustumCulled=false;
    const passScene=new THREE.Scene();passScene.add(quad);
    passCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    status.enabled=true;
    renderer.render=function renderOutlinedWorld(renderScene,renderCamera){
      if(failed||running||renderScene!==scene||renderCamera!==camera||(typeof settings!=="undefined"&&settings.reducedEffects))
        return sourceRender(renderScene,renderCamera);
      const prior=originalTarget();running=true;
      try {
        renderer.getDrawingBufferSize(bufferSize);
        const w=Math.max(1,Math.floor(bufferSize.x)),h=Math.max(1,Math.floor(bufferSize.y));
        if(w!==status.width||h!==status.height){
          target.setSize(w,h);status.width=w;status.height=h;
          uniforms.texel.value.set(inkStyle.pixels/w,inkStyle.pixels/h);
        }
        uniforms.cameraNear.value=camera.near;uniforms.cameraFar.value=camera.far;
        const wet=globalThis.RoadPaint?.wet()||0;
        uniforms.wetness.value=wet;
        uniforms.planarMap.value=globalThis.RoadPaint?.plane()||null;
        uniforms.usePlane.value=uniforms.planarMap.value?1:0;
        if(wet>0)uniforms.projectionScale.value.set(camera.projectionMatrix.elements[0],camera.projectionMatrix.elements[5]);
        // Never leave the world renderer pointing at the offscreen buffer.
        renderer.setRenderTarget(target);
        sourceRender(renderScene,renderCamera);
        renderer.setRenderTarget(prior);
        sourceRender(passScene,passCamera);
        status.draws++;
      } catch(error){
        failed=true;status.enabled=false;status.fallback=String(error);
        renderer.setRenderTarget(prior);
        console.warn('Sobel postprocess unavailable; restored ordinary game rendering',error);
        return sourceRender(renderScene,renderCamera);
      } finally {running=false;}
    };
  }catch(error){
    status.fallback=String(error);
    target?.dispose();pass?.dispose();quad?.geometry?.dispose();
    console.warn('Sobel postprocess failed to initialize',error);
  }
})();
