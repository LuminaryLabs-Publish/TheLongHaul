import {createCourseCellDescriptor} from './cell-descriptor.mjs';
import {prepareTreeDataIncremental} from './patch-geometry.mjs';
// Bounded parallelism of the incumbent World patch preparation owner. Course
// updates reach every worker in order; one monotonically increasing request ID
// prevents stale/duplicate receipts. No shared mutable engine state in workers.
export function createPatchWorkerClient(course,{quality=true,workerCount=Math.max(1,Math.min(4,Math.floor((globalThis.navigator?.hardwareConcurrency??2)/2)))}={}){
 if(!Number.isSafeInteger(workerCount)||workerCount<1||workerCount>4)throw RangeError('Patch worker budget must be 1..4');
 let sequence=0,disposed=false,failed=false,fallbackPending=0;const pending=new Map(),workers=[];
 const fallback=(cell,requestedCourse=course)=>{fallbackPending++;return new Promise((resolve,reject)=>setTimeout(async()=>{if(disposed){reject(new Error('Retired patch generation'));return}try{resolve(await prepareTreeDataIncremental(createCourseCellDescriptor(requestedCourse,cell,{terrainSegments:requestedCourse.geography?12:16}),quality,()=>disposed))}catch(e){reject(e)}},0)).finally(()=>fallbackPending--)};
 function fail(slot){if(slot.dead)return;failed=true;slot.dead=true;try{slot.worker.terminate()}catch{};for(const [id,job] of pending)if(job.slot===slot){clearTimeout(job.timer);pending.delete(id);fallback(job.cell,job.course).then(job.resolve,job.reject)}slot.pending=0;}
 for(let i=0;i<workerCount;i++)try{const worker=new Worker(new URL('./patch-worker.mjs',import.meta.url),{type:'module'}),slot={worker,pending:0,dead:false};workers.push(slot);worker.onmessage=({data})=>{const job=pending.get(data.id);if(!job||job.slot!==slot||slot.dead||disposed)return;if(data.error){fail(slot);return}pending.delete(data.id);clearTimeout(job.timer);slot.pending--;job.resolve(data.patch)};worker.onerror=()=>fail(slot);worker.onmessageerror=()=>fail(slot);try{worker.postMessage({type:'init',course,quality});}catch{fail(slot);break}}catch{failed=true;break}
 return {updateCourse(next){if(disposed)return false;course=next;for(const slot of workers)if(!slot.dead)try{slot.worker.postMessage({type:'update-course',course})}catch{fail(slot)}return true},
 prepare(cell){if(disposed)return Promise.reject(new Error('Retired patch generation'));const slot=workers.filter(x=>!x.dead).sort((a,b)=>a.pending-b.pending)[0];if(!slot)return fallback(cell);const id=++sequence;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>fail(slot),15000);pending.set(id,{slot,cell,course,resolve,reject,timer});slot.pending++;try{slot.worker.postMessage({id,cell})}catch{fail(slot)}})},
 getState:()=>({worker:workers.some(x=>!x.dead),workers:workers.filter(x=>!x.dead).length,fallback:failed,pending:pending.size+fallbackPending}),
 dispose(){if(disposed)return;disposed=true;for(const slot of workers){slot.dead=true;try{slot.worker.terminate()}catch{}}for(const job of pending.values()){clearTimeout(job.timer);job.reject(new Error('Retired patch generation'))}pending.clear()}};
}
