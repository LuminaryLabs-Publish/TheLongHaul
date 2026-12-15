import territories from '../../game/profiles/territories.json' with {type:'json'};
// All controls are normalized 0..1. World seed + absolute coordinates supply
// geography. Never use observer position to decide which objects exist.
import {hashText} from './shared.mjs';
const groups={
 terrain:'relief elevation ridge slope erosion valley plateau basin terrace dunes rolling warp ruggedness talus ravine escarpment floodplain karst bluff gullies',
 geology:'granite limestone sandstone shale basalt clay gravel boulders sediment quartz',
 ground:'red green blue moisture sand mud soil loam peat grass snow dust salt scree mineral',
 vegetation:'trees pine palm canopy height width grassHeight grassCover shrubs flowers reeds sage moss crop fern understory willow cactus autumn clearings',
 roads:'wear patch cracks aggregate paint shoulder tar gravel dust reflectivity studs drainage stains grooves age',
 architecture:'farm barn house tower warehouse refinery diner station motel office retail factory silo hangar cabin',
 infrastructure:'fence guardrail power lamp mast bridge culvert rail windmill gantry',
 lighting:'sun sky fill warmth exposure bounce rim ambient shadow skylight lampIntensity windowGlow neon headlight contrast',
 atmosphere:'fog haze mist cloud visibility blue horizon sunset cirrus cumulus ceiling overcast smog saturation distance',
 weather:'rain humidity wind gust storm frost hail snowChance heat drought',
 water:'river lake marsh ocean pond creek wetland runoff ditch tide',
 wildlife:'deer birds insects cattle elk',
 traffic:'density car truck bus tanker van trailer tractor speed spacing',
 audio:'wind birds water insects industry',
 detail:'litter debris weeds rust clutter'
};
export const schema=Object.freeze(Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,Object.freeze(v.split(' '))])));
export const keys=Object.freeze(Object.keys(schema).flatMap(g=>schema[g].map(k=>g+'.'+k)));
const defaults=Object.freeze(Object.fromEntries(keys.map(k=>[k,.2])));
function merge(base,overrides){
 const out={...base};
 for(const [k,v] of Object.entries(overrides)){
  if(!Object.hasOwn(defaults,k)||!Number.isFinite(v)||v<0||v>1)throw RangeError('Invalid environment control '+k);
  out[k]=v;
 }
 return Object.freeze(out);
}
// Each row has ten locally authored motifs. The final pair is a defining
// control and its strength. All other controls inherit the regional climate.
const families=[
 ['plains',[.39,.55,.18,.24,.18,.16,.24,.12,.64,.12], `Midwestern farmland|architecture.farm|.85
Tallgrass prairie|vegetation.grassHeight|.95
Cattle country|wildlife.cattle|.95
Nebraska sandhills|terrain.dunes|.72
Wheat belt|vegetation.crop|.96
Prairie lakes|water.lake|.88
Kansas wind farms|infrastructure.windmill|.95
Corn belt|architecture.silo|.88
Rolling foothills|terrain.rolling|.9
Red River valley|terrain.floodplain|.82`],
 ['desert',[.74,.39,.16,.06,.25,.03,.05,.47,.12,.9],`Arizona high desert|vegetation.cactus|.88
Nevada basin|terrain.basin|.92
Utah canyon|terrain.ravine|.94
Painted mesas|geology.sandstone|.96
Mojave scrub|vegetation.sage|.87
Sonoran foothills|terrain.rolling|.74
White dunes|ground.sand|.97
Salt flats|ground.salt|.96
Volcanic field|geology.basalt|.93
Badlands|terrain.erosion|.94`],
 ['mountains',[.32,.4,.25,.62,.88,.19,.36,.95,.38,.42],`Rocky Mountain pass|terrain.ridge|.96
Alpine meadow|vegetation.flowers|.95
Granite summit|geology.granite|.95
High timberline|vegetation.pine|.96
Cascade foothills|terrain.rolling|.92
Glacier divide|ground.snow|.78
Mountain highway|terrain.escarpment|.95
Sawtooth range|terrain.ruggedness|.96
Alpine pass|ground.scree|.9
Colorado valley|terrain.valley|.94`],
 ['forest',[.16,.36,.16,.97,.77,.4,.78,.61,.87,.07],`Pacific Northwest rainforest|vegetation.moss|.95
Redwood coast|vegetation.height|.98
High pines|vegetation.pine|.98
Mixed forest|vegetation.pine|.54
Douglas fir valley|vegetation.canopy|.98
Fern canyon|vegetation.fern|.95
Cedar grove|vegetation.width|.94
Ponderosa forest|vegetation.clearings|.55
Spruce uplands|vegetation.pine|.94
Forest lakes|water.lake|.85`],
 ['east',[.35,.47,.15,.75,.21,.32,.6,.55,.78,.17],`Appalachian autumn|vegetation.autumn|.98
Blue Ridge|atmosphere.haze|.95
Shenandoah valley|terrain.valley|.89
Vermont dairy hills|architecture.barn|.92
Hudson uplands|terrain.bluff|.71
Pennsylvania farms|architecture.farm|.83
New England maple|vegetation.autumn|.73
Allegheny plateau|terrain.plateau|.93
Finger Lakes|water.lake|.88
Piedmont orchards|vegetation.crop|.82`],
 ['coastal',[.46,.56,.33,.35,.32,.31,.62,.18,.81,.25],`California bluffs|terrain.bluff|.89
Pacific beaches|ground.sand|.87
Outer Banks|terrain.dunes|.79
Salt marsh|water.marsh|.97
Seaside town|architecture.house|.88
Cape dunes|vegetation.grassCover|.63
Oregon headlands|vegetation.pine|.86
Florida palms|vegetation.palm|.78
Chesapeake inlet|water.tide|.85
Harbor district|infrastructure.mast|.9`],
 ['industrial',[.33,.32,.24,.14,.2,.23,.28,.12,.21,.53],`Freight interchange|architecture.warehouse|.98
Steelworks|architecture.factory|.97
Refinery row|architecture.refinery|.97
Intermodal yard|infrastructure.rail|.96
Airport freight|architecture.hangar|.91
Distribution park|traffic.trailer|.98
Grain terminal|architecture.silo|.97
Truck plaza|architecture.station|.94
Port logistics|traffic.tanker|.89
Manufacturing belt|audio.industry|.9`],
 ['urban',[.3,.34,.26,.21,.16,.35,.27,.24,.29,.48],`Downtown|architecture.tower|.98
Inner belt|traffic.density|.97
Suburban ring|architecture.house|.92
Metro highway|infrastructure.gantry|.95
Retail strip|architecture.retail|.96
Office campus|architecture.office|.96
Rail district|infrastructure.rail|.9
Riverside city|water.river|.88
Edge city|architecture.motel|.86
Night market|lighting.neon|.97`],
 ['south',[.29,.49,.16,.56,.34,.4,.76,.09,.92,.15],`Louisiana bayou|water.marsh|.96
Delta wetlands|water.wetland|.96
Cotton fields|vegetation.crop|.95
Florida lowlands|vegetation.palm|.7
Carolina pines|vegetation.pine|.93
Gulf pasture|wildlife.cattle|.8
Cypress swamp|vegetation.willow|.94
Georgia red clay|geology.clay|.98
Tennessee hollows|terrain.valley|.88
Texas oak savanna|vegetation.clearings|.76`],
 ['north',[.38,.48,.43,.33,.94,.28,.47,.64,.36,.24],`Arctic tundra|vegetation.trees|.03
Snowfields|ground.snow|.99
Glacial valley|terrain.valley|.96
Boreal timber|vegetation.trees|.91
Frozen lakes|water.lake|.94
Aspen parkland|vegetation.pine|.26
Great Lakes shore|water.lake|.7
Taiga bog|ground.peat|.92
Northern prairie|vegetation.grassCover|.88
Ice road country|weather.frost|.98`]
];
const axes='ground.red ground.green ground.blue vegetation.trees vegetation.pine atmosphere.fog weather.rain terrain.relief vegetation.grassCover ground.dust'.split(' ');
// Compile soil and rock mixtures only once per profile, outside the terrain loop.
function materialPalette(s){
 const mixtures=[
  ['geology.granite',.49,.47,.45],['geology.limestone',.68,.62,.49],
  ['geology.sandstone',.74,.34,.14],['geology.shale',.28,.29,.32],
  ['geology.basalt',.14,.13,.15],['geology.gravel',.49,.42,.35],
  ['geology.sediment',.56,.38,.23],['geology.quartz',.79,.78,.7],
  ['ground.scree',.37,.35,.32]
 ];
 const stone=[0,0,0],soil=[s['ground.red'],s['ground.green'],s['ground.blue']];
 let total=0;
 for(const [key,r,g,b] of mixtures){
  const w=s[key]**2;
  total+=w;stone[0]+=w*r;stone[1]+=w*g;stone[2]+=w*b;
 }
 const cover=[
  ['ground.sand',.86,.65,.37],['ground.mud',.17,.11,.07],['ground.soil',.35,.23,.1],
  ['ground.loam',.23,.16,.09],['ground.peat',.11,.09,.06],['ground.grass',.31,.54,.14],
  ['ground.salt',.91,.88,.84],['vegetation.moss',.17,.32,.06],['vegetation.crop',.58,.56,.13],
  ['vegetation.fern',.14,.36,.14],['vegetation.flowers',.68,.54,.25]
 ];
 for(const [key,r,g,b] of cover){
  const w=Math.max(0,s[key]-.2)*.84;
  soil[0]+=(r-soil[0])*w;soil[1]+=(g-soil[1])*w;soil[2]+=(b-soil[2])*w;
 }
 return Object.freeze({soil:Object.freeze(soil),stone:Object.freeze(stone.map(n=>total?n/total:.4))});
}
export function buildCatalog(edits={}){
 const list=[];
 for(const [family,values,text] of families){
  const base=merge(defaults,{'infrastructure.lamp':family==='industrial'||family==='urban' ? .98:family==='desert' ? .015:.08,
   'terrain.slope':values[7]*.55,'terrain.ruggedness':values[7]*.7,'terrain.elevation':values[7]*.52,
   'terrain.warp':values[7]*.47,'terrain.terrace':family==='desert' ? .42:.2,
   'terrain.talus':values[7]*.64,'terrain.karst':family==='east' ? .45:.2,
   'terrain.gullies':values[7]*values[6],'ground.sand':family==='desert' ? .55:.12,'ground.grass':values[8]*.63,
   'ground.peat':family==='north' ? .44:.1,'ground.mud':family==='south' ? .42:.12,
   'geology.granite':family==='mountains' ? .68:.12,'geology.sandstone':family==='desert' ? .66:.13,
   'atmosphere.ceiling':.77-values[6]*.49,'atmosphere.cirrus':values[9]*.64,
   'atmosphere.cumulus':values[6]*.59,'atmosphere.visibility':.72-values[5]*.73,
   'atmosphere.distance':.31+values[7]*.46,'atmosphere.cloud':values[6]*.64,'atmosphere.mist':values[5],'atmosphere.blue':.8-values[9]*.5,
   'atmosphere.smog':family==='urban'||family==='industrial' ? .47:.03,'lighting.sky':.76-values[5]*.5,
   'lighting.lampIntensity':family==='industrial'||family==='urban' ? .95:.32,
   'weather.gust':values[7]*.56,
   'water.ditch':values[6]*.57,'water.runoff':values[6]*values[7],
   'infrastructure.fence':family==='plains' ? .73:.19,'infrastructure.guardrail':values[7]*.76,
   'detail.weeds':values[8]*.63,'vegetation.shrubs':values[8]*.5,
   'roads.aggregate':.25+values[9]*.55,'roads.dust':values[9],
   'traffic.van':family==='industrial' ? .91:family==='urban' ? .72:.25,
   'architecture.farm':family==='plains' ? .62:family==='east' ? .42:.04,
   'architecture.warehouse':family==='industrial' ? .8:family==='urban' ? .38:.03,
   'architecture.station':family==='industrial' ? .67:.08,'architecture.factory':family==='industrial' ? .8:.03,
   'vegetation.cactus':family==='desert' ? .42:0,
   'vegetation.palm':0,'vegetation.autumn':0,'ground.snow':0,'vegetation.height':.55,'vegetation.width':.5,
   'vegetation.grassHeight':.5,'vegetation.canopy':values[3],'weather.humidity':values[6],'ground.moisture':values[6],
   'lighting.sun':1-values[5],'atmosphere.haze':values[5],'audio.birds':values[3],'weather.drought':values[9],'weather.wind':.24+values[7]*.46,'audio.wind':.25+values[9]*.5,
   ...Object.fromEntries(axes.map((k,i)=>[k,values[i]])),});
  for(const [i,line] of text.split('\n').entries()){
   const [name,key,v]=line.split('|'),id=family+'-'+i;
   const settings=merge(base,{'ground.mineral':i/10,'roads.age':(i*7%10)/10,'roads.tar':(i*3%10)/10,
    'roads.reflectivity':.76-.05*i,'roads.grooves':.24+i*.06,'roads.stains':.18+i*.054,
    'roads.gravel':values[9]*.66,'roads.shoulder':.2+i*.055,'roads.cracks':(i*7%10)/10,
    'lighting.fill':.39+i*.035,'lighting.exposure':.45+.012*i,'roads.wear':.12+(i*7%10)*.068,
    'lighting.warmth':.28+(i*3%10)*.05,'vegetation.grassHeight':.28+i*.06,[key]:Number(v),...edits.families?.[family],...edits.profiles?.[id]});
   list.push(Object.freeze({id,name,family,settings,palette:materialPalette(settings)}));
  }
 }
 for(const id of Object.keys(edits.profiles??{}))if(!list.some(p=>p.id===id))throw RangeError(id);
 for(const id of Object.keys(edits.families??{}))if(!list.some(p=>p.family===id))throw RangeError(id);
 return Object.freeze(list);
}
export const catalog=buildCatalog();
export const layers=Object.freeze(Object.fromEntries(Object.entries({
 season:'spring summer autumn winter',weather:'clear partlyCloudy cloudy overcast fog drizzle rain storm sleet snow blizzard dust',
 time:'midnight predawn dawn morning noon afternoon sunset blueHour',development:'wild rural suburban industrial metro',
 road:'maintained new worn patched gravel wet'
}).map(([k,v])=>[k,Object.freeze(v.split(' '))])));

// Legacy preview alignment stays intact for previously issued seeds.
// A seed-specific phase and direction preserve the same route on backtracking.
export const order=Object.freeze([0,1,2,3,9,4,7,6,5,8]);
export const span=1800;
const mod=(n,m)=>((n%m)+m)%m;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=n=>Math.max(0,Math.min(1,n));
// Game route progress uses the longitudinal station (-z) of the V3 trunk.
// A pair spans 3 km. Hashing its first length gives O(1) lookup on resume.
// Switch family at every stop and vary the motif on each lap of ten families.
const routeVersion=/-geo2-([0-9]{2})$/;
const pairMeters=3000,fadeHalf=300;
let cachedSeed,origin,direction,step,offset;
export function endlessSeed(seed,region){
 if(typeof seed!=='string'||!seed)throw TypeError('Missing seed');
 const index=region?catalog.findIndex(p=>p.id===region):hashText(seed)%100;
 if(index<0)throw RangeError('Unknown region');
 return seed+'-geo2-'+String(index).padStart(2,'0');
}
// The geo2 suffix keeps freight and terrain readers compatible. Tour seeds add
// a versioned schedule. Each band consumes seven entries in its own permutation.
let tourSeed,pools,bounds,bandKey;
export function territorySeed(seed){return endlessSeed(seed+'-tour3')}
function tourRoute(seed,s,out){
 if(seed!==tourSeed){
   tourSeed=seed;bandKey=-1;
   pools=territories.map(t=>catalog.filter(x=>t.families.includes(x.family)).sort((x,y)=>hashText(seed+x.id)-hashText(seed+y.id)));
   if(pools.some(p=>p.length!==20))throw Error('Invalid territory roster');
 }
 const band=Math.floor(s/10000),base=band*10000;
 if(band!==bandKey){
   bandKey=band;
   bounds=[0];
   for(let i=1;i<=6;i++)bounds.push(1400*i+hashText(seed+':'+band+':'+i)%201-100);
   bounds.push(10000);
 }
 let part=0;while(part<6&&s>=base+bounds[part+1])part++;
 const slot=band*7+part;
 function at(i){return pools[Math.floor(i/7)%5][(Math.floor(i/35)*7+i%7)%20]}
 const start=base+bounds[part],end=base+bounds[part+1],enter=slot>0&&s<start+fadeHalf;
 out.index=slot;out.start=start;out.end=end;out.remaining=end-s;out.current=at(slot);
 out.a=enter?at(slot-1):out.current;out.b=enter?out.current:at(slot+1);
 const t=clamp(.5+(s-(enter?start:end))/(2*fadeHalf));out.t=t*t*(3-2*t);
 return out;
}
function initRoute(seed){
 const index=Number(seed.slice(-2)),h=hashText(seed);
 origin=order.indexOf(Math.floor(index/10));
 direction=h&256?-1:1;
 step=[1,3,7,9][(h>>>9)%4];
 offset=index%10;
 cachedSeed=seed;
}
function atSlot(slot){
 const family=order[mod(origin+direction*slot,10)];
 const motif=mod(offset+Math.floor(slot/10)*step+mod(slot,10)*3,10);
 return catalog[family*10+motif];
}
let lastPair,lastRoute,firstLength;
function split(seed,pair){
 if(seed!==lastRoute||pair!==lastPair){
  lastRoute=seed;lastPair=pair;
  firstLength=1200+hashText(seed+':span:'+pair)%601;
 }
 return firstLength;
}
export function routeAt(seed,progress,out={}){
 if(!Number.isFinite(progress)||!routeVersion.test(seed))throw RangeError('Expected regional route and finite progress');
 if(seed.includes('-tour3-geo2-'))return tourRoute(seed,Math.max(0,progress),out);
 if(cachedSeed!==seed)initRoute(seed);
 // Clamp the opening approach to the first profile, including terrain behind spawn.
 const s=Math.max(0,progress),pair=Math.floor(s/pairMeters),base=pair*pairMeters;
 const middle=base+split(seed,pair),second=s>=middle;
 const slot=2*pair+Number(second);
 const start=second?middle:base,end=second?base+pairMeters:middle;
 out.index=slot;out.start=start;out.end=end;out.current=atSlot(slot);
 out.remaining=end-s;
 const entering=slot>0&&s<start+fadeHalf;
 out.a=entering?atSlot(slot-1):out.current;
 out.b=entering?out.current:atSlot(slot+1);
 const t=clamp(.5+(s-(entering?start:end))/(2*fadeHalf));
 out.t=t*t*(3-2*t);
 return out;
}
export function routeRecord(receipts){
 let best=0;
 if(Array.isArray(receipts))for(const item of receipts){
  if(Number.isFinite(item?.highWaterProgress))best=Math.max(best,item.highWaterProgress);
 }
 return best;
}
let previousSeed,phase,sign;
export function locate(seed,x,z,out={}){
 if(!Number.isFinite(x)||!Number.isFinite(z)||typeof seed!=='string'||!seed)throw TypeError('Expected seed and finite world coordinates');
 if(routeVersion.test(seed))return routeAt(seed,-z,out);
 if(previousSeed!==seed){
  previousSeed=seed;
  const h=hashText(seed);
  phase=/-geo1-[0-9][0-9]$/.test(seed)?Number(seed.slice(-2)):h%100;
  sign=h&256?-1:1;
 }
 const u=phase+sign*(-z+190*Math.sin(x/920))/span;
 const i=Math.floor(u),f=u-i;
 const a=mod(i,100),b=(a+1)%100;
 out.a=catalog[order[Math.floor(a/10)]*10+a%10];
 out.b=catalog[order[Math.floor(b/10)]*10+b%10];
 const t=clamp((f-.16)/.68);
 out.t=t*t*(3-2*t);
 return out;
}
export const value=(r,k)=>mix(r.a.settings[k],r.b.settings[k],r.t);
function blendSettings(r){
 const settings={};
 for(const k of keys)settings[k]=value(r,k);
 return settings;
}
export function resolve(seed,x,z,overrides={}){
 const r=locate(seed,x,z);
 const settings=r.t===0?r.a.settings:r.t===1?r.b.settings:blendSettings(r);
 const chosen={season:'summer',time:'afternoon',weather:'clear',development:'rural',road:'maintained',...overrides};
 for(const [k,v] of Object.entries(chosen))if(!layers[k]?.includes(v))throw RangeError(k+'='+v);
 const cold=chosen.season==='winter';
 const rain=layers.weather.indexOf(chosen.weather);
 const precip=[0,0,0,0,0,.25,.8,1,.65,.45,1,0][rain];
 const dry=settings['weather.drought'];
 // Return continuous eligibility, so snow fades into rain at warm boundaries.
 const snow=(rain>=8&&rain<=10&&cold)?clamp((.72-dry)*3):0;
 const dust=rain===11?clamp((dry-.45)*3):0;
 const daylight=[.07,.18,.65,.89,1,.96,.6,.25][layers.time.indexOf(chosen.time)];
 const wear=[.1,.02,.95,.65,.85,.3][layers.road.indexOf(chosen.road)];
 const dev=[0,.2,.55,.8,1][layers.development.indexOf(chosen.development)];
 const seasonTint={spring:[.91,1.12,.85],summer:[1,1,1],autumn:[1.23,.88,.62],winter:[.83,.84,.98]};
 return {...r,current:r.current??(r.t<.5?r.a:r.b),settings,chosen,daylight,snow,dust,precip,dev,seasonTint:seasonTint[chosen.season],
  precipitationOverride:overrides.weather!==undefined,
  wear:mix(settings['roads.wear'],wear,overrides.road ? .85 : 0),
  wet:Math.max(chosen.road==='wet'?1:0,precip*(1-snow)),
  fall:Math.max(settings['vegetation.autumn'],chosen.season==='autumn'?1:0),
  fog:clamp(.64*settings['atmosphere.fog']+.14*settings['atmosphere.haze']+.22*settings['atmosphere.mist']+.2*settings['atmosphere.smog']+.06*settings['weather.humidity']+(rain===4 ? .56:precip*.18)+dust*.45),
  cloud:[0,.2,.48,.7,.6,.7,.8,1,.8,.75,1,.38][rain]};
}
export function layerOptions(query){
 const params=new URLSearchParams(query),out={};
 for(const [k,choices] of Object.entries(layers))if(choices.includes(params.get(k)))out[k]=params.get(k);
 return out;
}

// Region names are only used at new-world creation. A checkpoint stores the
// complete seed, so streamed workers need no URL, observer or session state.
export function regionalSeed(seed,region){
 if(!region)return seed;
 const index=catalog.findIndex(p=>p.id===region);
 if(index<0)throw RangeError('Unknown region');
 const phase=order.indexOf(Math.floor(index/10))*10+index%10;
 return seed+'-geo1-'+String(phase).padStart(2,'0');
}
const reliefSample={};
export function regionalRelief(seed,x,z,base){
 if(!/-geo[12]-\d\d$/.test(seed))return base;
 const r=locate(seed,x,z,reliefSample);
 const relief=value(r,'terrain.relief'),dune=value(r,'terrain.dunes'),ridge=value(r,'terrain.ridge');
 // Blend geometric residuals, never the seed, noise phase or cell origin.
 const delta=k=>value(r,k)-.2;
 const warped=x+delta('terrain.warp')*65*Math.sin(z/415);
 const hills=Math.sin(warped/310+z/510),fold=Math.cos(z/720-warped/440);
 const escarpment=Math.tanh(3*hills);
 const gullies=Math.max(0,1-Math.abs(Math.sin(warped/135+z/295))*4);
 const basin=Math.max(0,fold)*Math.max(0,hills);
 const grade=base*(.61+.48*relief)+delta('terrain.elevation')*24;
 const terrace=Math.sin(grade*.32);
 const plateau=Math.tanh(grade/44)*44-grade;
 return grade+3*(dune-.2)*Math.sin(warped/68+z/110)+6*(ridge-.2)*Math.sin(z/360)
  +delta('terrain.rolling')*7*hills+delta('terrain.slope')*6*fold
  +delta('terrain.plateau')*.34*plateau+delta('terrain.terrace')*.64*terrace
  +delta('terrain.ruggedness')*2*Math.sin(x/55)*Math.cos(z/64)
  +delta('terrain.escarpment')*7*escarpment+delta('terrain.bluff')*4*escarpment*fold
  -delta('terrain.basin')*15*basin-delta('terrain.valley')*12*(1-Math.abs(hills))
  -delta('terrain.ravine')*6*gullies*gullies-delta('terrain.gullies')*2*gullies
  -delta('terrain.karst')*6*basin**4-delta('terrain.floodplain')*.32*Math.min(35,Math.max(0,grade));
}
