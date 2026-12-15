// One opaque surface per 100 metres. The host owns bounds and retirement.
// Rocks extend below grade so that they key into even the steepest road cuts.
export function buildGrove(THREE,lot,seed,family,pointAt,elevation,clear){
  const positions=[],colors=[],indices=[],details=[];
  let state=seed>>>0;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const arid=family==='desert', prairie=family==='plains', maple=family==='east';
  const color=new THREE.Color();
  function stone(x,y,z,r,h,n,pigment,rings,tilt,oval){
    // Put low brush and small scree after the larger silhouettes. The
    // host can skip their triangles at distance without any reallocation.
    const faces=h<2.5&&r<2.6?details:indices;
    const offset=rand()*6.28;
    color.setHex(pigment);
    for(let j=0;j<rings.length;j++){
      const [rise,w,shade]=rings[j];
      for(let k=0;k<n;k++){
        const angle=offset+k*2*Math.PI/n,dx=Math.sin(angle),dz=Math.cos(angle);
        const radius=r*w*(.75+.41*rand()),l=shade*(.67+.58*rand());
        const v=positions.length/3,b=v+(k===n-1?1-n:1);
        positions.push(x+radius*dx+rise*tilt*r,y+rise*h+radius*(dx*.17+.21*rand()),z+radius*oval*dz);
        colors.push(color.r*l,color.g*l,color.b*l);
        if(j)faces.push(v-n,b-n,v,v,b-n,b);
        if(j===rings.length-1&&k>=2)faces.push(v-k,v-1,v);
      }
    }
  }
  const rock=[[-1,1.13,.34],[.24,1,.66],[.46,.93,.85],[.49,.77,.52],[.74,.86,.88],[.93,.62,1.13],[1,.44,1.44]];
  const branch=[[0,1,.59],[.43,.68,1],[1,.045,1.47]];
  const crown=[[-.55,.55,.4],[0,1,.83],[.73,.77,1.23],[1,.25,1.55]];
  for(const side of [-1,1]){
    // Break the banks into small fans of scrub and scree. Each clump
    // has its own ground sample so a steep cut never suspends a branch.
    for(let i=0;i<6;i++){
      const p=pointAt(lot*100+rand()*100),d=21+rand()*13;
      for(let j=0;j<4;j++){
        const x=p.x+side*Math.cos(p.heading)*d+rand()*7-3.5;
        const z=p.z-side*Math.sin(p.heading)*d+rand()*8-4;
        if(!clear(x,z,6.8))continue;
        const r=.37+rand()*1.63,y=elevation(x,z);
        const palette=arid?[0xc5843d,0x967344,0x796343]:[0x45542a,0x637f37,0x849634,0xad6329,0x365944];
        stone(x,y,z,r,r*(.35+rand()*.76),5,palette[Math.floor(rand()*palette.length)],crown,.19,1);
      }
    }
    const seam=rand(), forest=rand()>(prairie?.68:.18);
    for(let i=0;i<4;i++){
      const at=lot*100+i*25+rand()*19;
      const p=pointAt(at);
      const depth=26+rand()*26+(i%2)*rand()*77;
      const cx=p.x+side*Math.cos(p.heading)*depth,cz=p.z-side*Math.sin(p.heading)*depth;
      const shelf=rand()<(arid?.68:seam>.76?.55:.27);
      const size=(4.5+rand()*7)*(prairie?.53:1);
      const count=shelf?3+Math.floor(4*rand()):forest?8:3;
      for(let j=0;j<count;j++){
        const x=cx+(rand()-.5)*33,z=cz+(rand()-.5)*42;
        const r=size*(.35+.8*rand())*(shelf?1-j*.115:.37);
        if(!clear(x,z,9+r*1.8))continue;
        const y=elevation(x,z);
        if(shelf){
          const stoneColor=arid?[0xae5638,0xda8650,0x8f4131]:[0x665b59,0x80716a,0x958578,0x59626a];
          stone(x,y,z,r,r*(.7+seam*1.09),6,stoneColor[Math.floor(rand()*stoneColor.length)],rock,-side*.39,.89);
          stone(x+r*.64,y,z-r*.43,r*.62,r*.55,5,stoneColor[1],rock,.23,1);
          if(j%2===0)stone(x-r*.76,y,z,r*.49,r*.52,6,0x557535,crown,.21,.83);
        }else if(arid){
          stone(x,y,z,r,.8*r,5,0x9c983f,crown,0,.82);
        }else{
          const h=r*(3.1+rand()*2.1);
          stone(x,y,z,r*.107,h*.71,4,0x543124,[[-.29,1,.5],[1,.5,1]],0,1);
          if(maple&&rand()<.42){
            const leaf=[0xc8421c,0xef951a,0xad3619,0xdb651c][Math.floor(rand()*4)];
            stone(x,y+h*.49,z,r,h*.42,6,leaf,crown,.37,.93);
            stone(x-.78*r,y+h*.41,z,r*.84,h*.29,5,leaf,crown,-.17,.96);
            stone(x+.84*r,y+h*.45,z+.49*r,r*.83,h*.31,5,leaf,crown,.3,.81);
            stone(x,y+h*.31,z-.57*r,r*.86,h*.34,5,leaf,crown,-.4,.7);
            stone(x,y,z,r*.85,r*.55,5,0x536432,crown,-.16,1);
          }else{
            const needle=rand()<.5?0x23554b:0x37664c;
            stone(x,y+h*.13,z,r,h*.63,6,needle,branch,.09,1);
            stone(x,y+h*.42,z,r*.76,h*.58,6,needle,branch,.13,1);
          }
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.userData.distantCount=indices.length;
  geo.setIndex(indices.concat(details));geo.computeVertexNormals();geo.computeBoundingSphere();
  return geo;
}
