# Recovery and improvement pass — December 10, 2026

## Source and authorization
Base `67de504ab84189658f5e32b5de73d58f616ce946`; existing Pages run 48692812400 artifact 16476139388, SHA-256 `83e45c73f8087a4165983b4b014653264fd739f1bd2c5072c83890aee3cc512e`. Recovered artifact content matched the base Git source, game profiles, tests, vendor, assets and all other 21 included top-level entries; .github was not included. Not a complete Git checkout. GitHub DNS remains blocked. Existing Engine pin b941c9b2995e3449c6987908657753e2cf2df242 and Three.js 0.165.0 retained. No workflow changes.

## Actual product correction
The procedural-safe express branch was regraded without updating its station gate elevation and grade metadata. Across 32 seed fixtures the mismatch reached 0.704668 m. Recompute sample grade from accepted geometry and interpolate the station gate elevation/grade at its original progress. Preserve X/Z, IDs, contracts, historical layouts and existing road safety restrictions. Do not enable unqualified optional structures.

## Validation
- Baseline independent execution: 96 test-directory modules, 94 executable and two worker fixtures. 85 executable modules passed, eight failed, one extended traversal timed out at 120 s. All four historically reported failing suites reproduced.
- Updated stale expectations for intentionally engineered access roads, chassis-height queries, retained overlay world, deterministic road layout freeze, bounded city expansion, explicit checkpoint forwarding, current release token and four-worker scheduling. Preserve original historical freeze; add separately pinned later V3 hashes. Retain actual geometric and lifecycle assertions.
- Candidate: npm test using 94 executable modules, Node test runner concurrency 4: 210 checks passed, zero failures/skips/cancellations, duration 108.959 s. Then one additional expanded road module passed separately; final standard runner includes all 95 short executable modules; two worker helpers and existing dedicated 600-second traversal are excluded. The final combined 95-module invocation was not executed as one command.
- 100 distinct procedural-safe seeds: 32 tested at 21 regular 320 m intervals to 6.4 km plus gate/grade and reverse streaming checks; 68 additional distinct seeds at five checkpoints (0, 320, 3200, 6400, 0). Geometry and support tests, not actual full gameplay. No altered visual or physics tuning.
- Campaign session host fixture covers fresh, malformed, active, retired, durable completed/failed, legacy and unrelated retirement. Existing freight journey, campaign policy and road save recovery suites passed; browser storage and gameplay remain unverified.
- The former roadside garage and Campaign main-menu entry remain deliberately disabled. README now states current availability; no restoration or saved progression change.

## Branch dispositions
All five secondary branches reviewed. Preserve `work/unified-truck-physics-render-20261111` at 0cad27cfa64903a496f0c14110e1d71861227fac: 15 exclusive commits, source base matches current movement/tire/body files; render host differs from base and requires three-way reconciliation. No production merge without complete qualification. `docs/longhaul-authority-cutover-20261111` c2f674c660630c5ff3b715f1d9c0be2859e01d63 (2 exclusive) requires selective documentation reconciliation. Illustrated highway ff42d6528623472300f8635d3a49ed619857b1f9 (22 exclusive) and performance bcf48570dbaa9ed7d66a99bce1cf29f7f571f9d1 (14 exclusive) have overlap and historical workflow edits; no wholesale merge. Settings branch e5a8812d2ac2611d36046797d13b7abb4d10d0fd has zero exclusive commits. No branch deletion.

## Outstanding gates
Current NexusEngine main ab9870ee5497183e70c8605f3baaa22d9db5b3c9 is not qualified for this consumer; the Contact implementation remains a candidate, not a registered production Kit. Keep Engine dependency and current truck model until compatible composition and runtime evidence exist. Restore ramps, bridges, interchanges, optional routes and garages only after individual qualification. Chromium navigation returned ERR_BLOCKED_BY_ADMINISTRATOR at localhost; do not bypass. Extended traversal, actual rendering, 60-minute gameplay, native hardware performance and 25% whole-physics p95 improvement remain unverified. Prior scoped roadside optimization at base demonstrated isolated module median reductions, not whole-game performance.

Framework routing: GUIDE-095, GUIDE-098, GUIDE-140, GUIDE-010, GUIDE-200. No competing Drive spine created; these findings remain in the project source.
