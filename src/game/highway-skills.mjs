// Career nodes are permanent. Timers and contact receipts belong to one drive.
// Each lane is a mutually exclusive rank 2 / rank 3 / rank 5 path.
const rows=[
 ['nitro','Nitro Surge',4,13,'Pull harder under throttle.',
  'Extended Burn|Continuous Boost|Endless Overdrive','Explosive Acceleration|Impact Boost|Freight Train','Efficient Combustion|Regenerative Nitro|Self Charging'],
 ['ram','Ram',4,10,'Charge the next nose impact.','Lift|Launch ramp|Uppercut','Shove|Follow through|Clear lane'],
 ['shockwave','Shockwave',.7,12,'Push traffic ahead on your deck.','Wide arc|Heavy pulse|Twister','Long reach|Sharp pulse|Linked impacts'],
 ['overdrive','Overdrive',6,17,'Pull a load up a grade.','Long pull|Low gear|Hill climber','Sprint|Tall gear|Express lane'],
 ['burst','Engine Burst',.7,7,'Kick forward from a slow start.','Standing start|Redline|Launch control','Rolling start|Reignite|Double pulse'],
 ['unstoppable','Unstoppable',4,16,'Lose less momentum on contact.','Brace|Ballast|Heavyweight','Charge|Push through|Wrecking Ball'],
 ['frame','Reinforced Frame',6,14,'Reduce damage to the cab.','Bull bar|Deep grille|Frontal brace','Side rails|Door bars|Flank guard'],
 ['absorb','Impact Absorption',7,16,'Buffer the next impact.','Crush zone|Steel core|Deep buffer','Stagger|Layered foam|Triple buffer'],
 ['recovery','Recovery',4,18,'Right a tipped rig or restart from a stop.','Quick reset|Field repair|Last Ride','Steady exit|Soft start|Protected restart'],
 ['lock','Traction Lock',5,14,'Settle wheel slip on a wet road.','Wet grip|Sipes|Absolute Traction','Straighten|Self center|Short arc'],
 ['cargo','Cargo Protection',8,16,'Reduce cargo loss.','Straps|Load stops|Anchored load','Air springs|Dampers|Soft touchdown'],
 ['giant','Iron Giant',5,15,'Brace against shoves. Steering slows.','Side pressure|Wide stance|Outrigger','Heavy brakes|Retarder|Downhill hold'],
 ['drift','Precision Drift',5,11,'Control a slide and its exit.','Power Slide|Quick reversal|Pendulum','Momentum Mastery|Clean exit|Perfect Recovery'],
 ['dodge','Emergency Dodge',.55,8,'Sidestep into clear space.','Fast sidestep|Sharp cut|Snap avoidance','Smooth return|Settle|Steady return'],
 ['draft','Slipstream',6,12,'Cut drag in a moving vehicle’s wake.','Long wake|Close tow|Sustained draft','Short pass|Accelerate|Slingshot'],
 ['air','Air Control',3,8,'Correct pitch while airborne.','Pitch correction|Level out|Landing gear','Exit angle|Bank|Gravity Drive'],
 ['turn','Quick Turn',3,9,'Tighten the next turn.','Low speed|Lock angle|Terminal pivot','Reversal|Cross steer|Switchback'],
 ['phantom','Phantom Drive',5,14,'Open a passing gap in traffic.','Clear view|Dust filter|Dust Runner','Extra space|Yield|Passing gap']
];
export const skills=rows.map(([id,name,duration,cooldown,hint,...paths],i)=>({
 id,name,duration,cooldown,hint,tree:Math.floor(i/6),hz:280+i*29,paths:paths.map(path=>path.split('|'))
}));
export const byId=Object.fromEntries(skills.map(x=>[x.id,x]));
export const rewards=['Freight Train','Dust Runner','Gravity Drive','Absolute Traction','Last Ride'];
const starters=['nitro','frame','drift'];
const rankOf=v=>Number.isInteger(v)?Math.max(0,Math.min(5,v)):0;
const classic=['mini-trucks','road-shield'];
export function normalizeRoad(value,legacy,hadSave=false){
 const reputation=rewards.map((_,i)=>Math.min(99999,Math.max(0,Number.isSafeInteger(value?.reputation?.[i])?value.reputation[i]:0)));
 const ranks={},lanes={};let spent=0;
 for(const item of skills){
   const base=starters.includes(item.id)?1:item.id==='shockwave'?Math.min(5,legacy.abilities.shockwave):0;
   const id=item.id,lane=value?.lanes?.[id];
   const rank=Math.max(base,rankOf(value?.ranks?.[id]));
   const choice=Number.isInteger(lane)&&item.paths[lane]?lane:0;
   const gate=rewards.indexOf(item.paths[choice][2]);
   ranks[id]=rank===5&&gate>=0&&!reputation[gate]?4:rank;
   if(rank>=2)lanes[id]=choice;
   spent+=Math.max(0,ranks[id]-base);
 }
 const slots={q:'nitro',e:'frame'};
 for(const k of ['q','e']){
   const id=value?.slots?.[k]??(hadSave?legacy.slots[k]:null);
   if(classic.includes(id)||Object.hasOwn(ranks,id)&&ranks[id])slots[k]=id;
 }
 if(slots.q===slots.e)slots.e=slots.q==='frame'?'drift':'frame';
 return {version:1,ranks,lanes,slots,reputation,spent,receipts:Array.isArray(value?.receipts)?
   [...new Set(value.receipts.filter(x=>typeof x==='string'&&x.length<=180))].slice(-64):[]};
}
export function roadChoice(road,action,points){
 const {id,kind,slot,lane}=action;
 if(kind==='victory'){
   const receipt=action.receipt;
   if(!Number.isInteger(id)||id<0||id>=5||typeof receipt!=='string'||!receipt||receipt.length>180||road.receipts.includes(receipt))return 'invalid-receipt';
   road.reputation[id]=Math.min(99999,road.reputation[id]+1);
   road.receipts=road.receipts.concat(receipt).slice(-64);return;
 }
 if(!Object.hasOwn(byId,id)&&!classic.includes(id))return 'unknown';
 if(kind==='equip'){
   if(!['q','e'].includes(slot)||(!road.ranks[id]&&!classic.includes(id)))return 'locked';
   if(Object.values(road.slots).includes(id))return 'already-equipped';
   road.slots[slot]=id;return;
 }
 if(kind!=='rank'||classic.includes(id))return 'unknown';
 const rank=road.ranks[id];
 if(rank>=5)return 'maximum';
 if(points<1)return 'insufficient-points';
 if(rank===1&&(!Number.isInteger(lane)||!byId[id].paths[lane]))return 'choose-path';
 if(rank>1&&lane!==undefined&&lane!==road.lanes[id])return 'other-path';
 if(rank===4){
   const final=byId[id].paths[road.lanes[id]][2],gate=rewards.indexOf(final);
   if(gate>=0&&!road.reputation[gate])return final+' requires a rival victory';
 }
 if(rank===1)road.lanes[id]=lane;
 road.ranks[id]++;road.spent++;
}
// A rank-three specialization contributes to BOTH active skills. Count a
// discipline once, even when several nodes have reached its threshold.
export function passives(road){
 const unlocked=[false,false,false];
 for(const spec of skills)if(road.ranks[spec.id]>=3)unlocked[spec.tree]=true;
 return {pull:unlocked[0]?1.045:1,guard:unlocked[1]?.94:1,steering:unlocked[2]?1.05:1};
}
export function tune(road,id){
 const spec=byId[id],rank=road.ranks[id],lane=road.lanes[id]??-1;
 return {id,rank,lane,scale:1+.13*(rank-1),duration:spec.duration+(lane===0&&['nitro','overdrive','draft'].includes(id)?1.8:0),
   cooldown:spec.cooldown*(1-.045*(rank-1))};
}
export function createRoadPowers(){
 const timers={},live={};let serial=0;
 function cast(road,slot,c){
   const id=road.slots[slot],spec=byId[id];
   if(!spec)return {classic:true,id};
   if(!c.active||!road.ranks[id]||c.destroyed||c.tipped&&id!=='recovery')return {reason:'Unavailable'};
   if(timers[id]>0||live[id])return {reason:'Cooling down'};
   if(id==='air'&&c.grounded)return {reason:'Use in the air'};
   if(id!=='air'&&!c.grounded&&id!=='recovery')return {reason:'Wait for touchdown'};
   if(id==='recovery'&&!c.tipped&&c.speed>2)return {reason:'Stop to recover'};
   if(id==='draft'&&!c.wake)return {reason:'Follow moving traffic'};
   if(id==='dodge'&&!c.clear)return {reason:'Lane occupied'};
   if(['nitro','burst','overdrive'].includes(id)&&c.fuel<=0)return {reason:'Needs fuel'};
   const data=tune(road,id);
   live[id]={...data,age:0,left:data.duration,sequence:++serial,charges:id==='absorb'&&data.lane===1?(data.rank===5?3:2):1,side:c.side||1};
   timers[id]=data.cooldown;
   return {accepted:true,...live[id]};
 }
 function tick(dt,c){
   const ended=[];
   if(!c.active||dt<=0)return ended;
   for(const id in timers)timers[id]=Math.max(0,timers[id]-dt);
   for(const id in live){
     const a=live[id];a.age+=dt;a.left-=dt;
     if(id==='nitro'&&a.rank===5&&(c.tipped||c.fuel<=0||c.speed<1&&a.age>.6))a.left=0;
     if(id==='nitro'&&a.lane===0&&a.rank>=3&&c.speed>14&&c.throttle&&c.fuel>0&&!c.tipped&&(a.rank===5||a.age<a.duration+1.6))a.left=Math.max(.03,a.left);
     if(a.left<=0||c.destroyed){delete live[id];ended.push(id)}
   }
   if(c.speed>9&&c.grounded&&!c.tipped&&c.road?.lanes.nitro===2&&c.road.ranks.nitro>=3&&timers.nitro>0){
     timers.nitro=Math.max(0,timers.nitro-dt*(c.road.ranks.nitro===5?.55:.2));
   }
   return ended;
 }
 function effects(c={}){
   const e={force:1,steer:1,grip:1,fuel:1,drag:1,hull:1,cargo:1,brake:1,brace:0,ram:0,lift:0,twist:0,retention:0,pitch:0};
   for(const a of Object.values(live)){
    const {scale:k,lane:l,rank:r,age:t}=a,pro=r===5;
    switch(a.id){
     case 'nitro':e.force+=k*(.88+(l===1&&t<1?.75:0)+(a.hit>t?.48:0));if(l===2)e.fuel*=.65;if(l===1&&pro)e.brace+=.24;break;
     case 'ram':if(c.nose!==false){e.ram=k*(l===1?(pro?8:6):3);e.lift=l===0?(pro?3:1.5):.4;}break;
     case 'shockwave':e.twist=pro&&l===0?2:.4;break;
     case 'overdrive':e.force+=k*(l===0?pro&&c.grade>0?.81:.47:.34);e.drag*=l===1?(pro?.23:.42):.78;break;
     case 'burst':if(t<.35||l===1&&pro&&t>.53)e.force+=k*(l===0&&c.speed<8?4:2.7);break;
     case 'unstoppable':e.brace+=k*(l===0?.39:.28);if(l===1)e.ram+=k*3;if(pro&&l===1)e.chain=true;break;
     case 'frame':e.hull*=1-Math.min(.83,k*(l===-1?.30:(l===0)===!!c.nose?(pro?.6:.52):.29));break;
     case 'absorb':e.buffer=(l===0?26:14)*k;break;
     case 'recovery':e.hull*=l===1?.35:.72;e.grip*=1.12;break;
     case 'lock':e.grip*=1+k*(l===0?(pro?.81:.54):.26);if(pro&&l===1)e.steer*=.9;e.retention+=l===1?.26:.08;break;
     case 'cargo':if(pro&&l===0)e.loadLock=.55;e.cargo*=Math.max(.06,1-k*(l===1&&c.landing?.61:l===0?.48:.36));break;
     case 'giant':e.steer*=.76;e.brace+=k*(l===0?.46:.32);if(l===1)e.brake*=1.36;break;
     case 'drift':if(pro&&l===0)e.reversal=1.38;if(pro&&l===1)e.perfect=true;e.steer*=1+k*(l===0?.32:.14);e.retention+=k*(l===1?.36:.16);break;
     case 'dodge':e.steer*=l===1?.89:1.15;break;
     case 'draft':if(c.wake){e.drag*=l===0?.15:.34;e.force+=l===1?.42:.18;}break;
     case 'air':e.pitch=k*(l===0?1.5:.78);if(pro&&l===1)e.air=1.6;e.steer*=l===1?1.29:1.05;break;
     case 'turn':if(l===1)e.reversal=pro?1.65:1.28;e.steer*=1+k*(l===0&&c.speed<14?.54:.28);break;
     case 'phantom':e.gap=k*(l===1?9:5);e.clear=l===0;if(pro&&l===0)e.dustRunner=true;break;
    }
   }
   // A brace makes an active ram safer. A clean draft extends an active pull.
   if(live.ram&&live.frame)e.brace+=.14;
   if(live.nitro&&live.draft&&c.wake)e.force+=.18;
   if(c.road){
     const bonus=passives(c.road);e.force*=bonus.pull;e.hull*=bonus.guard;e.steer*=bonus.steering;
   }
   e.force=Math.min(5,e.force);e.brace=Math.min(.71,e.brace);return e;
 }
 function impact(nose){
   if(nose&&live.ram)delete live.ram;
   const a=live.nitro;if(a?.lane===1&&a.rank>=3&&!a.hit)a.hit=a.age+1;
 }
 function protect(amount,nose,road){
   const e=effects({nose,road}),absorb=live.absorb;
   if(absorb&&amount>0&&--absorb.charges===0)delete live.absorb;
   return Math.max(0,amount*e.hull-(e.buffer||0));
 }
 return {timers,live,cast,tick,effects,impact,protect};
}
