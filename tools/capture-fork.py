"""Capture the real opening fork from local files with Playwright and Chromium."""
import json
import os
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
ORIGIN = 'http://127.0.0.1:8162'
errors = []


def serve(route):
    path = (ROOT / unquote(urlsplit(route.request.url).path).lstrip('/')).resolve()
    if path == ROOT:
        path /= 'index.html'
    if path.is_relative_to(ROOT) and path.is_file():
        route.fulfill(path=str(path))
    else:
        route.fulfill(status=404, body='missing')


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv('CHROMIUM'),
        args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page = browser.new_page(viewport={'width': 960, 'height': 540})
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.route(ORIGIN + '/**', serve)
    page.add_init_script("""const random=Crypto.prototype.getRandomValues;
      Crypto.prototype.getRandomValues=function(a){
        if(a instanceof Uint32Array && a.length===2){
          a.set([1,parseInt('3b5b5',36)]);return a;
        }
        return random.call(this,a);
      }""")
    clean = '--clean' in sys.argv[2:]
    page.goto(ORIGIN + ('/?capture=clean' if clean else '/'), timeout=90000)
    print('Loaded',browser.version,flush=True)
    page.click('#start-btn', timeout=60000)
    page.wait_for_function("currentScene()==='driving'", timeout=240000, polling=600)
    print('Driving',flush=True)
    page.evaluate("""()=>{if(launchIntro.active)finishLaunchIntro()}""")
    page.wait_for_function('!launchIntro.active && LongHaulForest.getState().ready',timeout=120000)
    page.evaluate("""()=>{
        if(course.seed!=='haul-procedural-safe-1-3b5b5')throw Error(course.seed);
        const a=playableRoadV3Point(course,310);
        engine.n.longHaulTruck.teleport({x:a.x,y:a.y+readDynamics().suspension.travel,
          z:a.z,heading:a.heading,speed:0,groundHeight:a.y,groundNormal:groundSample({...a,y:a.y+readDynamics().suspension.travel}).normal});
    }""")
    page.wait_for_function('Math.abs(camera.position.z+289)<4 && camera.position.y<116', timeout=180000)
    page.wait_for_function("""()=>{
        const {x,z}=readTruck().position;
        return lastCellKey===Math.floor(x/CELL_SIZE)+':'+Math.floor(z/CELL_SIZE)
          && [...cellHosts.values()].some(e=>e.patch.roads.some(r=>
             r.type==='loading-shortcut' && r.a.progress>=350 && r.a.progress<380))
          && LongHaulForest.getState().visible>1000;
    }""",timeout=240000,polling=600)
    print('Fork ready',flush=True)
    for width, height in [(960,540),(1280,720)]:
        page.set_viewport_size({'width':width,'height':height})
        page.wait_for_timeout(2500)
        page.screenshot(path=OUT / f'fork-{width}.png',timeout=120000)
        data = page.evaluate("""()=>({seed:course.seed,version:course.generatorVersion,quality:settings.quality,
            hud:getComputedStyle(document.querySelector('#journey-objective')).visibility,
            three:THREE.REVISION,webgl:renderer.getContext().getParameter(renderer.getContext().VERSION),
            performance:LongHaulPerformance.getState(),rotation:camera.quaternion,sun:sun.position,scene:currentScene(),camera:camera.position,
            truck:readTruck().position,height:readTruck().groundHeight,surface:readTruck().surface,normal:readTruck().groundNormal,grounded:readTruck().grounded,body:readTruck().reactiveBody?.quaternion,forest:LongHaulForest.getState(),cel:LongHaulCelShading.getState(),
            clipped:[...document.querySelectorAll('#freight-hud *,#skill-open *')]
              .filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+1).map(e=>e.id)})""")
        # Measure only after recording timing, so probing every tire vertex
        # cannot inflate the current frame's rendering cost.
        data['wheelGapMeters'] = page.evaluate("""()=>{
            const gaps={},point=new THREE.Vector3();
            for(const wheel of truckRig.wheels){
              const tire=wheel.children.find(n=>n.name.endsWith('_tire'));
              if(!tire)continue;
              const vertex=tire.geometry.attributes.position;
              let gap=Infinity;
              for(let i=0;i<vertex.count;i++){
                point.fromBufferAttribute(vertex,i).applyMatrix4(tire.matrixWorld);
                const height=truckRenderedGroundHeight(point.x,point.z,readTruck().position.y);
                gap=Math.min(gap,point.y-height);
              }
              gaps[tire.name]=gap;
            }
            return gaps;
        }""")
        data.update(revision=os.environ.get("REVISION","working-tree"),errors=errors,chromium=browser.version)
        (OUT / f'fork-{width}.json').write_text(json.dumps(data,indent=2))
        print(width,data['truck'],data['clipped'],errors,flush=True)
        if clean and data['hud']!='hidden':
            raise RuntimeError('Capture mode did not hide objective')
        if errors or data['cel']['errors'] or data['scene']!='driving':
            raise RuntimeError('Inspect capture report')
        if '--pair' in sys.argv[2:] and not clean:
            page.evaluate("document.body.classList.add('capture-clean')")
            try:
                page.wait_for_function("""getComputedStyle(document.querySelector('#journey-objective')).visibility==='hidden'""")
                page.screenshot(path=OUT / f'clean-{width}.png',timeout=120000)
            finally:
                page.evaluate("document.body.classList.remove('capture-clean')")
    browser.close()
