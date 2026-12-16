let creditsReturn="title";
$("#credits-btn").addEventListener("click",()=>{creditsReturn="title";transition("credits")});
$("#pause-credits-btn").addEventListener("click",()=>{creditsReturn="paused";transition("credits")});
$("#credits-back-btn").addEventListener("click",()=>transition(creditsReturn==="paused"?"pause":"back"));
$("#start-btn").addEventListener("click", () => {
  if (currentScene() !== "title" || pendingSceneTransition) return;
  audio.ensure();
  window.longHaulContract = "standard";
  startGeneration(window.LongHaulTitleAttract?.getLaunchSeed?.()??newSeed(), false, "start");
});
$("#how-btn").addEventListener("click", () => transition("how"));
$("#settings-btn").addEventListener("click", () => {
  settingsReturn = "title";
  transition("settings");
});
$("#how-back-btn").addEventListener("click", () => transition("back"));
$("#settings-back-btn").addEventListener("click", () => {
  saveSettings();
  transition(settingsReturn === "paused" ? "pause" : "title");
});
$("#sound-switch").addEventListener("click", () => {
  settings.sound = !settings.sound;
  applySettings();
  audio.ensure();
});
$("#quality-switch").addEventListener("click", () => {
  settings.quality = !settings.quality;
  applySettings();
});
$("#motion-switch").addEventListener("click", () => {
  settings.motion = !settings.motion;
  applySettings();
});
$("#hit-stop-range").addEventListener("input",event=>{settings.hitStop=clamp(Number(event.target.value)/100,0,1);saveSettings();});
$("#steer-range").addEventListener("input", (event) => {
  settings.steering = finite(event.target.value, 100);
});
$("#resume-btn").addEventListener("click", resumeGame);
// Restart uses the same checked retry flow as the delivery-result screen.
$("#pause-restart-btn").addEventListener("click", () => {
  if (currentScene() !== "paused" || pendingSceneTransition || !course) return;
  retrySame();
});
$("#pause-settings-btn").addEventListener("click", () => {
  settingsReturn = "paused";
  transition("settings");
});
$("#pause-title-btn").addEventListener("click", goTitle);
$("#result-retry-btn").addEventListener("click", retrySame);
$("#result-new-btn").addEventListener("click", () => {
  if (arcadeCampaign()) location.href = "./campaign.html";
  else newCourse();
});
$("#result-title-btn").addEventListener("click", () => {
  if (arcadeCampaign()) location.href = "./campaign.html";
  else goTitle();
});
$("#loss-retry-btn").addEventListener("click", retrySame);
$("#loss-new-btn").addEventListener("click", () => {
  if (arcadeCampaign()) location.href = "./campaign.html";
  else newCourse();
});
$("#loss-title-btn").addEventListener("click", () => {
  if (arcadeCampaign()) location.href = "./campaign.html";
  else goTitle();
});
function showBootError(error) {
  console.error(error);
  window.LongHaulStartup?.fail(error);
  window.LongHaulAsyncLoading?.fail(error);
  $("#boot-error").textContent = String(error?.message ?? error);
  $("#boot-failure").classList.add("show");
}
function resize() {
  const stage = document.getElementById("game-stage") || document.documentElement;
  const { width: rawWidth, height: rawHeight } = stage.getBoundingClientRect();
  const width = Math.max(1, Math.round(rawWidth)), height = Math.max(1, Math.round(rawHeight));
  const pixelBudget = {Low:1036800,Medium:1600000,High:2304000}[settings.graphicsQuality] ?? 2304000;const resolutionLimit={Performance:.7,Balanced:1,Sharp:1.25}[settings.renderResolution] ?? 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, resolutionLimit, Math.sqrt(pixelBudget / (width * height))));
  renderer.setSize(width, height, false);
  camera.fov=settings.fov??58;camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();
applySettings();
const settingsNativeUI=window.createLongHaulSettingsUI?.({THREE,renderer,settings,currentScene,saveSettings,applySettings,resize,audio,camera,onBack:()=>$("#settings-back-btn").click(),onCreditsBack:()=>$("#credits-back-btn").click()});
window.LongHaulSettingsUI=settingsNativeUI;
window.render_game_to_text = () => {
  const truck = readTruck(), run = readRun();
  return JSON.stringify({ scene: currentScene(), mode: arcadeCampaign() ? "campaign" : "endless", coordinates: "meters; x east, y up, z south; heading 0 faces +z", player: { position: truck.position, velocity: truck.velocity, heading: truck.heading, speed: truck.speed, normalTopSpeed: readDynamics().maximumForwardSpeed, grounded: truck.grounded, tipped: truck.tipped, landingSequence: truck.landingSequence, lastLanding: truck.lastLanding }, run: { status: run.status, distance: run.distance, time: run.rawTime, recoveryCount: run.recoveryCount }, fuel: meters.get("fuel")?.value, presentation: { contactShape: truck.contactShape, contactRadius: truck.contactRadius, lean: truckRig?.leanPivot.rotation.z, clearance: truckRig?.grounding.minimumClearance, scraping, sparks: scrapeLife.filter((n) => n > 0).length }, boost: { ...forwardBoost.snapshot(), visualStrength: boostVisualStrength, streaks: boostStreaks.visible }, cinematic: { ...launchIntro }, risk: arcadeScore.snapshot(), encounters: { label: arcadeEventLabel, planned: arcadeEncounters.length, active: arcadeEncounterHosts.size, rampsUsed: arcadeUsedRamps.size, propsBroken: arcadeBrokenProps.size, traffic: arcadeVehicles.filter((v) => v.active).length }, weather: { rain: arcadeWeatherAmount, time: arcadeWeatherTime }, skills: skillSnapshot(), freight: window.LongHaulFreight?.getState(), events: arcadeEventHistory.slice(-16), loading: generation && !generation.ready ? generation.cursor : null });
};
window.__longHaulRuntimeReady = true;
window.LongHaulStartup?.runtimeReady();
transition("ready");
const performanceStats = createPerformanceStats();
let previous = performance.now(), scheduled = previous, lastHud = -Infinity, lastMap = -Infinity, frameFailed = false;
window.LongHaulPerformance = { reset: () => performanceStats.reset(), getState: () => ({ ...performanceStats.snapshot(), scene: currentScene(), cells: cellHosts.size, horizonCells: horizonHosts.size, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, patches: preparation?.getStats(), worker: patchClient?.getState(), streamingPending: cellRealizeQueue.length + cellDecorationQueue.length }) };
window.addEventListener("blur", () => {
  for (const key of Object.keys(keys)) keys[key] = false;
  pressed.clear();
  forwardBoost.clearTaps();
  if(currentScene() === "driving" && !simulationFrozen()) pauseGame();
});
document.addEventListener("visibilitychange", () => {
  previous = scheduled = performance.now();
  if (document.hidden && currentScene() === "driving" && !simulationFrozen()) pauseGame();
});
const roadClock=RoadPhysics.drivingClock();
function frame(now) {
  if (frameFailed) return;
  requestAnimationFrame(frame);
  if (document.hidden) {
    previous = scheduled = now;
    return;
  }

  window.LongHaulRoadtrip?.poll();
  const beforeScene = currentScene(), activeScene = beforeScene === "driving" || beforeScene === "generating", target = activeScene ? 1e3 / 60 : beforeScene === "title" ? 1e3 / 30 : 1e3 / 15;
  if (now < scheduled - 1.5) return;
  const interval = now - previous;
  previous = now;
  scheduled += target;
  if (scheduled < now - target) scheduled = now + target;
  performanceStats.begin(beforeScene, interval);
  const realDt = clamp(interval / 1e3, 0, 1 / 15);
  const slowRemaining = comicClock.remaining;
  beginComicCrashFrame(clamp(interval / 1e3, 0, .25),beforeScene);
  const slowPart = comicHitStopHeld ? Math.min(realDt, slowRemaining) : 0;
  const elapsed = realDt - slowPart * .9;
  const frozenAtStart=simulationFrozen();
  try {
    if(beforeScene==="generating")performanceStats.measure("generation",stepGeneration);
    if(beforeScene==="driving")globalThis.RoadRescue?.animate(elapsed);
    if(beforeScene==="driving"&&launchIntro.active)updateLaunchIntro(elapsed);
    if(beforeScene==="paused"&&consume("Escape"))resumeGame();
    let surface=null;
    const active=!frozenAtStart&&!simulationFrozen();
    const advanced=roadClock.run(elapsed,active,dt=>{
      if(beforeScene==="driving"&&!launchIntro.active)
        surface=performanceStats.measure("input",()=>preTickDriving(dt));
      const moving=dt>0&&!simulationFrozen()&&currentScene()==="driving";
      engine.world.__longHaulScene=moving?"driving":beforeScene==="driving"?"paused":beforeScene;
      const worldContactPrevious=moving?{...readTruck().position}:null;
      performanceStats.measure("simulation",()=>engine.tick(moving?dt:0));
      if(!moving)return false;
      // A scene resumes immediately, but its run status is resolved in tick.
      // Consume both input edges after that transition, before contact handling.
      if(consumeAction("abilityQ"))activateSkillAbility("q");
      if(consumeAction("abilityE"))activateSkillAbility("e");
      updateSkillGameplay(dt);
      performanceStats.measure("gameplay",()=>postTickGameplay(surface??surfaceAt(readTruck().position),dt));
      if(launchIntro.active)return false;
      performanceStats.measure("world-contact",()=>applyWorldContact(worldContactPrevious,dt));
      updateArcadeRules(dt);
      globalThis.Highway?.step(dt);
      return true;
    });
    const simulate=advanced>0;
    const dt=active?advanced:elapsed;
    const sceneId=updateSceneUi();
    if(window.__longHaulBooted&&sceneId==="title"&&campaignLaunch?.course&&!campaignAutoStarted){
      campaignAutoStarted=true;
      startGeneration(campaignLaunch.course.seed,false,"start");
    }
    if(sceneId==="driving"){
      performanceStats.measure("streaming", updateWorldStreaming);
      performanceStats.measure("horizon", updateHorizonWorld);
      performanceStats.measure("visuals", () => {
        if ((simulate || launchIntro.active)&&!globalThis.RoadRescue?.flipping) {
          const visualDt = simulate ? dt : 0;
          updateTruckVisual(visualDt);
          updateCloudLayers(readTruck(), skillVisualTime * 1000);
          updateWildlifeVisual();
          updateBoostVisuals(visualDt);
          renderSkillEffects(visualDt);
          applyCamera();
        } else renderSkillEffects(0);
      });
      if (now - lastHud >= 66) {
        lastHud = now;
        performanceStats.measure("hud", () => updateHud(surface ?? surfaceAt(readTruck().position)));
      }
      audio.update(simulate ? readTruck().speed : 0, simulate ? engine.n.coreInput.getIntent().throttle : 0, simulate);
    } else {
      if(sceneId==="generating"&&!menuWorld&&worldPresentationActive()){updateHorizonWorld();updateCloudLayers(readTruck(),now);updateTruckVisual(0);}
      updateBoostVisuals(dt);
      audio.update(0, 0, false);
    }
    if (sceneId === "generating") updateLoadingUi();
    if (now - lastMap >= 66) {
      lastMap = now;
      drawMap();
    }
    arcadeVisualFrame(now);
    updateRiskHud();
    updateSkillHud(now);
    updateComicCrashPresentation(realDt,sceneId,simulate,dt);
    window.LongHaulRoadtrip?.frame(sceneId,now);
    globalThis.Highway?.render(sceneId,simulate?dt:0);
    globalThis.RoadPaint?.frame(sceneId,now);
    performanceStats.measure("renderCpu", () => {if(!globalThis.Comet?.render()){renderer.render(scene, camera);globalThis.RoadPaint?.mirror();}settingsNativeUI?.render()});
    performanceStats.end();
    if(!active||simulate||simulationFrozen())pressed.clear();
  } catch (error) {
    frameFailed = true;
    try {
      audio.update(0, 0, false);
    } catch {
    }
    showBootError(error);
  }
}
requestAnimationFrame(frame);
