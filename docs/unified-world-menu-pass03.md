# Unified World Main Menu — Pass 03

Base: `389900091d397caad6dbfaccb86efaafbce77f89`. Pinned NexusEngine and Three.js runtime binaries remain unchanged. GitHub Actions are not modified.

## Implementation

- Title preparation calls the actual V3 Endless generator with an explicitly resolved checkpoint or reserved new journey seed. It registers the existing NexusEngine World, patch-preparation owner, worker pool and normal renderer cell hosts. No private menu course, generator, tree renderer, worker or frame loop remains.
- An isolated presentation observer frames the actual spawn/checkpoint. It does not advance vehicle physics, run timers, freight or write save storage. A stationary truck with a subtle orbit replaces the old moving preview; this preserves the actual player launch position. Reduced motion freezes the orbit.
- On Start/Resume the exact reservation is matched by seed, checkpoint identity, quality, client and course identity. Matching preparation (including pending work) is adopted. Incompatible preparation is retired and the existing generation route runs. Stale worker results cannot register a retired reservation.
- Shared forest, environment, utility, town, horizon and lighting hosts consume the presentation observer. Title alone pumps world streaming; generation retains its existing readiness owner. Gameplay resumes the real truck observer. Return-to-title reconstructs from the saved checkpoint (not a retained active simulation); restart intentionally creates a fresh session.
- Menu contrast/readiness and disabled-action styling are live CSS; async loading retains its normal scene-commit ordering. Existing authored art, road rules, save format and engine distributions are unchanged.

## Native evidence

Actual game runtime, 640×360, 30 fps, ANGLE/Mesa Lavapipe Vulkan; 60.000 seconds / 1,800 encoded frames and full decode success. Real source assets, shader path, simulation and controls; DOM/CSS layout and audio are not captured by this native harness.

- Seed `haul-procedural-safe-1-3b5b5`; title 120 frames, generating 27, driving 1653. Title held 81 streamed cells, four workers, 12,758 forest trees at second 2 (5,004 visible, all five LODs), 19 authored scenery cells, seven utility poles and six spans. The 17 town assets loaded; no town was in the sampled opening view.
- Start retained the exact course, worker client, patch-preparation owner, truck rig and all nine initial cell groups. No title save writes or player simulation movement; resume reused the newly prepared saved-checkpoint world and preserved the session ID; restart kept the seed and generated a new session. Pause/return/title and resume/restart all passed.
- Zero null-texture warnings, forest errors or cel-shader errors in the 60-second run; depth Sobel remained active. Existing renderer reported three undefined gradientMap warnings and unsupported KHR_parallel_shader_compile; no shader substitution was used.
- The autonomous input driver travelled approximately 691 m. It missed the freight pickup and temporarily tipped near the end, then was upright at the final frame. This is not a full freight/vehicle handling acceptance pass. No changes to vehicle or road rules were made to mask the result.

## Regression results and limitations

56 of 60 locally recovered/updated regression scripts passed (including revised actual menu/async-loader contracts and explicit checkpoint argument test); four reproduced failing on the previous local baseline: scene-profile-contract, final-world-construction, connected-town-host, road-v3-playable-course. Fourteen other scripts from the full npm test chain were not recovered/executed. This is targeted regression/lifecycle acceptance, not a full-suite or hardware-performance certification.

Chromium headless local navigation was blocked by `ERR_BLOCKED_BY_ADMINISTRATOR`; headed Chromium was unavailable without X. Live DOM/CSS layout, browser storage persistence, audio, physical GPU performance and every legacy/Campaign checkpoint variant remain unverified. This pass preserves those pathways but does not certify them. The new title does not introduce new geographical art or change the existing cloud variation policy.

Guide routing: Luminary Framework Master; GUIDE-090 Building Game Environments, GUIDE-010 Sandbox Rendering & Validation, GUIDE-095 Nexus Engine Regression Testing, GUIDE-161 Game Rendering & Visual Direction, and the existing GUIDE-140 production pass process.
