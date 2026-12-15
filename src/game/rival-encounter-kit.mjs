import territories from '../../game/profiles/territories.json' with {type:'json'};
import rivals from '../../game/profiles/rivals.json' with {type:'json'};
import {rewards} from './highway-skills.mjs';
import {clamp} from './shared.mjs';
export {rivals,territories};
if(rivals.length!==5||territories.length!==5||rivals.some((r,i)=>r.reward!==rewards[i]||!(r.speed>0&&r.mass>0)))throw Error('Invalid rival manifest');
export const BAND=10000, LAP=5*BAND;
export function createTour(){
 let sample=0,habit=0;
 const state={band:0,region:0,tier:0,wins:0,progress:0,phase:'open',lead:0,health:100,age:0,cooldown:0};
 function advance(dt,c){
   const events=[];
   if(!c.active||!(dt>0))return events;
   const s=state;
   s.progress=Math.max(s.progress,c.progress);
   const band=Math.floor(s.progress/BAND);
   if(c.failed){s.phase='failed';return [{type:'failed',id:s.region}]}
   if(s.phase==='race'&&s.health<=0){
     s.phase='won';s.wins|=1<<s.region;
     events.push({type:'victory',id:s.region,band:s.band,reason:'disabled'});
   }
   if(s.band!==band){
     if(s.phase==='race')events.push({type:'escaped',id:s.region});
     if(Math.floor(s.band/5)!==Math.floor(band/5)&&s.wins===31){s.tier++;s.wins=0;}
     sample=habit=0;
     Object.assign(s,{read:0,band,region:band%5,start:null,phase:'open',lead:0,age:0,cooldown:0,health:100+Math.min(80,s.tier*12)});
     events.push({type:'region',id:s.region});
   }
   const inside=s.progress%BAND;
   if(inside>=7000&&s.phase==='open'){s.phase='radio';events.push({type:'radio',id:s.region})}
   if(inside>=8000&&s.phase==='radio'&&c.canSpawn&&c.progress>=s.progress-20){
     s.phase='race';events.push({type:'spawn',id:s.region});return events;
   }
   if(s.phase!=='race')return events;
   s.age+=dt;s.cooldown=Math.max(0,s.cooldown-dt);
   // Observe at a low rate. A feint can draw the rival onto the wrong line.
   sample+=dt;
   if(sample>=.45){
     sample-=.45;
     const side=Math.abs(c.lane)>.85?Math.sign(c.lane):0;
     habit=clamp(habit*.67+side*.33,-1,1);
   }
   s.lead=c.gap>=120?s.lead+dt:0;
   if(s.lead>=5-1e-8){
     s.phase='won';s.wins|=1<<s.region;
     events.push({type:'victory',id:s.region,band:s.band,reason:s.health<=0?'disabled':'outrun'});return events;
   }
   if(s.cooldown<=0&&Math.abs(c.gap)<22&&!c.blocked){
     s.cooldown=Math.max(6,11-s.tier*.75);s.start=s.age;s.side=c.side||1;
     s.read=habit*(s.region===4?2.1:1.1)*Math.min(1.6,1+s.tier*.12);
     s.prediction=clamp(c.lane+(c.lateral||0)*.55+s.read,-6,6);
     events.push({type:'warn',id:s.region});
   }
   return events;
 }
 function intent(c){
   const s=state,r=rivals[s.region],elapsed=s.start==null?20:s.age-s.start;
   const reach=Math.max(0,Math.min(6,c.width*.5-2.1)),side=c.lane>0?-1:1;
   let lane=c.lane+side*4.6;
   if(c.unsafe)s.start=null;
   const committing=elapsed>=1.2&&elapsed<4.1&&!c.blocked&&!c.unsafe;
   const learned=s.read||0;
   if(committing){
     lane=[c.lane+s.side*.8+learned,c.lane*.45+learned,s.prediction,elapsed<2.65?-s.side*4:s.side*3.6+learned,s.prediction+s.side*.8][s.region];
   }
   const speed=Math.min(r.speed+Math.min(9,s.tier*2),Math.max(0,c.speed+(c.gap>5?10:c.gap< -19?-6:3)));
   const weather=clamp(1-c.wet*.21-Math.abs(c.bend)*.34,.45,1);
   if(c.unsafe)lane=0;
   const target=c.blocked||c.unsafe?Math.min(speed*weather,c.ahead??speed,c.unsafe?Math.max(9,c.speed-3):speed):speed*weather;
   return {lane:clamp(lane,-reach,reach),speed:target,committing,move:r.move};
 }
 return {state,intent,advance,hit(value){if(state.phase==='race'&&Number.isFinite(value))state.health=Math.max(0,state.health-Math.max(0,value))}};
}

// One caption channel. Keep callouts for the current stretch only. A border
// crossing can carry over the result of a race, never an obsolete warning.
export function createRadio(){
 let line=null,next=null;
 function clear(){line=next=null}
 function border(){
   if(line?.priority!==4)line=null;
   next=null;
 }
 function offer(text,left=5,priority=1){
   const item={text,left,priority};
   if(!line||priority>=line.priority){line=item;next=null;return true}
   if(priority>0&&(!next||priority>=next.priority))next=item;
   return false;
 }
 function advance(dt){
   if(!line||!(dt>0))return false;
   line.left-=dt;
   if(line.left>0)return false;
   line=next;next=null;return !!line;
 }
 return {offer,advance,clear,border,get text(){return line?.text||''}};
}

// Give a loaded rig room to stop at a narrowing, a blind crest or a queue.
// Sampling uses the same projected road as the pursuing truck.
export function passingWindow(base,ahead,beyond,width,wet,speed){
 const grade=(a,b)=>(b.y-a.y)/Math.max(1,Math.hypot(b.x-a.x,b.z-a.z));
 const blind=grade(base,ahead)-grade(ahead,beyond)>.115;
 const narrow=width<8.2||[base,ahead,beyond].some(p=>p.structure==='bridge'||p.structure==='tunnel'||(p.width??width)<8.2);
 const bend=Math.abs(Math.sin(beyond.heading-base.heading));
 return {safe:!blind&&!narrow&&bend<.51-wet*.14,spacing:14+Math.max(0,speed)*(.83+wet*.63)+bend*15};
}
