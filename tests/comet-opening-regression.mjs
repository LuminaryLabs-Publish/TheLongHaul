import test from 'node:test';
import assert from 'node:assert/strict';
import {createCometOpeningTimeline,landingBoost} from '../src/game/comet-opening.mjs';
import {createFreightJourney} from '../src/game/freight-journey.mjs';

test('landing needs forward and a timed boost on either side of impact',()=>{
  for(const sign of [-1,1]){
    for(const [dt,mph] of [[0,100],[.1,100],[.101,70],[.2,70],[.201,45],[.32,45],[.321,20]]){
      const award=landingBoost(sign*dt,true);
      assert.equal(award.mph,mph);
      assert.equal(award.power,mph===100?3:0);
      assert.equal(landingBoost(sign*dt,false).mph,20);
    }
  }
});
test('comet lands once, waits for the road, and supports reduced motion',()=>{
  for(const reducedMotion of [true,false]){
    const line=createCometOpeningTimeline({reducedMotion});
    const phases=new Set([line.start().phase]);
    for(let i=0;i<240;i++){
      const s=line.update(1/60);
      phases.add(s.phase);
      if(reducedMotion)assert.equal(s.cameraShake,0);
    }
    assert.deepEqual([...phases],['orbit','approach','atmosphere','impact']);
    for(let i=0;i<60;i++)line.update(1/60,{worldReady:true});
    assert.ok(line.snapshot().complete);
    line.start();assert.equal(line.skip().mode,'impact');
    line.update(.1,{worldReady:true});assert.ok(line.skip().complete);
  }
});
test('new freight after wreck preserves route record and assigns a reachable pickup',()=>{
  const journey=createFreightJourney({sessionId:'restart-1',startProgress:8700,highWater:8820});
  const s=journey.getState();
  assert.equal(s.progress,8700);assert.equal(s.highWaterProgress,8820);
  assert.ok(s.contract.pickupProgress>=8790);
  for(const key of ['elapsed','earnedCash','completed','lost','totalLoadedDistance'])assert.equal(s[key],0);
  assert.ok(!s.onboard);
});
