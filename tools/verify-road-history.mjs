// Optional historical check. Requires the two original commits locally.
import {execFileSync} from 'node:child_process';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createEndlessHighway} from '../src/game/endless-highway.mjs';
import {createPlayableRoadV3Course} from '../src/game/road-v3-playable-course.mjs';

const runtime=[process.platform,process.arch,process.version,process.versions.v8].join('/');
const proof=JSON.parse(readFileSync('game/fixtures/road-runtime-proofs.json'))[runtime];
const revisions={v2:'38d9f93f4da72bf82c42c1ee7322b716e99bc0b1',v3:'67de504ab84189658f5e32b5de73d58f616ce946'};
const {roads}=JSON.parse(readFileSync('game/fixtures/freeze-proofs.json'));
for(const [version,rev] of Object.entries(revisions)){
  const dir=mkdtempSync(join(tmpdir(),'haul-check-'));
  try{
    const archive=execFileSync('git',['archive',rev,'src/game',...(version==='v3'?['game']:[])],{maxBuffer:32*1024*1024});
    execFileSync('tar',['-x','-C',dir],{input:archive});
    const v2=version==='v2';
    const module=await import(pathToFileURL(join(dir,'src/game',v2?'endless-highway.mjs':'road-v3-playable-course.mjs')));
    const historical=v2?module.createEndlessHighway:module.createPlayableRoadV3Course;
    const current=v2?createEndlessHighway:createPlayableRoadV3Course;
    for(const key of Object.keys(roads).filter(k=>k.startsWith(version+':'))){
      const pieces=key.split(':').slice(1),progress=Number(pieces.pop()),seed=pieces.join(':');
      const before=JSON.stringify(historical(seed,{progress}));
      assert.ok(before===JSON.stringify(current(seed,{progress})),key);
      const hash=createHash('sha256').update(before).digest('hex');
      if(proof)assert.equal(hash,proof.roads[key]);
      console.log(rev.slice(0,7),key,hash);
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
}
