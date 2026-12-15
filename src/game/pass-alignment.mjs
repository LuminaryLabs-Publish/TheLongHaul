// Version the alignment in the seed. Old V3 saves keep their precise coordinates.
// Integrate a heading field in metres of arc length, so a bend doesn't shorten
// a freight deadline. Each switchback returns to the same cross-track offset.
import {hashText} from './shared.mjs';
import {roadV3NaturalHeight} from './landscape-style.mjs';
export const mountainRun=seed=>seed.startsWith('haul-procedural-safe-pass1-');
const period=3840, spacing=2, clamp=x=>Math.min(1,Math.max(0,x));
const ramp=x=>.5-.5*Math.cos(Math.PI*clamp(x));
function bend(s){
  const leg=Math.floor((s-640)/960), u=s-640-960*leg;
  const amplitude=[.64,-1.37,.96,.26][(leg+4)%4];
  // Flat tangents on both sides of every freight fork, with easements
  // approaching the apex. Minimum radius ~40 m on the sharpest return.
  const t=320-Math.abs(u-320);
  return amplitude*Math.sign(320-u)*ramp((t-20)/144)*Math.sin(Math.PI*.5*clamp((320-t)/108));
}
const axis=[[0,0]];
for(let s=0;s<period;s+=spacing){
  const a=bend(s+spacing/2),[x,z]=axis.at(-1);
  axis.push([x+spacing*Math.sin(a),z-spacing*Math.cos(a)]);
}
export function mountainSampler(seed){
  const sign=hashText(seed)%2?1:-1, base=roadV3NaturalHeight(seed,0,0)+1;
  return progress=>{
    const cycle=Math.floor(progress/period),s=progress-period*cycle;
    const i=Math.floor(s/spacing),t=s/spacing-i;
    const [x,z]=axis[i],[x2,z2]=axis[i+1];
    const angle=sign*bend(s), curvature=sign*(bend(s+2)-bend(s-2))/4;
    const phase=2*Math.PI*s/period;
    return {progress,x:sign*(x+t*(x2-x)),z:cycle*axis.at(-1)[1]+z+t*(z2-z),
      y:base+51*(1-Math.cos(phase)),grade:51*2*Math.PI/period*Math.sin(phase),
      heading:Math.PI-angle,nx:-Math.cos(angle),nz:-Math.sin(angle),
      bank:Math.max(-.072,Math.min(.072,curvature*5)),width:28};
  };
}
export function mountainStructure(p){
  const u=p%3840;
  return u>=1090&&u<=1230?'bridge':u>=1640&&u<=1780?'tunnel':null;
}
