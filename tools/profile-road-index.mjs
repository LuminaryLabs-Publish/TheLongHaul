import {createPlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
import {candidateRoadSegments} from '../src/game/road-spatial-index.mjs';
import {performance} from 'node:perf_hooks';
const course=createPlayableRoadV3Course('haul-procedural-safe-1-3b5b5');
const probes=Array.from({length:1024},(_,i)=>playableRoadV3Point(course,i*1.5));
let checksum=0;
const runs=[];
for(let i=0;i<8;i++){
  const start=performance.now();
  for(const p of probes)checksum+=candidateRoadSegments(course,p).length;
  if(i)runs.push(performance.now()-start);
}
console.log(JSON.stringify({queries:probes.length,checksum,medianMs:runs.sort((a,b)=>a-b)[3]}));
