import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
let creations=0,disposals=0,collisionRefreshes=0;
class Group {add(object){object.parent=this;} removeFromParent(){this.parent=null;}}
const patches=new Map();
for(const id of ['a','b','c'])patches.set(id,{cellId:id,terrain:{id},depots:[],signs:[],vegetation:[{id,position:[4,2,4],obstacleRadius:1}],rocks:[]});
const cells=[...patches.keys()].map(id=>({id,bounds:{minX:0,maxX:160,minZ:0,maxZ:160}}));
let active=[];
const context=vm.createContext({audio:null,settings:{quality:true},course:{seed:'haul-procedural-safe-proof'},
 cellHosts:new Map(), performance:{now:()=>0}, WORLD_ID:'fixture',
 engine:{n:{coreWorld:{getActiveCells:()=>active,getWorldDefinition:()=>true}}},
 preparation:{takeReady(){},takeReleased(){},hasPatch:id=>patches.has(id),getPatch:id=>patches.get(id)},
 THREE:{Group},cellRoot:new Group(),createTerrainMesh(){creations++;return {mesh:new Group(),geometry:{dispose(){disposals++;}}}},
 batches:{removeCell(){},replaceCell(){}},flushBatch(){},worldObserver:()=>({position:{x:0,z:0}}),
 roadSceneryPositionAllowed(){collisionRefreshes++;return true;},hashText:()=>1});
vm.runInContext(readFileSync(new URL('../src/app/app-chunk-5.js',import.meta.url),'utf8'),context);
context.setCellStreamingTargets(cells);context.reconcileCells(3);
assert.equal(creations,3);assert.equal(collisionRefreshes,0);
const mesh=context.cellHosts.get('b').terrain.mesh;
active=[cells[1],cells[2]];
context.setCellStreamingTargets(active);context.refreshActiveWorldCells();
// One budget slot must promote the active cell before evicting non-active a.
context.reconcileCells(1);
assert.equal(context.cellHosts.get('b').terrain.mesh,mesh);
assert.ok(context.cellHosts.has('a'));
assert.equal(creations,3);assert.equal(disposals,0);
assert.deepEqual(Array.from(context.obstacleCandidates({x:4,z:4}),x=>x.id),['b']);
context.reconcileCells(3);
assert.equal(creations,3);assert.equal(disposals,1);
assert.deepEqual(Array.from(context.obstacleCandidates({x:4,z:4}),x=>x.id),['b','c']);
assert.equal(collisionRefreshes,2);
active=[];context.refreshActiveWorldCells();context.setCellStreamingTargets([]);context.reconcileCells(3);
assert.equal(disposals,3);assert.equal(context.obstacleCandidates({x:4,z:4}).length,0);
console.log('PASS active-first promotion, terrain reuse and single ownership, collider visibility, stale eviction');
