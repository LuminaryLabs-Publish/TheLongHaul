import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COMET_START_PROGRESS, createCometOpeningTimeline } from '../src/game/comet-opening.mjs';
import { FREIGHT_TERMINAL_MERGE_PROGRESS } from '../src/game/freight-terminal-start.mjs';

test('fresh comet launch starts 40 metres beyond the terminal merge datum',()=>{
  assert.equal(COMET_START_PROGRESS,FREIGHT_TERMINAL_MERGE_PROGRESS+40);
  assert.equal(COMET_START_PROGRESS,360);
});

test('descent reaches impact and waits for the prepared game world',()=>{
  const timeline=createCometOpeningTimeline();timeline.start();
  let state=timeline.snapshot();
  for(let i=0;i<200&&state.mode==='descent';i++)state=timeline.update(.05,{worldReady:false});
  assert.equal(state.mode,'impact');
  for(let i=0;i<16;i++)assert.equal(timeline.update(.05,{worldReady:false}).mode,'impact');
  assert.equal(timeline.update(.05,{worldReady:true}).mode,'reveal');
  for(let i=0;i<40&&timeline.snapshot().mode!=='complete';i++)timeline.update(.05,{worldReady:true});
  assert.equal(timeline.snapshot().mode,'complete');
});

test('skip shortens the opening but does not bypass world readiness',()=>{
  const timeline=createCometOpeningTimeline();timeline.start();timeline.skip();
  assert.equal(timeline.snapshot().mode,'impact');
  assert.equal(timeline.update(.05,{worldReady:false}).mode,'impact');
  assert.equal(timeline.update(.05,{worldReady:true}).mode,'reveal');
  assert.equal(timeline.snapshot().skipped,true);
});

test('resume bypasses comet descent and waits for the saved world',()=>{
  const timeline=createCometOpeningTimeline();timeline.startResume();
  assert.equal(timeline.snapshot().mode,'resume');
  assert.equal(timeline.update(.05,{worldReady:false}).mode,'resume');
  assert.equal(timeline.update(.05,{worldReady:true}).mode,'reveal');
  assert.equal(timeline.snapshot().skipped,false);
});

test('reduced motion shortens timing and removes camera shake',()=>{
  const normal=createCometOpeningTimeline(),reduced=createCometOpeningTimeline({reducedMotion:true});
  assert.ok(reduced.snapshot().descentDuration<normal.snapshot().descentDuration);
  reduced.start();
  let state=reduced.snapshot();
  for(let i=0;i<60&&state.mode==='descent';i++)state=reduced.update(.05,{worldReady:false});
  assert.equal(state.mode,'impact');
  assert.equal(state.cameraShake,0);
});

test('skip during reveal completes without another camera pass',()=>{
  const timeline=createCometOpeningTimeline();timeline.startResume();
  timeline.update(.05,{worldReady:true});
  assert.equal(timeline.snapshot().mode,'reveal');
  timeline.skip();
  assert.equal(timeline.snapshot().mode,'complete');
});

test('runtime integration preserves shared renderer, menu preparation and freight lifecycle',async()=>{
  const root=new URL('../',import.meta.url);
  const readSource=path=>readFile(new URL(path,root),'utf8');
  const [bootstrap,fresh,entry,frame,freight,roads,menu,terminal,moduleSource,styles,index]=await Promise.all([
    readSource('src/app/bootstrap.mjs'),readSource('src/app/app-chunk-10.js'),
    readSource('src/app/app-chunk-19.js'),readSource('src/app/app-chunk-11.js'),
    readSource('src/app/app-chunk-20.js'),readSource('src/app/endless-roads.js'),
    readSource('src/app/menu-attract-host.js'),readSource('src/app/freight-terminal-host.js'),
    readSource('src/game/comet-opening.mjs'),readSource('styles.css'),readSource('index.html')
  ]);
  assert.match(bootstrap,/createCometOpeningHost/);
  assert.match(bootstrap,/COMET_START_PROGRESS/);
  assert.match(fresh,/haul-comet-/);
  assert.match(fresh,/startCometOpening\(false\)/);
  assert.match(entry,/startCometOpening\(false\)/);
  assert.match(entry,/window\.LongHaulCometOpening/);
  assert.match(frame,/startCometOpening\(false\)/);
  assert.match(frame,/LongHaulCometOpening\?\.update\(now,sceneId\)/);
  assert.match(frame,/LongHaulCometOpening\?\.isLaunching/);
  assert.match(freight,/startCometOpening\(true\)/);
  assert.doesNotMatch(freight,/isLaunching\(\)\)startCometOpening/);
  assert.match(roads,/window\.COMET_START_PROGRESS/);
  assert.match(roads,/endlessHighwayPoint\(value,progress\)/);
  assert.match(menu,/haul-comet-/);
  assert.match(menu,/LongHaulCometOpening\?\.ownsCamera/);
  assert.match(terminal,/haul-comet-/);
  assert.match(terminal,/!cometOpening/);
  assert.match(moduleSource,/function worldFov\(\)/);
  assert.match(moduleSource,/camera\.fov=worldFov\(\)/);
  assert.match(styles,/\.comet-opening-overlay/);
  assert.match(index,/styles\.css\?v=tlh-comet-opening-01/);
  assert.match(index,/bootstrap\.mjs\?v=tlh-comet-opening-01/);
});
