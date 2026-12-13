"""Run from the game root. Scripted controls, 60 Hz game time, sparse WebGL observations. No frame-rate claims."""
import json,base64,subprocess
import os
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright

root = Path.cwd()
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
origin = 'http://127.0.0.1:8162'


def serve(route):
    path = (root / unquote(urlsplit(route.request.url).path).lstrip('/')).resolve()
    if path.is_relative_to(root) and path.is_file():
        route.fulfill(path=str(path))
    else:
        route.fulfill(status=404, body='missing')


live=os.getenv('LIVE')=='1'
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=not live,
                                 executable_path=os.getenv('CHROMIUM'),
                                 args=[] if os.getenv("GPU") else ["--enable-unsafe-swiftshader","--use-angle=swiftshader"])
    seconds=int(os.getenv('FILM_SECONDS','0'))
    if not 0<=seconds<=300:raise ValueError('Expected 0–300 seconds')
    if browser.is_connected():
        small=bool(os.getenv('LOW_REVIEW'))
        page = browser.new_page(viewport=dict(width=640,height=360) if small else dict(width=960,height=540))
        page.route(origin + '/**', serve)
        errors = []
        page.on('pageerror', lambda e: (errors.append(str(e)), print(e, flush=True)))
        page.on('console', lambda m: print(m.text[:200],flush=True) if m.type=='error' else None)


        page.goto(origin+'/index.html?'+os.getenv('ENV_QUERY',''))
        page.wait_for_function('window.__longHaulBooted && window.LongHaulForest?.ready',timeout=150000)
        if small:page.evaluate("()=>{settings.quality=false;settings.reducedEffects=true;settings.graphicsQuality='Low'}")
        if os.getenv("NORMAL_START"):page.click("#start-btn")
        else:page.evaluate("""()=>{
          const region=new URLSearchParams(location.search).get('region');
          const seed=LongHaulRegions.endlessSeed('haul-procedural-safe-1pj7o64-1dsdjm6',region);
          startGeneration(seed,false,'start');
        }""")
        page.wait_for_function("currentScene()==='driving'&&launchIntro.active",timeout=180000)
        page.evaluate("""()=>{
          finishLaunchIntro(true);
          const step=preTickDriving;
          window.samples=[];
          preTickDriving=function(dt){
            const t=readTruck(),p=t.position,s=endlessHighwayProgress(course,p);
            const q=endlessHighwayPoint(course,s+16+Math.max(0,t.speed)*.48,0);
            const angle=Math.atan2(q.x-p.x,q.z-p.z)-t.heading;
            const e=Math.atan2(Math.sin(angle),Math.cos(angle))*2.1-(t.yawRate||0)*.55;
            keys.KeyW=t.speed<11;keys.KeyS=t.speed>13;
            settings.steering=100*Math.min(.38,Math.abs(e));keys.KeyA=e>0;keys.KeyD=e<0;
            samples.push([performance.now(),s,t.speed,readRun().rawTime,t.grounded,instanceMeshes.grass?.count,dt,p.x,p.z,t.heading,t.bodyRoll,e,p.y,t.groundHeight,t.rollAngle,t.rolloverExposure,t.yawRate,t.steeringAngle]);
            return step(dt);
          };
        }""")
        page.evaluate("""movie=>{
          const raf=requestAnimationFrame.bind(window);
          const render=renderer.render.bind(renderer);
          let output=true;
          renderer.render=(...args)=>{ if(output){
              const result=render(...args);
              if(movie===true && args[0]===scene)window.shot=renderer.domElement.toDataURL('image/jpeg',.96);
              return result;
            } };
          window.requestAnimationFrame=fn=>fn===frame?0:raf(fn);
          window.advance=n=>{
            for(let k=0;k<n;k++){
              output=k===n-1 && (movie || (samples.length<130 || samples.length%1800<125) || readTruck().tipped);
              frame(previous+1000/60);
              if(frameFailed||readTruck().tipped||currentScene()!=='driving')break;
            }
            return [samples.length,samples.at(-1),readRun().status,currentScene(),frameFailed,readTruck().tipped,meters.get('fuel').value,meters.get('truck-condition').value,cellHosts.size,LongHaulWorldContact.getState().lastImpact,arcadeEventHistory.slice(-1)];
          };
        }""",'live' if live else bool(seconds))
        page.wait_for_timeout(500)
        if not os.getenv("SHOW_HUD"):page.add_style_tag(content="body.driving #game-stage > :not(canvas),body.driving > :not(#game-stage) {display:none!important}")
        if live:
            if seconds:raise ValueError('Choose live playback or film export')
            page.evaluate('''async()=>{
              const start=performance.now();
              for(let i=0;i<9000;i++){
                do {await new Promise(requestAnimationFrame)} while(performance.now()-start < i*1000/30);
                const d=advance(2);
                if(d[2]!=='running'||d[3]!=='driving'||d[4]||d[5])throw Error(JSON.stringify(d));
              }
            }''')
        if seconds:
            step=2
            for i in range(seconds*30):
                data,shot=page.evaluate("n=>{window.shot=null;return [advance(n),window.shot]}",step)
                if i%10==0:print(i,data,flush=True)
                if not shot or errors or data[2]!='running' or data[3]!='driving' or data[4] or data[5]:raise RuntimeError(data)
                (out/f'frame-{i:05}.jpg').write_bytes(base64.b64decode(shot.split(',')[1]))
            subprocess.run(['ffmpeg','-loglevel','error','-n','-framerate','30','-i',str(out/'frame-%05d.jpg'),'-frames:v',str(seconds*30),'-c:v','libx264','-crf','16','-pix_fmt','yuv420p',str(out/'highway.mp4')],check=True)
        limit=int(os.getenv('REVIEW_STEPS','151'))
        if not 1<=limit<=151:raise ValueError('Steps must be between 1 and 151')
        if not seconds and not live:
            # Keep software capture buffers bounded in low-memory QA hosts.
            probes=page.context.new_cdp_session(page)
        for i in range(0 if seconds or live else limit):
            if i%10==0:
                probes.send("HeapProfiler.collectGarbage")
                print("heap",probes.send("Runtime.getHeapUsage"),page.evaluate("()=>({...renderer.info.memory,programs:renderer.info.programs.length})"),flush=True)
            data=page.evaluate("n=>advance(n)",120)
            print(i,data,flush=True)
            if i%15==0:
                print('region',page.evaluate('()=>{const r=LongHaulEnvironment;return [r.a.id,r.b.id,r.t,r.current?.name,document.querySelector("#regional-progress")?.textContent]}'),flush=True)
            if i%15==0 or data[5] or data[2]!='running':page.screenshot(path=out/f'{i:04}.jpg',quality=94,timeout=60000)
            if data[2]!='running' or data[3]!='driving' or data[4] or data[5] or errors:break
            page.wait_for_timeout(50)
        (out/'samples.json').write_text(json.dumps(page.evaluate('samples')))
        if errors:raise RuntimeError(errors)
        if not live and not seconds:
            if data[2]!='running' or data[3]!='driving' or data[4] or data[5] or data[1][3]<limit*2-.15:
                raise RuntimeError(data)
        browser.close()
