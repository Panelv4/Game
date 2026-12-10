# NIGHTFALL — Silent Extraction

A 3D stealth-action rescue game. Night. A storm. A remote compound where a gang is
holding three girls. You are the agent sent to bring them home — quietly, if you can.

**Play instantly:** `npm install && npm run dev` → open the printed URL.
**Android APK:** see [Building the Android app](#building-the-android-app) below.

---

## The story

> 0200 hours. A storm over a three-floor safehouse. Three girls — Priya, Ananya and
> Kavya — are held on the ground floor while two armed men guard the house. You enter
> from the back: over the fence, through the gate, up the fire escape to the terrace,
> then down through the building. The wind is your cover; inside, every sound matters.

A three-act thriller: **Act I — Arrival** (gate, terrace, infiltration),
**Act II — Discovery** (search the house for evidence: a shipping manifest, an unsent
letter, a torn photograph, a voice recorder — the buyer wants three "packages" by dawn),
**Act III — Extraction** (neutralise the captors, free the girls, reach the van).

Priya, Ananya and Kavya are **distinct characters** — different personalities, their own
dialogue, their own fears. How you treat them (and how clean you keep the night) drives a
**trust system** and one of **four endings**: *Ghost*, *Clean Extraction*, *Rough Justice*,
or *The Long Night*.

## Features

- **3D night world** — a full 3-floor safehouse with roof terrace, fire-escape stairs,
  furnished rooms and a storm-lashed compound: real-time dynamic shadows (moonlight,
  flashlight, lightning), bloom + film-grade post-processing, wet ground reflections,
  cloud-lit sky, rain, wind-driven debris and flickering lamps.
- **Vertical level** — enter from the back, open the gate, climb to the terrace and
  work your way down floor by floor. Stairs are fully walkable.
- **Stealth audio simulation** — footsteps (grass / wood / concrete) make real noise:
  sprinting is loud, crouching is quiet, and the wind masks your steps *outside* only.
  The guards hear gunshots, doors, takedowns and running.
- **Microphone-driven NPCs** — the game listens through your actual microphone. Talk
  normally and nearby guards get suspicious ("Someone is talking out there…"). Shout and
  they come for you. Whisper and stay undetected. Calibrate sensitivity in Settings.
- **Living NPCs** — patrol routes, vision cones, line of sight, investigation, strafing
  combat, hit reactions and screams: shoot one kidnapper and the other *screams*,
  swears revenge and hunts you down. The girls scream when the shooting starts.
- **Keep the girls quiet** — the captives whisper, panic and cry out. When they get too
  loud the guards hear them: press **Q** (or the SHH button) to shush them before the
  whole house comes down on you. Once freed, they walk and run alongside you — fully
  animated.
- **Cinematic presentation** — letterboxed voiceover intro, lightning-synced scares,
  ambient horror vignettes, film grain + chromatic aberration, screen shake, dynamic
  heartbeat tension audio and a full voice-acted cast.
- **Adaptive quality** — LOW / BALANCED / HIGH / AUTO profiles with dynamic resolution
  targeting 60 fps (30 fps fallback), live-applied from settings. A built-in perf readout
  (fps, 1% low, draw calls, triangles, memory) measures real device performance in-game.
- **Evidence & endings** — discoverable story items with real narrative weight, a
  trust system, and four endings that follow from your decisions.
- **Save & settings** — quality, brightness, sensitivity, subtitles, mic privacy consent;
  progress and endings persist locally. Microphone audio is processed on-device only and
  is never recorded or transmitted — with a clear consent prompt and a keyboard fallback.
- **Touch + desktop controls** — virtual joystick & buttons on Android; WASD + mouse
  (pointer lock) + keyboard on desktop.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | WASD | Left virtual stick |
| Look | Mouse | Drag right side |
| Sprint (loud) | Shift | RUN button |
| Crouch (quiet) | Ctrl / C | CROUCH button |
| Shoot | Left click | FIRE button |
| Interact / Takedown | F | USE button |
| Reload | R | R button |
| Flashlight | L | LIGHT button |
| Shush the girls | Q | SHHH button |
| Pause | Esc / P | II button |

## The microphone

The game asks for microphone access when the mission starts (or enable it in
Settings). Your voice is analysed locally — nothing is recorded or sent anywhere.

| You speak… | In-game effect |
|---|---|
| Silent / whispering | Nothing hears you |
| Normal talking | Guards within ~13 m hear *something* |
| Shouting | Guards within ~24 m come running |

Speaking loudly near the girls also panics them and raises their noise level.

## Building the Android app

### Download the prebuilt APK (GitHub Actions)

Every push to `main` or `arena/**` builds the APK automatically
(`.github/workflows/android.yml`). To grab it:

1. Open the repo → **Actions** tab → latest green run of **Android APK**
2. Scroll to **Artifacts** → download **`NIGHTFALL-android-apk`**
3. Inside the zip: `NIGHTFALL-SilentExtraction-v1.0-release.apk` (signed, install
   this) and `…-debug.apk`

Install on device: allow *install from unknown sources*, open the APK, grant the
microphone permission. Done.

### Build it yourself

The repo ships with a ready native Android project (Kotlin/Java host activity,
Capacitor WebView running the WebGL game, immersive landscape fullscreen, microphone
permission, keep-screen-on).

```bash
npm install
npm run android:sync        # builds the web game + copies it into android/
npx cap open android        # opens Android Studio
```

In Android Studio: **Build → Build APK(s)**. Install `app-debug.apk` on the device.
Requirements: Android Studio (Hedgehog+), JDK 17, Android SDK 34, min SDK 23.

The native side (`android/app/src/main/java/.../MainActivity.java`) handles:
- `RECORD_AUDIO` runtime permission (for the voice-hearing mechanic)
- immersive sticky fullscreen + landscape lock
- keep-screen-on for long night sessions

## Project layout

```
├── index.html              UI shell: HUD, menus, touch controls
├── src/
│   ├── main.js             bootstrap + game loop
│   ├── core/               engine: audio, input (kbd/touch), microphone, physics
│   ├── world/              sky + lightning, weather, textures, exterior, interior
│   ├── entities/           player controller, kidnapper AI, the girls, characters
│   ├── game/               director (mission flow), cinematics, dialogue/voice script
│   └── ui/                 HUD & menu DOM controller
├── public/
│   ├── audio/              procedurally synthesised SFX (tools/gen_audio.py)
│   ├── voice/              generated voice-acting clips (one per line)
│   ├── models/             Soldier.glb characters
│   └── img/                key art
├── tools/gen_audio.py      numpy/scipy SFX generator (wind, thunder, footsteps…)
└── android/                native Android project (Capacitor)
```

### Regenerate sound effects

```bash
pip install numpy scipy
npm run gen:audio
```

## Tests

```bash
npm test        # node --test — physics, narrative data integrity, save/quality profiles
```

See `docs/ENGINEERING_BASELINE.md` for the full engineering report and decision log.

## Tech

- **three.js** (WebGL) — PBR-ish materials with procedural canvas textures, PCF soft
  shadow maps, ACES tone mapping, exponential fog, particle rain/mist/debris
- **Web Audio API** — positional one-shots, ambient beds with indoor low-pass ducking,
  heartbeat driven by tension, voice playback with ambience ducking
- **getUserMedia + AnalyserNode** — calibrated RMS voice detection with whisper /
  normal / shout tiers feeding the NPC hearing model
- **Vite** for dev/build; **Capacitor 6** for the Android shell

## Credits

- Character model `Soldier.glb` — three.js examples (mrdoob/three.js), used under the
  repository's example-model licensing.
- All sound effects synthesised procedurally by `tools/gen_audio.py`.
- Voice lines generated for this project.

*Fictional scenario. No real people, places or events are depicted.*
