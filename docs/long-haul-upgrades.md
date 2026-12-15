# Highway upgrade coverage

The [coverage table](long-haul-360.csv) connects each of the 360 design requests to one of 22 milestones, one of 50 Kit responsibilities and the relevant source. Filter by ID, Kit or coverage. The acceptance column describes what to check. A source mapping, component check or sampled browser view does not establish full acceptance. Several Kits share existing modules.

## What to play

Start **Endless Drive**. Take a load through a colored gate, swing through a bend while holding Shift, then release as the cab straightens. The slide redirects the velocity vector. Only previously dissipated energy can return on a clean recovery. Shift and the handbrake are separate controls. Releasing at a standstill clears the reserve.

Open **Skills** with U or from Pause. Choose the left or right slot, pick a discipline, and choose a skill. Rank two commits to a branch. Rank three contributes a passive benefit across the build. The three disciplines have six skills each and 37 total paths. The equipped disciplines add roof fittings at rank two. Victories add unique badges to the sleeper. New careers get Nitro Surge, Reinforced Frame and Precision Drift. Legacy careers keep their existing slots, including Mini Trucks and Impact Plates. The right mouse button is captured only while driving on the canvas.

Each 10 km leg uses seven stretches between 1.2 and 1.8 km long. The deterministic schedule covers all 100 profiles within three laps. Radio warnings begin at 7 km into a leg. At 8 km a rival looks for space behind the player. Take the lead by 120 m for five continuous seconds or disable the rival. Escaping into the next territory keeps the run going. The set of wins carries across laps within that run. Collect the set before a lap boundary to raise the difficulty.

| Territory | Rival | Watch for | Rank-five path unlocked |
| --- | --- | --- | --- |
| Heartland | Big Hank | Shoulder squeeze | Nitro Surge → Freight Train |
| Desert Badlands | Dust Devil | Dust wake | Phantom Drive → Dust Runner |
| Mountain Range | The Mountain King | Grade block | Air Control → Gravity Drive |
| Northern Frontier | Black Ice | Late switch | Traction Lock → Absolute Traction |
| Industrial Frontier | The Undertaker | Counter pass | Recovery → Last Ride |

An unlock makes a capstone purchasable on its matching path. Repeated wins give fuel and recharge the left skill. Reload starts at the title. Skill investments, slot choices and rival reputation stay in the career. Traffic, timers, freight, the victory set and difficulty belong to the current run.

## Ownership and limits

| Outcome | Implementation | Remaining review |
| --- | --- | --- |
| O1 · M01–03, M10 | The host advances at 120 Hz with up to eight substeps. Movement V2 samples six wheel positions and combines forces on the front and tandem rear axles. The cargo hitch, mass transfer, tire response, slide reserve and camera follow the same truck. | Four compliant chassis corners approximate suspension. The hitch is yaw-constrained. Assess steering feel, uneven shoulders and camera motion with a driver. |
| O2 · M04–06 | Eight civilian classes plus the existing box truck. Swept contact selects cab or trailer. Loaded impacts submit a joint and contact in a shared solver request before committing damage. The wreck integrates angular velocity about its mass center. | Damage uses mesh deformation, detachable groups and pooled fragments. Windows split into two or three groups. Individual shard behavior, articulated wreck parts and more detailed suspension failures need work. Civilian trailers use a kinematic hinge while cruising. |
| O3 · M07–09 | Procedural color, normal, packed occlusion/roughness/metalness and height maps. Specular clearcoat, a radiance sky, local cube captures, wet-road depth tracing, planar reflections and a rival mirror. | The map library shares ten base surface families. Signs, vegetation, structures and fine vehicle wear still need individual art review. A complete lighting and camera matrix for 100 profiles remains open. |
| O4 · M11–14, M19 | Two independent slots, 18 abilities, passive bonuses, rank and receipt validation, a workshop, a minimal driving HUD and touch/controller controls. | Some specialization ranks share scaling or visual effects. Review build balance, accessibility and physical devices. |
| O5 · M15–18, M20 | Profiles, territory weather and fleet mixes, five rival variants, radio cues, shared Movement V2 opponents, escalating cycles, permanent rank gates and repeat rewards. | Drivers sample lateral choices every 0.45 seconds and commit after a 1.2-second warning. A lane change can fool a rival. Narrow decks and blind crests cancel the maneuver. CB dialogue uses captions and tones. Qualify pursuit difficulty through full unassisted runs. |
| O6 · M21–22 | Distance-based simulation, vehicle and particle reuse, sleep, render-pass budgets, bounded streaming and executable regression checks. | Device frame pacing, whole-page memory, a 600-second continuous real-input recording, full visual approval and a deployed first payout still require evidence. |

## Reading the evidence

The table records the strongest available evidence or a known gap for each request. Each row has one label. Component checks can cover an individual behavior without proving the entire acceptance target. For example, the rain test checks that the driver plans a longer stopping distance. Judging grip and visibility in all 100 environments still takes a visual pass.

| Label | Meaning |
| --- | --- |
| Build or replay check | The change is covered by the bundle or replay checks. |
| Automated component coverage | A regression exercises related code. The test boundary is in the linked file. |
| Browser sample | A specific controlled browser scenario ran. |
| Implementation / review open | The source contains the behavior. Acceptance still needs review. |
| Partial / further refinement | Implementation or design work remains. |
| Partial / device or visual review | Requires a device, longer session or visual comparison. |
| Verify after deployment | Check the hosted version separately from local results. |

## Local validation on December 15, 2026

The original suite passed 240 checks before the upgrade. The final run of `npm test` passed 261 checks with zero failures, cancellations or skips. A full build and a host-only rebuild produced the same SHA-256 hashes for the engine, Three.js, app runtime and manifest.

| Local capture | What it shows | Test setup |
| --- | --- | --- |
| [First payment](../.agent/highway-validation/first-payment.png) | The first load delivered at 1,040.26 m, with 96% condition, $532 credited and driving still active | An automated driver sent throttle, braking and steering through the browser control handler. Rendering was suspended after the title and restored to capture the receipt. The journey ran continuously through 559.94 m under load in 45.68 seconds of total simulation. No teleport or forced reward. |
| [Branch selection](../.agent/highway-validation/skill-branches.png) | Left and right slots, an example branch choice and next-rank preview | Desktop browser session during UI development |
| [Offset contact](../.agent/highway-validation/offset-contact.png) | The first tumble and impact cloud | A test contact positioned a traffic vehicle in front of the moving truck |
| [Heartland pursuit](../.agent/highway-validation/heartland-rival.png) | Rain, a tight mirror view above the route fork, freight rig and radio line at 8.04 km | The test advanced to the last road section before 8 km and let the host load the next section. Rain and cargo mass were set for the check. |

The initial 8 km fixture advanced the course data without refreshing the rendered cells. Repeating the test through the host streaming update restored matching road, terrain and truck placement. The touch and controller replay also passed after a Chromium crash on an earlier concurrent run. These results leave hardware stability and sustained performance open.

## Reproduce the checks

From the repository root with the project dependencies installed, run the following commands.

```sh
npm run build
npm run build:host
npm test
node --max-old-space-size=256 tests/long-haul-stream.mjs --hour
node tools/validate-highway.mjs --delivery --logic
node tools/validate-highway.mjs --logic
```

The engine source pin is `e3f7411de36a2f8269643723194917eb93781b5d` on NexusEngine 0.0.5. The local consumer bundle exposes the public coupled solver and broad phase. `build:host` checks the pinned vendor hashes before recomposing the host. [The manifest](../vendor/manifest.json) lists the three artifact hashes. Keep the source, profile data, host and manifest together on release or rollback.

- [Outcome tests](../tests/long-haul-outcomes.mjs) cover 7,200 ticks per active minute, a held-slide chain, 50 coasting toggles, wheel loads, hitch anchors and failure handling, mirrored hits, first landings, ten-body transfer, maps, 180 rank/slot activations, 306 ordered pairs, 37 paths, legacy migration, 100 profiles and the rival state machine. The suite also checks indicators on both sides of all nine models, brake and night lighting, stale radio messages, wet braking distance, canceled passes and feints. The pair matrix tests activation and co-existence under eligible inputs. Individual effects have separate checks.
- [The freight replay](../tests/long-haul-stream.mjs) sends steering, throttle and braking to the engine. It samples real road geometry and updates freight and the hitch. It runs for 105 seconds by default, 600 with `--long`, and 3,600 with `--hour`. The six-wheel hour completed 432,000 ticks, 63,911.94 m, 199 stream changes, 67 pickups and 66 payments totaling $47,161. This is a simulation with no browser, traffic renderer or driver approval.
- [The browser check](../tools/validate-highway.mjs) uses a disposable local profile and the project's Playwright launcher. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if needed. The `--delivery` option drives the first route from the title using W, A, S and D through the game control handler. It reads the road ahead and adjusts steering each frame. It checks that a trailer appeared, that the truck carried a load at least 450 m, that cash matches the first receipt, and that play continues. Each trial logs the active seed. A missed gate, lost load or overturned truck fails this check.
- Without `--delivery`, the browser check uses touch emulation, a standard gamepad fixture, scripted route advancement and qualifying leads. The local logic pass produced one win for each of the five rivals, a tier increase and exactly five receipts after reload. Omit `--logic` for normal rendering. Scripted advancement is for exercising the encounters and persistence, not for judging their difficulty.
- Local Chromium with SwiftShader exercised launch, keyboard and mouse skills, the workshop, touch inputs, a scripted offset crash, a loaded approach to Big Hank, wet planar reflection passes and the rear mirror. The first inspection exposed an overlap between the fork signs and mirror. The corrected encounter view put the signs below the mirror. Software rendering cannot establish target GPU performance.
