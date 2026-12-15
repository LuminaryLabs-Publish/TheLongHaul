// Tileable heightfield. Red/green/blue pack ambient occlusion, roughness and
// metalness. Tangent normals use wrapped central differences at tile edges.
export function finishMaps(kind,n=128){
 if(!Number.isInteger(n)||n<8||n>512)throw RangeError('Unsupported map size');
 const pixels=n*n,h=new Float32Array(pixels),orm=new Uint8Array(pixels*4),normal=orm.slice(),albedo=orm.slice(),height=orm.slice();
 let seed=2351;
 const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const road=kind==='road',paint=kind==='paint',rubber=kind==='rubber',bark=kind==='bark',metal=kind==='metal';
 const leaf=kind==='leaf',stone=kind==='stone',wall=kind==='masonry',trim=kind==='brushed',sign=kind==='enamel';
 const wrap=(x,y)=>((y+n)%n)*n+(x+n)%n,byte=v=>Math.min(255,Math.max(0,Math.round(255*v)));
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const a=x/n*Math.PI*2,b=y/n*Math.PI*2,i=y*n+x,r=noise(),flake=paint&&r>.977;
   const seam=metal&&y%32===0,stud=metal&&Math.hypot(x%32-5,y%32-5)<1.7;
   const crack=road&&Math.abs(Math.sin(a+Math.sin(4*b)*.09+Math.sin(15*b)*.02+r*.055))<.021;
   const scratch=paint&&Math.abs(Math.sin(b*3+a*.07))<.025&&x<n*.44;
   const grain=road?.36:rubber?.14:bark?.21:stone?.16:wall?.085:leaf?.06:.035;
   const mortar=wall&&(y%16===0||(x+16*(Math.floor(y/16)%2))%32===0);
   const striation=stone?.11*Math.sin(a*3+b*5+1.5*Math.sin(a*2-b))+.07*Math.sin(9*a-6*b):0;
   const vein=leaf&&(Math.abs(Math.sin(a))<.059||Math.abs(Math.sin(b*5+Math.abs(Math.sin(a))*3))<.12);
   const brushed=trim?.05*(Math.sin(b*29)+.47*Math.sin(b*19+a)):0;
   const chip=sign&&r>.989;
   const patch=road&&Math.sin(a*2+Math.cos(b*3)*.2)+Math.cos(b*3) >1.57;
   const groove=rubber&&Math.cos(12*a+Math.sin(3*b))>.72;
   const grime=road?.1*(1+Math.sin(2*a+Math.sin(b))):.036*(1+Math.cos(3*a+b));
   const depth=crack?.29:groove?.21:scratch?.085:mortar?.12:chip?.19:0;
   h[i]=.4+striation+brushed+(vein?.08:0)+(patch?.04:0)+r*grain*(patch?.4:1)-depth+(seam?.12:stud?.23:flake?.035:0)+(bark?.21*Math.sin(9*a+Math.sin(b)):0);
   const shade=byte(.98-grime-depth+(r-.5)*grain+(flake?.2:0)+striation*.6+brushed+(vein?.065:0)-(patch?.14:0));
   albedo.set([shade,shade,Math.max(0,shade-(paint?3:0)),255],i*4);
   orm.set([byte(.99-depth*.7-grime*.6),byte(.83+r*.17-(patch?.23:0)+brushed-(flake?.44:0)-(road?.09*Math.cos(a+b):0)),byte(flake?1:paint?.63:.95),255],i*4);
   const d=byte(h[i]);height.set([d,d,d,255],i*4);
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const dx=(h[wrap(x-1,y)]-h[wrap(x+1,y)])*2.2,dy=(h[wrap(x,y-1)]-h[wrap(x,y+1)])*2.2;
   const inv=.5/Math.hypot(dx,dy,1);
   normal.set([byte(.5+dx*inv),byte(.5+dy*inv),byte(.5+inv),255],wrap(x,y)*4);
 }
 return {orm,normal,albedo,height};
}
export function skyRadiance(width=128){
 const height=width/2,data=new Float32Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const u=x/width,v=y/height,t=Math.max(0,v-.5)*2;
   const sun=10*Math.exp(-2500*((u-.36)**2+(v-.68)**2));
   const low=v<.5?.19:.98;
   data.set([low*(1.23-t*.86)+sun,low*(1.34-t*.58)+sun*.92,low*(1.48-t*.23)+sun*.74,1],4*(y*width+x));
 }
 return {data,width,height};
}
