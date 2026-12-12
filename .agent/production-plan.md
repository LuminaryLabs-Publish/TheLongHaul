# World reconstruction

Start with spine.json, visual-findings.json and visual-review.json. Keep new evidence tied to a specific route, revision, renderer and resolution. Update findings after each review.

## How to reproduce the freight fork

Use Python Playwright with Chromium. Set CHROMIUM to the browser executable if outside the Playwright cache. Run one renderer at a time, separate from the test suite. Use --pair to include an additional HUD-free frame at each resolution. From a clean repository root run the following.

```sh
REVISION=$(git rev-parse HEAD) python tools/capture-fork.py ../fork
REVISION=$(git rev-parse HEAD) python tools/capture-fork.py ../clean --clean
```

The harness routes localhost requests to files under the checkout. It seeds the launch, skips the intro and moves the real truck to station approach progress 310 with a sampled deck normal. The six tire measurements compare the lowest sampled tire vertices to the contact sampler at their world coordinates. Negative values indicate penetration. The game keeps simulating while workers stream. Compare camera transforms before claiming precise frame alignment. This fixture cannot demonstrate a completed delivery, streaming at speed or hardware FPS. The clean view is available at ?capture=clean. It suppresses driving overlays for recording.

## Remaining sequence

1. M14–15. Extend F02 to opening, pickup, rural, forest, mountain, bridge, terminal, distant terrain, speed, load, reduced settings, intersection, extended travel and resume. Compare motion and stationary views.
2. M16–18. Reconcile remaining overrides and validate Nexus wheel parity. Trace missing cell coverage after abrupt movement. Solve shared grade and lane continuation before removing any contact fallback.
3. M19–24. Review the editable Blender sources in the actual terminal and extend the asset pipeline to truck, regional vegetation, settlement, terrain materials, cargo and lighting. Keep colliders stable across detail levels.
4. M25–27. Verify mobile and earned skill points, replay all freight and save paths, measure frame times and memory on target hardware.
5. M28–29. Review opening camera continuity and capture uninterrupted real gameplay before producing the three trailer cuts, five-minute drive, stills, thumbnails and publishing package. Never use teleport fixtures as continuous gameplay.

## M30–M44 continuous cleanup

At each milestone start with spine.json and the unresolved visual findings. Use system-ownership.json for the current contract and legacy-audit.json for candidate overlaps. Repeated names include different local scopes. Follow the actual boot order and inspect callers, worker paths, checkpoints, optional hosts and failure recovery before deleting anything.

1. Compare the current pin and nexus-capabilities.json. Check a replacement on the real course before changing ownership. Preserve incompatible save paths and retain working fallback behavior until replacement evidence covers failures.
2. Record the fixture, revision, current behavior and cost. Use the same hardware, profile and input for comparison. For road CPU work run npm run profile:roads. Keep these figures separate from frame rate.
3. Implement one reversible change. Edit source chunks and run npm run build:host to regenerate the host. Preserve the pinned engine, Three module and deployment workflows.
4. Run npm run audit:legacy. It checks vendor hashes, model inventory, active declarations, referenced owners and generated audit records. For intended changes run node tools/audit-legacy.mjs --write and review the difference. Missing models or stale hashes require checking the inventory first.
5. Run npm test. The audit runs first. Two test workers limit memory contention. Run Chromium separately and review gameplay when visual ownership changes. Retain real before and after measurements in the corresponding records. A sandbox frame is not headset evidence.
6. Update the spine with verified outcomes, open risks and next work. Push scoped changes to TheLongHaul main and confirm the remote revision.

| Milestone | Next evidence required |
|---|---|
| M30 | Classify unresolved repeated names by call path, especially the seven cell realization stages |
| M31 | Compare moving CPU frame timing, memory and cell churn with the bounded lookup |
| M32 | Qualify a Nexus Build provider against the current static web output before replacing tooling |
| M33 | Compare analytic terrain, rendered mesh and collision across streaming boundaries |
| M34 | Drive every junction class and test bridge layers and returns |
| M35 | Review tree ownership, impostors, fallback load failures and foliage overdraw |
| M36 | Trace sun and shadow writes, profile lighting and compare matched captures |
| M37 | Validate cockpit scale, loaded suspension and clearance in motion |
| M38 | Check foundations and collision on sloped parcels before removing placeholders |
| M39 | Verify persistent IDs and region continuity across reentry |
| M40 | Prove tracked input, stereo camera, recenter and resume on hardware |
| M41 | Record per-device frame time, memory and sustained thermal behavior |
| M42 | Replay saves, freight, payouts, recovery and failure paths |
| M43 | Resolve remaining visual findings and document necessary compatibility paths |
| M44 | Record real gameplay after acceptance, verify clean HUD and final encoded media |
