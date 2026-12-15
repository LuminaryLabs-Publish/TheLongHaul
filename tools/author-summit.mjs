// node tools/author-summit.mjs /path/to/NexusFactory-Kits
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
const {summitKit}=await import(pathToFileURL(resolve(process.argv[2],'src/domains/factory/scene/terrain/kits/seeded-north-kit/index.js')));
const model=summitKit.services.generate({seed:'4242',params:{lod:6,segments:9}});
const report=summitKit.services.validate(model);
console.log(report);
if(report.checks.some(c=>!c.pass))throw Error('Summit validation failed');
const {positions,indices,colors}=model.meshes[0];
const round=x=>+x.toFixed(3);
const coordinates=[];
for(let i=0;i<positions.length;i+=3){
 const x=(positions[i]-1000)*.19,z=(positions[i+2]+3500)*.19;
 // Bury the perimeter, feathering the kit's original cliff seam into the
 // host's variable terrain. Color each face by local rock and snow altitude.
 const t=Math.max(0,1-Math.pow(Math.hypot(x,z)/105,2));
 const h=(positions[i+1]-65)*.36;
 coordinates.push(round(x),round((h+45)*t-45),round(z));
 const snow=Math.min(1,Math.max(0,(h-165)/36));
 colors[i]=.145+snow*.69;colors[i+1]=.166+snow*.68;colors[i+2]=.23+snow*.65;
}
writeFileSync('src/game/pass-summit.mjs','// Generated with NexusFactory-Kits by tools/author-summit.mjs\nexport default '+JSON.stringify({positions:coordinates,indices,colors:colors.map(round)})+';\n');
