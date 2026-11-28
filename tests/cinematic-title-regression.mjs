import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('src/app/menu-attract-host.js'),world=read('src/app/app-chunk-6.js'),presentation=read('src/app/visual-presentation.js'),markup=read('index.html'),css=read('styles.css');
// Preserve actual semantic controls and responsive menu arrangement.
assert.match(presentation,/LongHaulMenuPresentation/);
assert.match(presentation,/titleActions/);
assert.match(presentation,/background-image':'none'/);
assert.match(presentation,/menuButtons\s*=\s*menuItems\.map/);
assert.match(presentation,/window\.addEventListener\('resize',arrangeTitle/);
assert.doesNotMatch(presentation,/\.replaceWith\(.*start-btn/);
assert.match(markup,/id="start-btn"[^>]*type="button"/);
assert.match(markup,/id="campaign-coming-soon"[^>]*disabled/);
assert.match(markup,/id="settings-btn"[^>]*type="button"/);
assert.match(markup,/class="title-wordmark" role="heading"/);
assert.match(markup,/style="visibility:hidden"/);
assert.doesNotMatch(markup,/title-art-button|art\/menu\/logo\.webp|href="\.\/campaign\.html#garage"/);
assert.match(presentation,/visibility:'visible'/);
assert.match(css,/button:disabled \.title-action-content\{opacity:\.48\}/);
assert.match(css,/body:not\(\.preview-world-visible\)/);
// No duplicate preview renderer, patch scheduler or save authority.
assert.doesNotMatch(source,/createPatchWorkerClient|createTerrainMesh|_lhRoadMesh|createEnvironmentTileRenderer|renderPreview|new THREE\.Group|requestAnimationFrame\(|localStorage\.setItem|sessionStorage\.setItem|engine\.tick\(|finishBoot/);
assert.match(world,/prepareWorldComposition\(course\)/);
assert.match(world,/activatePreparedWorld\(course,generation.initialCells,generation.initialPatches\)/);
assert.match(world,/if\(generation.adoptedWorld\)return/);
const flags=new Set(),ctx={console:{warn(){}},document:{body:{classList:{add:(...x)=>x.forEach(v=>flags.add(v)),remove:(...x)=>x.forEach(v=>flags.delete(v))}}},window:{__longHaulBooted:true,matchMedia:()=>({matches:false}),LongHaulForest:{getState:()=>({status:'active',visible:50})}},course:null,preparation:null,truckRig:null,generation:null,freightResumeCheckpoint:null,campaignLaunch:null,settings:{quality:'high',motion:true},WORLD_ID:'test',CELL_SIZE:160,ACTIVE_RADIUS:1,ROAD_V3_VERSION:'v3',runSerial:0,runKey:'',resultTransitioned:false,lossTransitioned:false,lastDeliverySequence:0,lastPenaltyCount:0,activeContacts:new Set(),preloadedRouteCells:[],lastCellKey:'',cellHosts:new Map(),cellRoot:{visible:false},dynamicRoot:{visible:false},horizonRoot:{visible:false}};
let view='title',saved=null,created=0,disposed=0,streams=0,horizons=0,clouds=0,frames=0,saves=0,physics=0,nextSeed=0,worldDefinition=null,prepared=0,builds=0;
const canonicalTruck={position:{x:700,y:0,z:0},heading:1};
const cameraPos={set(x,y,z){this.value=[x,y,z]}};ctx.camera={position:cameraPos,lookAt(){},updateProjectionMatrix(){}};
const makeRig=()=>({root:{position:{set(){}},rotation:{set(){}},visible:false}});
Object.assign(ctx,{currentScene:()=>view,readTruck:()=>canonicalTruck,readFreightCheckpoint:()=>saved,newSeed:()=>`haul-procedural-safe-${++nextSeed}`,generateEndlessCourse:(seed,checkpoint)=>({seed,generatorVersion:'v3',packageId:seed,origin:{x:checkpoint?.x??0,z:0,heading:0}}),terrainHeight:()=>0,cellFromCoordinates:(x,z)=>({id:`${x}:${z}`,x,z}),createPatchWorkerClient:()=>{created++;return{prepare:async c=>{prepared++;return{cellId:c.id,coordinates:[c.x,c.z]}},getState:()=>({workers:4,pending:0}),dispose(){disposed++}}},createLongHaulPatchPreparation:()=>({prime(){}}),N:{createUniformGridPartition:()=>({}),createFlatWorldSurface:()=>({})},engine:{n:{coreScene:{getCurrentScene:()=>({id:view})},coreWorld:{getWorldDefinition:()=>worldDefinition,registerWorld:d=>{worldDefinition=d},setFocus(){},updateWorld(){}}}},createProvider:()=>({}),refreshActiveWorldCells(){},setCellStreamingTargets:c=>{for(const cell of c)ctx.cellHosts.set(cell.id,{id:cell.id})},reconcileCells(){},registerHorizonWorld(){},buildTruck:()=>{builds++;ctx.truckRig=makeRig()},updateWorldStreaming:()=>streams++,updateHorizonWorld:()=>horizons++,updateCloudLayers:()=>clouds++,arcadeVisualFrame:()=>frames++,transition:()=>{view='generating'},$:()=>({}),seedCode:s=>s,updateLoadingUi(){},clearWorld:()=>{vm.runInContext('patchClient?.dispose();patchClient=null;menuWorld=null',context);ctx.course=ctx.preparation=ctx.truckRig=null;ctx.cellHosts.clear();worldDefinition=null;flags.clear()},console:{warn(){}}});
const context=vm.createContext(ctx);
const shared=world.slice(world.indexOf('let menuWorld=null'),world.indexOf('function createResolvedCoursePatch'));
vm.runInContext(shared,context);
vm.runInContext(source,context);
const get=expression=>vm.runInContext(expression,context),tick=t=>ctx.arcadeVisualFrame(t),settle=async()=>{await get('menuWorld.promise')};
const api=ctx.window.LongHaulTitleAttract;
tick(0);await settle();tick(100);
assert.equal(created,1);assert.equal(prepared,9);assert.equal(builds,1);assert.equal(api.getState().sharedWorld,true);assert.equal(api.getState().active,true);assert.equal(api.getState().meshCount,9);assert.equal(api.getState().workers,4);assert.equal(ctx.cellRoot.visible&&ctx.dynamicRoot.visible&&ctx.horizonRoot.visible,true);assert.equal(flags.has('preview-world-visible'),true);assert.equal(get('worldPresentationActive()'),true);assert.notEqual(get('worldObserver()'),canonicalTruck);
const firstCourse=ctx.course,firstWorker=get('patchClient'),firstPrep=ctx.preparation,firstRig=ctx.truckRig,firstCells=[...ctx.cellHosts.values()];
assert.equal(api.getLaunchSeed(),firstCourse.seed);assert.equal(api.getLaunchSeed(),firstCourse.seed);tick(200);assert.equal(created,1);assert.ok(streams>0&&horizons>0&&clouds>0);
ctx.settings.motion=false;tick(300);const camera=JSON.stringify(cameraPos.value);tick(400);assert.equal(JSON.stringify(cameraPos.value),camera);ctx.settings.motion=true;
assert.equal(get('menuWorldMatches(menuWorld.seed,null)'),true);assert.equal(get('menuWorldMatches("different",null)'),false);assert.equal(get('menuWorldMatches(menuWorld.seed,{x:1})'),false);ctx.settings.quality='low';assert.equal(get('menuWorldMatches(menuWorld.seed,null)'),false);ctx.settings.quality='high';
ctx.startGeneration(api.getLaunchSeed());assert.equal(view,'generating');assert.equal(ctx.generation.adoptedWorld.course,firstCourse);assert.equal(get('patchClient'),firstWorker);assert.equal(ctx.preparation,firstPrep);assert.equal(ctx.truckRig,firstRig);assert.deepEqual([...ctx.cellHosts.values()],firstCells);assert.equal(disposed,0);const beforeStreams=streams;tick(500);assert.equal(streams,beforeStreams);assert.equal(api.getState().adopted,1);
// The actual Ready phase releases cinematic observation to the unchanged player.
get('menuWorld=null');view='driving';tick(600);assert.equal(api.getState().active,false);assert.equal(get('worldObserver()'),canonicalTruck);assert.equal(saves,0);assert.equal(physics,0);assert.equal(disposed,0);
ctx.clearWorld(true);ctx.generation=null;view='title';saved={journey:{seed:'haul-procedural-safe-saved'},x:160};tick(700);await settle();tick(800);assert.equal(ctx.course.seed,saved.journey.seed);assert.equal(get('worldObserver().position.x'),160);assert.equal(get('menuWorldMatches(menuWorld.seed,readFreightCheckpoint())'),true);assert.notEqual(api.getLaunchSeed(),saved.journey.seed);assert.equal(created,2);
// Changing the checkpoint identity prevents resource adoption; generation clears it.
ctx.freightResumeCheckpoint={...saved,x:320};ctx.startGeneration(saved.journey.seed);assert.equal(ctx.generation.adoptedWorld,null);assert.equal(disposed,2);assert.equal(ctx.course,null);assert.equal(get('patchClient'),null);
// A late patch cannot register an obsolete world after teardown.
ctx.generation=null;view='title';saved=null;let release;const pending=new Promise(r=>{release=r});const realClient=ctx.createPatchWorkerClient;ctx.createPatchWorkerClient=()=>({prepare:()=>pending,getState:()=>({workers:4}),dispose(){disposed++}});tick(900);const old=get('menuWorld.promise');ctx.clearWorld(true);release({cellId:'old',coordinates:[0,0]});assert.equal(await old,false);assert.equal(worldDefinition,null);assert.equal(ctx.course,null);ctx.createPatchWorkerClient=realClient;
// Optional menu-frame failure never blocks the upstream render frame.
tick(1000);await settle();ctx.updateWorldStreaming=()=>{throw Error('fixture failure')};const oldFrames=frames;tick(1100);assert.equal(frames,oldFrames+1);assert.equal(api.getState().error,'Error: fixture failure');assert.equal(ctx.course,null);assert.equal(saves,0);assert.ok(prepared>=18);
console.log('PASS unified title world: shared composition, worker/cell/rig identity, saved seed, read-only observation, reduced motion, single pump, stale work rejection and failure isolation');
