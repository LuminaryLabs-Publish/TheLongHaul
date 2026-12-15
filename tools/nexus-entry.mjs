// Resolve the public package exports of the pinned NexusEngine checkout.
// Keep the host's historical names without overriding the engine's kit IDs.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
export function nexusEntry(root){
 const pkg=JSON.parse(readFileSync(resolve(root,'package.json')));
 const entry=key=>JSON.stringify(resolve(root,pkg.exports[key]));
 const domain=key=>entry('./domains/'+key);
 const kits=[
  ['CameraKit','camera/control','camera'],
  ['SceneKit','world/scene','scene'],
  ['WorldDomain','world','world'],
  ['DataKit','runtime/data','data'],
  ['InputKit','interaction/input','input'],
  ['SimulationKit','simulation/runtime','simulation'],
  ['TransactionLedgerKit','runtime/transaction','transaction'],
  ['GraphicsKit','render/batch','renderBatch','RenderBatchKit']
 ];
 const aliases=Object.fromEntries(kits.map(([name,,api])=>['core'+name.replace(/(Kit|Domain)$/,''),api]));
 return [
  'export {solveCoupled} from '+domain('physics/solver')+';',
  'export {detectBroadPhase} from '+domain('physics/detection')+';',
  'export {defineResource,defineEvent,defineDomainServiceKit} from '+entry('.')+';',
  'import {createSpatialKit} from '+domain('spatial')+';',
  'import {createEngine as create} from '+entry('.')+';',
  'export {createDataSchema} from '+domain('runtime/data')+';',
  'export {createCurvedHorizonSurface,createFlatWorldSurface,createQuadtreePartition,createUniformGridPartition,createWorldPatchPreparationController,defineWorldEffectProvider,createSemanticWorldFeatureHandler as createSemanticWorldFeatureKit} from '+domain('world')+';',
  // Contact bursts must not retain a complete copy of every preceding ledger.
  'import {createTransactionLedgerKit} from '+domain('runtime/transaction')+';',
  'export const createCoreTransactionLedgerKit=config=>createTransactionLedgerKit({eventState:"delta",...config});',
  ...kits.filter(([name])=>name!=='TransactionLedgerKit').map(([name,path,,actual=name])=>'export {create'+actual+' as createCore'+name+'} from '+domain(path)+';'),
  'const aliases='+JSON.stringify(aliases)+';',
  `export function createEngine(options){
     const kits=options?.kits??[];
     const requires=token=>kits.some(kit=>kit.requires?.includes(token));
     const dependencies=[];
     if(requires('n:spatial'))dependencies.push(createSpatialKit());
     const engine=create({...options,kits:[...dependencies,...kits]});
     for(const [name,key] of Object.entries(aliases)){
       if(engine.n?.[key])Object.defineProperty(engine.n,name,{get:()=>engine.n[key]});
     }
     return engine;
   }`
 ].join('\n');
}
