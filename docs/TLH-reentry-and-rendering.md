# The Long Haul • Re-entry and rendering

## M31–M38 • Driving frame cost

1. Measure ordinary wet-road driving separately from rival encounters.
2. Share one sky radiance map. Blend five regional horizon colours during travel.
3. Apply material normals, roughness and clearcoat to vehicle surfaces.
4. Modulate wet asphalt roughness locally. Remove screen-space ray searches, planar road captures and car cubemap renders. Nearby objects no longer appear as exact reflections.
5. Ground moving shadows at the displayed vehicle pose. Use one separate instanced batch for traffic, trailers and rival trucks.
6. Select scenery casters at 3 or 2 Hz. Refresh scenery maps at 13 or 10 Hz or when the camera moves beyond the anchor threshold.
7. Scan moving materials at 250 ms intervals and the world at 2.5 s intervals. Reserve the rear camera for pursuits at approximately 6 or 3 Hz.
8. Check frame times and capture counters. Retain the low-cost contact shadows under reduced effects.

| Wet road | FPS | Median ms | p95 ms | Extra captures |
| --- | ---: | ---: | ---: | ---: |
| 886cf91 A | 1.01 | 433 | 3267 | 42 |
| Rendering changes A | 3.27 | 233 | 683 | 0 |
| 886cf91 B | 1.91 | 367 | 1417 | 41 |
| Rendering changes B | 1.96 | 367 | 1217 | 0 |
| With comet handoff | 3.07 | 233 | 917 | 0 |

Chromium SwiftShader in the shared sandbox, 640 × 360 viewport, Performance resolution, Low geometry, High reflections, motion on, reduced effects off. Use seed `haul-procedural-safe-pass1-snz-14px-tour3-geo2-72`, skip the opening, set Highway.weather to return 0.91, warm up for 12 animation frames, then hold W for 24 frame intervals. FPS is frames divided by total elapsed time. Captures are cumulative RoadPaint counters at the end of the sample. The two matched pairs use the original launch speed. The integrated run starts at 20 mph and covers less road. These short samples vary with host load. They do not establish hardware GPU performance.

## M23–M30 • Comet and recovery

1. Adapt the timeline, Earth, stars and comet from work/tlh039-comet-opening-cutover-20261211 at 6e44d27. Keep the current route generator and checkpoint path.
2. Accelerate toward Earth and transition to a descending truck in the actual road scene.
3. Compress the truck, shake the camera and expand a pressure ring at contact. Respect reduced motion and reduced effects.
4. Hold W or Up and press Space at impact. Gamepad uses RT and A. Touch uses Hold GO and Boost. One attempt per landing. Space alone skips.
5. Award 100, 70 or 45 mph within 100, 200 or 320 ms either side of contact. Otherwise launch at 20 mph. Perfect adds three simulation seconds of thrust and impact power.
6. At zero truck condition in endless freight, scatter up to 28 borrowed mesh parts, lift the camera and return through the comet sequence.
7. Return to road centre at the same route progress. Clear cargo, temporary powers, timers, unbanked score and run earnings. Refill meters and assign a new pickup. Preserve the seed, route high-water mark, completed rival victories and career data.
8. Provide three seconds of collision grace. Run the checks below.

## Repeatable checks

- `npm test` includes timing boundaries, reduced motion, restart progress, scene profiles and the generated host.
- `node tools/validate-highway.mjs --logic --reentry` times a boost, injects zero health, checks the restart and drives to a paid delivery using the normal controls.
- `node tools/validate-highway.mjs --logic` exercises touch, controller, five scripted pursuit leads and persistence after reload. The logic option skips drawing after the title. Omit it for a rendered run.
