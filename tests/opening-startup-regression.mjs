import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const load=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('new runs select the procedural-safe opening; historic seeds remain unchanged',()=>{
 const host=load('src/app/app-chunk-5.js'),adapter=load('src/game/road-v3-playable-course.mjs');
 assert.match(host,/let seed=`haul-procedural-safe-pass1-\$\{/);
 assert.match(adapter,/seed\.startsWith\('haul-terminal-direct-'\)/);
 assert.match(adapter,/if\(directTerminal&&index===3\)continue/);
});
test('Play starts fresh and the career ledger excludes playable state',()=>{
 const host=load('src/app/app-chunk-20.js');
 const careerOnly=Function(host.slice(host.indexOf('function careerOnly'),host.indexOf('function readFreightCheckpoint'))+'return careerOnly')();
 const save={cash:73,upgrades:{engine:2},freightReceipts:[{highWaterProgress:800}],freightJourney:{revision:4,terminal:false,journey:{sessionId:'abc',generatorVersion:'v3',seed:'old'},truck:{},run:{},meters:{}}};
 const result=careerOnly(save);
 assert.deepEqual(result,{cash:73,upgrades:{engine:2},freightReceipts:[{highWaterProgress:800}],freightLedger:{revision:4,terminal:false,journey:{sessionId:'abc',generatorVersion:'v3'}}});
 assert.doesNotMatch(load('src/app/app-chunk-11.js'),/resume.click/);
 assert.match(host,/JSON.stringify\(careerOnly\(result.save\)\)/);
});
