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
