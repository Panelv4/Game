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

## CHECKPOINT 2 — Rendering architecture
(See commit history; updated at completion of CP2.)

## CHECKPOINT 3 — Performance engineering
(See commit history; updated at completion of CP3.)

## CHECKPOINT 4 — Narrative and gameplay
(See commit history; updated at completion of CP4.)

## CHECKPOINT 5 — Final validation
(See commit history; updated at completion of CP5.)
