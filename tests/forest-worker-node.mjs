import {parentPort,workerData} from 'node:worker_threads';
globalThis.self={postMessage:(...a)=>parentPort.postMessage(...a)};
await import(workerData.entry);
parentPort.on('message',data=>self.onmessage({data}));
