import assert from 'node:assert/strict';
import {createPlayableRoadV3Course,advancePlayableRoadV3Course,playableRoadV3Point} from '../src/game/road-v3-playable-course.mjs';
import {roadV3GroundContact} from '../src/game/world-base.mjs';
import {validateProceduralRoads} from '../src/game/procedural-road-safety.mjs';
for(let i=32;i<100;i++){
  const course=createPlayableRoadV3Course(`haul-procedural-safe-validation-${i}`);
  for(const progress of [0,320,3200,6400,0]){
    advancePlayableRoadV3Course(course,progress);
    assert.deepEqual(validateProceduralRoads(course.edges),[],`${i}/${progress}`);
    const point=playableRoadV3Point(course,progress);
    const deck=roadV3GroundContact(course,{...point,y:point.y+.92});
    assert.ok(deck&&Math.abs(deck.height-point.y)<.25,`${i}/${progress}: tire support`);
    for(const station of course.loadingStations){
      const edge=course.edges.find(e=>station.risky.edgeIds.includes(e.id));
      const sample=edge?.samples.find(p=>p.progress===station.progress);
      assert.ok(sample&&Math.abs(sample.y-station.risky.point.y)<1e-8,`${i}/${progress}: express gate height`);
      assert.ok(Math.abs(sample.grade-station.risky.point.grade)<1e-8,`${i}/${progress}: express gate grade`);
    }
  }
}
console.log('68 additional distinct procedural-safe seeds passed at five checkpoints, including reverse streaming');
