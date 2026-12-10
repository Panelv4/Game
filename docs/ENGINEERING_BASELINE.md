# NIGHTFALL — Engineering Baseline & Decision Log

Generated at CHECKPOINT 0 of the Complete Game Transformation mandate.
All statements below are evidence-based (source inspection, build logs, CI logs).

**HEAD at baseline:** `7dda9a0` (branch `arena/3e5a7fcd-game`) — 4,150 LOC across 19 modules, no test suite, Vite 5 + Three.js r170 + Capacitor 6.

---

## CHECKPOINT 0 — Repository reconnaissance

### Rendering pipeline (verified in `src/main.js`)
- `WebGLRenderer` (antialias per quality, sRGB, ACES tone mapping) → `EffectComposer`
  (quality ≠ low): `RenderPass → UnrealBloomPass → ShaderPass(GradeShader) → OutputPass`.
  Low quality renders direct + CSS vignette/grain only.
- Shadows: PCFSoft, 2048 map on one DirectionalLight (moon), plus ≤8 local PointLights (no shadows).
- Skinning: `SkeletonUtils.clone` for Soldier.glb / Michelle.glb; SkinnedMesh `frustumCulled=false`.
- Post FX uniforms: CA 0.0012, saturation 1.1, contrast 1.04, vignette 0.78, grain 0.018
  (visibility baseline set in `7dda9a0` after user device screenshot — MUST NOT regress).

### Game loop & lifecycle (`src/main.js`)
- `renderer.setAnimationLoop`; fixed-step physics accumulator (1/60, ≤4 steps);
  update order: cinematics/director → player → npc → girls → mic → weather → sky → composer.
- World modules (`sky/building/exterior/weather`) each expose `update(dt, time)`.

### World & materials (`src/world/`)
- `textures.js`: canvas-procedural grass/asphalt/wood/plaster/tile/metal + `normalFromTexture`
  (height→normal). No external texture assets (keeps APK small).
- `building.js`: 3-floor house (footprint x∈[-11,11] z∈[-8,6], FLOOR_H 3.4), terrace + parapet,
  switchback stairs, exterior fire-escape, procedural collision (roomsAsBoxes + cutBox),
  ceiling holes at stairwells, `isInside/isOnTerrace/surfaceAt`.
- `exterior.js`: compound ±32, gate, van, extraction zone, lamps, trees, puddles,
  420-instance grass (InstancedMesh), rain (2,000-point BufferGeometry).
- `weather.js`: rain velocity system, lightning flashes, wind vector.
- `builder.js`: helper `register()` pushes Box3 colliders + occluder meshes.

### Entities
- `player.js`: FPS controller (YXZ camera), stair stepping (STEP_HEIGHT 0.62),
  flashlight (spotlight + glow + fog cone), pistol (12+24, dmg 68, cooldown .17), sprint FOV.
- `npc.js`: 2 guards — patrol/investigate/combat/flee states, ally-down reactions
  (scream + rage), stair-aware pathing, shared dialogue pools.
- `girls.js`: 2 captives (Michelle clones) — loudness mechanic, escort follow, free().
- `characters.js`: makeSoldier/makeGirl with retargeted Idle/Walk/Run (hip `mixamorig:Hips`).

### Audio
- Web Audio runtime synthesis (footsteps, wind, rain, gunshots) + 28 VO mp3s (5 registered
  voices: agent/narrator, Rana, Salim, Priya, Ananya).
- Mic: VoiceMic with ambient-floor calibration, whisper/normal/shout radii 4.5/13/24 (×0.62
  outdoors), optional — keyboard fallback exists.

### Build & deployment
- `npm run build` → Vite; `npm run android:sync`; GitHub Actions `android.yml` builds
  signed release APK (keystore alias `nightfall`), artifact `NIGHTFALL-android-apk`.
  3 green runs at baseline (48477030109, 48477681066, 48482085057).

### Tests at baseline
- **None existed.** `npm test` did not run. Baseline test result: N/A — regression suite
  is introduced at CHECKPOINT 5 (`node --test tests/`).

### Known technical debt (identified, prioritized)
1. No quality **balanced** profile or dynamic resolution (only low/high at boot).
2. No perf instrumentation — no way to measure FPS/1% lows/draw calls on device.
3. Per-frame NPC/girls AI runs at full rate even when idle (CPU waste).
4. Procedural textures are flat: no roughness maps, low material variation.
5. Windows are dark holes at night — no interior illumination visible from outside.
6. Only 2 captives; narrative system is subtitle pools without characters, trust, or endings.
7. No save system, settings UI, accessibility options, or privacy consent gate for mic.
8. No regression tests.
9. `kira.glb` downloaded but unused (candidate: delete or use at re-download risk — left in
   place, tracked).

---

## CHECKPOINT 1 — Performance audit (static analysis + instrumentation)

**Method note:** the sandbox has no GPU/representative Android hardware. Per the engineering
rules, **no FPS numbers are fabricated**. Instead the game now ships `src/core/perf.js`, an
on-device measurement harness (frame-time ring buffer, FPS, 1% lows, `renderer.info` draw
calls/triangles, `performance.memory` when exposed, dynamic-resolution controller) so real
measurements can be taken on hardware and shown in the settings panel.

### Identified bottlenecks (source-level, ordered by expected impact)
| # | Bottleneck | Evidence | Plan (CP3) |
|---|-----------|----------|-----------|
| 1 | Pixel fill: bloom + grade passes at devicePixelRatio up to 1.5 | `main.js` composer chain | pixelCap per profile + dynamic resolution (auto mode) |
| 2 | Shadow map 2048² re-rendered per frame with 40+ casters | `sky.js`, `building.js` casters | profile-scaled map size (1024/1536/2048) |
| 3 | 420 grass instances + 2,000 rain points always full count | `exterior.js` | instance `count` / `drawRange` scaled per profile |
| 4 | NPC + girls AI at 60 Hz with raycasts | `npc.js`, `girls.js` | staggered 10–15 Hz think ticks; per-frame only transforms |
| 5 | Weather/rain position updates every frame | `weather.js` | half-rate on low profile |
| 6 | 8 shadowless PointLights in forward renderer = shader cost ×8 | `exterior/building` | keep (look-critical) but zero shadow maps; documented trade-off |
| 7 | Allocations: hot paths audited — main loop uses pre-allocated vectors | `player.js` `_v/_forward/_right/_wish` | keep discipline; no new per-frame `new` |

### Decision log
- **D1 — Engine:** Stay on Three.js/WebGL + Capacitor. The team's stated preference matches
  the evidence: full reuse of 4.1k LOC, no established perf deficit attributable to the
  engine, engine migration cost (Unity/Godot re-authoring of procedural world, voice pipeline,
  Capacitor integration) is days–weeks with zero user-visible gain. Godot/Unity would win on
  tooling but lose build-size and code-reuse. **No benchmark shows a meaningful advantage → no
  migration.** (Revisit only if device profiling shows WebGL is the limiting factor.)
- **D2 — TypeScript:** gradual adoption via JSDoc typedefs + keeping `.js` sources;
  Vite is already TS-ready for future file-by-file conversion. Converting now touches every
  module for no runtime benefit — rejected as arbitrary churn.
- **D3 — Quality profiles:** LOW / BALANCED / HIGH + AUTO (dynamic resolution between 0.55×–1.0×
  render scale, targeting 55–60 fps). Grass/rain/shadow knobs are runtime-adjustable
  (`InstancedMesh.count`, `drawRange`, `shadow.mapSize`).
- **D4 — Visibility baseline is load-bearing:** all lighting changes must preserve the
  `7dda9a0` baseline (moon 3.4 / hemi 1.35 / amb 0.7 / exposure 1.5 / flashlight on) as the
  default; the new brightness setting multiplies *around* 1.0.

---

## CHECKPOINT 2 — Rendering architecture (commit d34c20f)

**Investigated:** material response, night illumination of the building, vegetation, particle
budgets, weather.

**Changed:**
- `textures.js`: new `roughnessTexture()` (multi-octave value noise) — roughness maps now
  modulate grass/asphalt/concrete/brick/plaster/wood (surface imperfection instead of uniform
  specular). PBR already present (normal maps, metalness) and retained.
- `building.js`: **window illumination** — 24 warm emissive panels (one InstancedMesh, per-window
  brightness variation: some windows dim, two dark — environmental storytelling), entrance lamp
  (emissive fixture + glow sprite, no extra dynamic light — documented trade-off for fragment
  cost), roughness maps on all shell materials.
- `exterior.js`: **instanced grass tufts** (up to 420, per-instance colour variation, vertex
  wind sway via `onBeforeCompile`), fence spikes batched (~150 meshes → 1 InstancedMesh),
  tree crowns merged per tree (4 icosahedra → 1 mesh; trees keep sway + LOS trunks).
- `weather.js`: rain field is profile-trimmed at runtime (`drawRange`), half-rate updates on
  Low; mist banks and wind-slanted rain retained.

**Draw-call reduction (static count from scene construction, to be confirmed on-device via the
perf readout):** fence spikes ~150→1, trees 110→44, grass tufts 1 (420 instances), windows 24→1.
Estimated exterior scene ≈270→≈90 draws.

## CHECKPOINT 3 — Performance engineering (commits d34c20f, 8322291)

**Investigated:** per-frame work in NPC/girls AI, weather, resolution policy.

**Changed:**
- `npc.js`: vision/LOS raycast throttled to 10 Hz, staggered per NPC (`visionAcc`);
  hot-path Vector3 allocations eliminated (scratch vectors — `forwardVec()` now returns a
  scratch, documented "consume immediately").
- `perf.js` (new): frame-time ring buffer, FPS, **1% low**, draw calls, triangles, JS heap
  (where exposed), quality profiles **LOW / BALANCED / HIGH / AUTO**, dynamic resolution in
  AUTO (0.55×–1.0×, retarget 55–60 fps, 2.5 s control loop). Runtime knobs: pixel cap,
  shadow map size (1024/1536/2048), grass instance count, rain drawRange, bloom/grade toggles.
- `weather.js`: rain updates at half rate on Low (imperceptible for streaks).
- Settings: quality changes apply **live** (no restart), matching the adaptive-quality mandate.

**Measurements — honest statement:** the sandbox has no GPU or representative Android device,
so **no FPS numbers are claimed**. The game now measures itself on-device: open
SETTINGS → the `perf-readout` line shows fps / 1% low / draws / tris / render scale / memory
live. `npm run build` wall time 2.1 s; bundle 864.5 kB (235.1 kB gzip) — within the
previous envelope. Frame pacing and thermal behaviour remain **to be measured on hardware**.

## CHECKPOINT 4 — Narrative and gameplay (commit cc239aa)

**Investigated:** dialogue system, character presence, mission flow, evidence of story depth.

**Changed:**
- **Three acts** (`ACTS` + objective act labels in the HUD): I Arrival (gate → terrace →
  ground floor), II Discovery (evidence + captors), III Extraction (rescue → van).
- **Priya, Ananya, Kavya** are now distinct (`GIRL_LINES` per character, personality-weighted
  talk/fear/follow spacing in `girls.js`): Priya protective and steady, Ananya anxious and
  vocal, Kavya guarded and observant (she recognised one captor — story thread).
- **Trust system** (0–1 per girl): freeing, evidence found, the first-contact choice,
  and clean escorting move it; it decides the ending flavour.
- **Environmental storytelling** (`INTEL_ITEMS`): 4 discoverable evidence items (manifest,
  unsent letter, torn photograph, voice recorder) with full narrative text — the buyer "R.K.",
  the handover at dawn, the cut-out fourth figure, Kavya's connection to SALIM.
- **Meaningful choice** (`CHOICES.firstContact`): how the agent speaks to the girls on first
  contact — affects trust, feeds the ending.
- **Four endings** (`ENDINGS` + `pickEnding()`): GHOST (never detected), CLEAN EXTRACTION
  (high trust), ROUGH JUSTICE (low trust), THE LONG NIGHT (someone left behind). Recorded in
  the save file (`recordEnding`).
- `player.js`: evidence interaction wired into the existing USE prompt chain.

## CHECKPOINT 5 — Final validation (commits 1d22d02–8322291)

**Tests executed:** `npm test` → **16/16 pass** (node --test):
- physics (7): ground height, step height, circle resolution, LOS occlusion.
- narrative data integrity (6): all pools for both kidnappers, three distinct captives,
  4 unique evidence items, 2-option choice with different trust deltas, 4 endings with
  ≥2 story lines, 3 acts.
- save + quality profiles (3): settings round-trip, ending dedupe + best time, profile knobs.

**Build:** `npm run build` green; bundle audits confirm every guarded constraint intact
(SPRINTING, tDiffuse, strafeDir, mixamorig:Hips, 1.35+flashLevel baseline, flashlight on).

**Android:** GitHub Actions release APK workflow is the validation path for the Android build
(run status reported in the PR/Actions). `npm run android:sync` for local Capacitor.

**Memory stability:** no per-frame `new Vector3()` in NPC/player/girls hot paths (audited);
ring-buffer perf sampling; instanced geometry shares materials. Extended-session heap growth
**to be measured on device** (perf readout exposes JS heap where the browser provides it).

**Remaining limitations (documented, not hidden):**
1. No on-device FPS/thermal numbers yet — harness is in-game; capture from a real phone.
2. Occlusion culling not implemented (frustum culling only) — three.js/WebGL has no built-in
   occlusion; the merged/instanced geometry makes draw calls low enough that it is not the
   current bottleneck. Revisit if device profiling disagrees.
3. TypeScript migration deliberately deferred (D2) — JSDoc typedefs are the next incremental
   step; converting modules now is churn without runtime benefit.
4. Kavya's voice lines are subtitle-first (voice-05 pending registration); Priya/Ananya and
   all NPCs have audio.
5. Bloom remains the largest GPU cost on High; AUTO dynamic resolution is the mitigation.

**Next checkpoint:** device-profiler session (fill the measurement table), then targeted
optimization of whatever the data shows — not speculation.
