# M39–M54 • Off-road driving and recovery

This release targets endless freight with the V3 highway and NexusEngine 0.0.5. The fallback campaign retains its existing interaction rules.

## What to try

- Hold Shift through a grass turn and countersteer as you release it. Boost can help on the climb. A sharp crest can lift the rig. Flat off-road cells no longer count as hard impacts.
- Tap F when overturned to right the cab. If space is tight, hold F for one second for a tow. Gamepads use B. Touch uses the recovery button.
- A tow starts rolling where the road is clear. It can move back to find clearance. The rig keeps its cargo and contract. A tow adds no time, damage or combo penalty. Normal driving time still passes.
- The three-second recovery cooldown is independent of the repair cooldown. Fuel relief is available once per life. Wrecking the truck still resets the run.
- The comet approaches a full globe. Hold forward and tap boost at touchdown.

## Runtime ownership

| Milestones | Code | Behavior |
| --- | --- | --- |
| M39–42 | road-response.mjs, road-deck-contact.mjs, physics-step.mjs, app-chunk-7.js | Six load-bearing samples, ribbon width, material and deck, physical shoulder, slope, 20 Hz preview |
| M43–46 | truck-movement-v2-kit.mjs, truck-tire-forces.mjs | Contact-weighted front and rear budgets, steering curve, resistance, suspension, crest and slide response |
| M47–50 | road-rescue.js, highway-host.js, comet-host.js, comet-opening.mjs | Split traction, tap/hold dispatch, bounded lane checks, recovery and the flame shader |
| M51–52 | roadtrip.js, road-rescue.js, physics-step.mjs | 5 Hz approach guidance and two trailer probes, articulation damping and clearance |
| M53–54 | tests/terrain-recovery.mjs, tools/validate-highway.mjs | Deterministic cases, engine scenarios and paid-delivery validation |

Regional surfaces are estimates from the environment profile, wetness and ground slope. Six tractor samples feed two equivalent force axles. Guidance samples straight approaches and can miss a route around an obstacle. A blocked tow retries briefly and then leaves control with the driver.

## Repeatable verification

Run npm test. The terrain tests include 1,028 parameter cases, including 10,000 points on controlled road cross sections, plus two 120 Hz engine drives. The synthetic hill course checks the 100 mph departure, drift, countersteer, takeoff, landing and return to pavement. The flat course checks first-second speed retention and 500 m of travel.

Run node tools/validate-highway.mjs --logic --rescue for a loaded tow through a paid delivery. Add --reentry to precede it with a controlled wreck. Omit --logic for rendered testing. Controller and five-rival coverage uses node tools/validate-highway.mjs --logic.

For FPS comparisons use the wet-road procedure in TLH-reentry-and-rendering.md. Compare the same seed, camera and resolution with no concurrent workloads. Physical GPU testing and human handling review remain separate from the synthetic checks.
