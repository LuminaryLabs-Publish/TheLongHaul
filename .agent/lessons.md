# Engineering lessons

## 2026-11-03 — Weight-transfer rollover

- **Problem:** The earlier roll spring was visual only. Steering and drifting could not cause a physical tip; an impact impulse was the only trigger. The visible tilt therefore lied about the risk.
- **Decision:** Calculate desired roll, instability exposure, wheel unloading and tipped state together inside the existing truck simulation. Do not create a second driver or visual animation clock.
- **Drift nuance:** Normal turns lean outward. Qualified drifts deliberately lean inward, but wrong countersteering and high lateral forces still threaten rollover.
- **Recovery:** Tipping clears stored drift momentum and uses the existing F roadside recovery path; avoid a new recovery currency or teleport.
- **Evidence requirement:** A test and a real-browser 60-second capture are different gates. A configured recorder is not a completed or inspected video. Preserve original audio and fixed-step frame hashes.
- **Open refinement:** Compare handling on mouse/keyboard/touch, heavy and unsecured loads, sloped terrain, and physical GPU before declaring production balance.

## 2026-11-04 — Restore mechanical suspension settle before publishing

- **Observed cause:** The previous roll spring/damper took about 1.48 seconds to return from a 0.48-radian lean in the isolated load fixture. The render host then low-pass filtered the simulation's roll again. This compounded latency and made wheel lift appear to float.
- **Correction:** Use one angular degree of freedom with measured mass, center-of-mass height, track half-width, side-force torque, suspension restoring torque, and near-critical shock damping. Upward wheel travel and lateral force still trigger the same rollover logic; there is no forced upright teleport.
- **Visual ownership:** Render authoritative roll directly; only terrain/contact presentation can make a vertical adjustment. Do not add another animation-level roll spring.
- **Current measured gate:** From 0.48 radians, the isolated unloaded-force fixture reached <0.02 radians and <0.06 rad/s in 0.70 seconds (1/120-second steps), versus 1.48 seconds in the retained baseline algorithm. Full gameplay frame timing and subjective hardware handling are separate gates.
- **Authoring/Goal Map alignment:** Goals are evidence-bound (mechanical settling, no oscillation, steerable drift, recoverable lift, controlled tip, source/runtime parity, delivery). Revision changes invalidate old evidence; a source commit alone never marks visual approval. The existing pinned browser engine does not currently expose the optional agent Goal Map and Craft APIs, so this handoff is a host validation contract rather than a claim of an installed engine harness.
- **Workflow boundary:** No `.yml` or GitHub Actions changes. Preserve the existing deployment workflow unchanged.

## 2026-12-10 — World contact performance

- **Change:** Cache the truck heading axes and previous pose within each obstacle sweep, conservatively reject separated local-axis extents before the exact circle/rectangle calculation, and skip obstacle passes on empty arrays. Preserve obstacle order, vertical separation, wheel support and existing response arithmetic.
- **Baseline:** game `4479c3502606c5a62e28ddfd88cc918c2004f333`; original world-contact blob `18c0e31505489407b3a4be85f03c25aaaac41f66`; candidate blob `6567f9e1920c45110b6678d0c315509ed6e7e621`.
- **Scoped proof:** Node v22.16.0; 22/22 focused test entries passed; 16,000 whole-contact and 20,324 direct obstacle comparisons matched the exact baseline (including edge cases). Four new tests cover corners/tangency, ordering, empty sweeps and vertical separation; the world-contact suite is now included in npm test.
- **Performance:** Controlled seeded fixtures, 25 alternating baseline/candidate samples, 1,024 calls/sample. Median microseconds per call: 8 obstacles 2.20 -> 1.12; 32 nearby obstacles 10.59 -> 4.83; 128 obstacles 46.71 -> 20.24; 32 obstacles over a 12 m sweep 18.93 -> 8.33; overlap case 12.12 -> 5.49; empty case 0.47 -> 0.43. These are isolated module timings, not game FPS or per-frame percentiles.
- **Nexus continuation:** The existing engine pin remains unchanged. The separate Contact candidate passed 26/26 focused tests and a controlled four-frame game-module compatibility probe with all six contact/sensor transition types; this is not installed Kit qualification. Complete ordered provider observations (not impact summaries) are needed before integration. Reuse conservative rejection and stable ordering without replacing gameplay physics.
- **Remaining gates:** Full Git checkout blocked by sandbox GitHub DNS; Chromium local module probe timed out. Full npm test, extended live gameplay, save/resume, installed Engine composition and hardware performance remain unverified. No generated runtime, save schemas, dependency lock, or GitHub Actions changes.
