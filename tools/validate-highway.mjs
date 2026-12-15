// Isolated local profile. Exercise the actual menu, inputs, AI, run ledger and
// storage. The distance fixture moves through the route to expedite encounters.
// --logic skips drawing after the title. It cannot measure GPU performance.
import assert from 'node:assert/strict';
import {serveProject,loadBrowser} from './validate-gameplay.mjs';
import {rivals} from '../src/game/rival-encounter-kit.mjs';
const logic=process.argv.includes('--logic');
const server=await serveProject();
let browser;
try {
  ({browser}=await loadBrowser());
  const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:830,height:410}});
  const errors=[];
  page.on('pageerror',error=>{errors.push(String(error));console.error(error)});
  page.setDefaultTimeout(120000);
  await page.addInitScript(()=>{
    window.testPad=[];
    Object.defineProperty(navigator,'getGamepads',{value:()=>[{
      mapping:'standard',axes:[0,0],buttons:Array.from({length:17},(_,i)=>({
        pressed:window.testPad.includes(i),value:+window.testPad.includes(i)
      }))
    }]});
    sessionStorage.setItem('long-haul-intro-credits-seen-v1','1');
    localStorage.setItem('longhaul-launch-seen-v1','1');
    localStorage.setItem('the-long-haul-settings-v2',JSON.stringify({
      sound:false,steering:100,quality:false,graphicsQuality:'Low',reflections:'Low',
      renderResolution:'Performance',reducedEffects:true,motion:false
    }));
  });
  const ready=()=>page.waitForFunction(()=>window.__longHaulBooted);
  const tap=a=>page.locator('#touch-controls [data-action='+a+']').tap();
  const pad=(...buttons)=>page.evaluate(values=>{window.testPad=values;LongHaulRoadtrip.poll()},buttons);
  await page.goto(server.url,{waitUntil:'domcontentloaded'});
  await ready();await page.bringToFront();
  if(logic)await page.evaluate(()=>{renderer.render=()=>{};RoadPaint.frame=()=>{};RoadPaint.mirror=()=>{}});
  await page.locator('#start-btn').click();
  await page.waitForFunction(()=>generation?.ready||generation?.error||currentScene()==='driving');
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>currentScene()==='driving'&&!launchIntro.active&&readRun().rawTime>.05);
  await tap('abilityQ');await tap('abilityE');
  await page.waitForFunction(()=>Highway.state().timers.nitro>0&&Highway.state().timers.frame>0);
  await tap('pause');await page.locator('#inspect-skills').tap();
  await page.locator('[data-key="disc2"]').tap();await page.locator('[data-key="equip"]').tap();
  await page.locator('[data-key="resume"]').tap();
  await page.locator('#resume-btn').tap();
  await page.waitForFunction(()=>!simulationFrozen());
  assert.deepEqual(await page.evaluate(()=>Highway.state().slots),{q:'drift',e:'frame'});
  await pad(4,7);await page.waitForFunction(()=>Highway.state().timers.drift>0);await pad();
  await pad(9);await page.waitForFunction(()=>currentScene()==='paused');
  await page.evaluate(()=>LongHaulRoadtrip.poll());
  assert.equal(await page.evaluate(()=>currentScene()),'paused');
  await pad();await pad(9);await page.waitForFunction(()=>currentScene()==='driving');await pad();
  // Let the two timers expire without advancing the truck toward an unattended gate.
  await page.evaluate(()=>{for(let i=0;i<1800;i++)Highway.step(1/120)});
  await pad(4,5);await page.waitForFunction(()=>Highway.state().timers.drift>0&&Highway.state().timers.frame>0);await pad();
  console.log('Touch, skill change, controller pause, resume and simultaneous bumpers passed');
  const result=await page.evaluate(()=>{
    let distance=0;
    const go=d=>{
      for(;distance<d;distance+=2){
        if(distance%120===0)advancePlayableRoadV3Course(course,distance);
        const point=playableRoadV3Point(course,distance);
        freightJourney.tick({active:true,progress:distance,dt:1/12,speed:24,grounded:true,
          position:point,heading:point.heading,cargoCondition:100,truckCondition:100,collisionCount:0});
      }
      freightState=freightJourney.getState();
      const p=playableRoadV3Point(course,d);
      engine.n.longHaulTruck.teleport({x:p.x,y:p.y+.92,z:p.z,heading:p.heading,speed:21,
        groundHeight:p.y,surface:'road'});
      engine.n.longHaulTruck.setCargo({profileId:'standard',massKg:3100});
      engine.tick(0);
      Highway.step(1/120);
    };
    const encounters=[];
    for(let i=0;i<5;i++){
      const start=i*10000;
      go(start+7100);go(start+8040);
      for(let j=0;j<120;j++)Highway.step(1/120);
      const {driver,gap,tour}=Highway.state();
      if(!driver||tour.phase!=='race'||!Number.isFinite(gap))throw Error('Pursuit missing at '+start);
      // Move the freight rig into a qualifying lead. The actual rival continues
      // to pursue on the shared road and the director times the win.
      go(start+8650);
      for(let j=0;j<620;j++)Highway.step(1/120);
      encounters.push({driver,phase:Highway.state().tour.phase});
    }
    go(50040);
    return {encounters,tier:Highway.state().tour.tier,reputation:skillProgression.snapshot().road.reputation};
  });
  console.log(result);
  assert.deepEqual(result.encounters,rivals.map(r=>({driver:r.name,phase:'won'})));
  assert.equal(result.tier,1);
  assert.deepEqual(result.reputation,[1,1,1,1,1]);
  await page.reload({waitUntil:'domcontentloaded'});await ready();
  const restored=await page.evaluate(()=>[currentScene(),skillProgression.snapshot().road]);
  assert.equal(restored[0],'title');assert.deepEqual(restored[1].reputation,result.reputation);
  assert.deepEqual(restored[1].slots,{q:'drift',e:'frame'});
  assert.equal(restored[1].receipts.length,5);
  assert.deepEqual(errors,[]);
  console.log('Reload kept exactly five receipts and returned to title.',{logic});
} finally {
  await browser?.close();
  await server.close();
}
