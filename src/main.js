// NIGHTFALL — Silent Extraction. Bootstrap + main loop + post-processing.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { EventBus, clamp, randRange } from './core/utils.js';
import { createAudio } from './core/audio.js';
import { createInput } from './core/input.js';
import { createMic } from './core/mic.js';
import { createUI } from './ui/ui.js';
import { createBuilder } from './world/builder.js';
import { createSky } from './world/sky.js';
import { createWeather } from './world/weather.js';
import { createExterior } from './world/exterior.js';
import { createBuilding } from './world/building.js';
import { createCharacters } from './entities/characters.js';
import { createPlayer } from './entities/player.js';
import { createNPC } from './entities/npc.js';
import { createGirls } from './entities/girls.js';
import { createCinematics } from './game/cinematics.js';
import { createDirector } from './game/director.js';
import { initPerf, QUALITY } from './core/perf.js';
import { loadSettings as loadSavedSettings, saveSettings as persistSettings, loadProgress, recordEnding } from './core/save.js';

// Unified settings — save.js is the source of truth (quality, sensitivity, brightness,
// subtitles, micConsent). Legacy field names are kept for existing consumers.
function loadSettings() {
  const s = loadSavedSettings();
  return {
    master: s.master ?? 85, sfx: s.sfx ?? 90, amb: s.amb ?? 80, voice: s.voice ?? 100,
    mic: s.micSens ?? 55, look: (s.sensitivity ?? 1) * 100,
    quality: s.quality === 'auto' ? 'high' : s.quality,  // legacy alias
    qName: s.quality,
    brightness: s.brightness ?? 1,
    subtitles: s.subtitles !== false && s.subtitles !== 'off',
    micConsent: s.micConsent,
  };
}

// film-look pass: chromatic aberration, grade, vignette, animated grain
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
    fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      vec2 d = (uv - 0.5) * 0.0012;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + d).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - d).b;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, 1.1);
      col = (col - 0.5) * 1.04 + 0.5;
      col += vec3(0.010, 0.007, -0.005);
      float v = smoothstep(1.42, 0.42, length(uv - 0.5) * 1.55);
      col *= mix(0.78, 1.0, v);
      float g = fract(sin(dot(uv * (time + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
      col += (g - 0.5) * 0.018;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

async function boot() {
  const canvas = document.getElementById('game-canvas');
  const settings = loadSettings();
  const isTouch = 'ontouchstart' in window;

  window.addEventListener('error', (e) => {
    const el = document.getElementById('loading-text');
    if (el && !el.closest('.hidden')) el.textContent = `ERROR: ${e.message}`;
    console.error(e);
  });

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: settings.quality === 'high',
    powerPreference: 'high-performance',
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // perf.js adjusts per profile
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.5 * (settings.brightness ?? 1); // visibility baseline × user brightness
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0b1322, 0.0115);
  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 520);
  scene.add(camera);

  const ctx = {
    THREE, scene, camera, renderer, settings,
    events: new EventBus(),
    world: { colliders: [], occluders: [], isInside: () => false, surfaceAt: () => 'grass' },
    elapsed: 0,
    state: 'loading',
    voicesEnabled: true,
    training: false,
    isTouch,
    subtitles: settings.subtitles,
  };
  if (isTouch) document.body.classList.add('touch');
  window.__nightfall = ctx;

  // ---- performance harness (on-device measurement + dynamic resolution) ----
  initPerf(ctx);
  ctx.q = QUALITY[settings.qName] || QUALITY.balanced;
  ctx.qName = ctx.q.name;
  ctx.saveSettings = persistSettings;
  ctx.setProgress = (id, stats) => recordEnding(id, stats);
  ctx.setBrightness = (b) => { renderer.toneMappingExposure = 1.5 * b; };

  // ---- post-processing ----
  let composer = null;
  if (ctx.q.bloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      settings.qName === 'high' ? 0.42 : 0.3, 0.65, 0.82
    );
    composer.addPass(bloom);
    const grade = new ShaderPass(GradeShader);
    composer.addPass(grade);
    composer.addPass(new OutputPass());
    ctx.bloomPass = bloom;
    ctx.gradePass = grade;
    ctx.composer = composer;
  }

  ctx.audio = createAudio();
  ctx.input = createInput(canvas);
  ctx.input.setSensitivity(settings.look / 100);
  ctx.mic = createMic();
  ctx.mic.setSensitivity(settings.mic / 100);
  ctx.ui = createUI(ctx);
  ctx.ui.bindMenu({
    onStart: () => startGame(false),
    onTraining: () => startGame(true),
    onResume: () => setPaused(false),
  });
  ctx.audio.setVolume('master', settings.master / 100);
  ctx.audio.setVolume('sfx', settings.sfx / 100);
  ctx.audio.setVolume('amb', settings.amb / 100);
  ctx.audio.setVolume('voice', settings.voice / 100);

  // ---------- loading ----------
  ctx.ui.setProgress(0.02, 'Loading audio…');
  await ctx.audio.loadAll((f, name) => ctx.ui.setProgress(0.02 + f * 0.42, `Audio · ${name}`));
  ctx.ui.setProgress(0.46, 'Loading characters…');
  ctx.characters = await createCharacters(ctx);
  ctx.ui.setProgress(0.58, 'Building the compound…');
  ctx.builder = createBuilder(ctx);
  ctx.sky = createSky(ctx);
  ctx.sky.buildEnvironment(); // reflections before the world is added
  ctx.exterior = createExterior(ctx);
  ctx.building = createBuilding(ctx);
  ctx.ui.setProgress(0.78, 'Calling the storm…');
  ctx.weather = createWeather(ctx);
  ctx.perf.setQuality(settings.qName); // apply profile counts now that grass/rain exist
  ctx.cinematics = createCinematics(ctx);
  ctx.ui.setProgress(0.88, 'Deploying agents…');
  ctx.player = createPlayer(ctx);
  ctx.npcs = [
    createNPC(ctx, {
      name: 'RANA', voice: 'k1', tint: 0x4c3f38,
      start: new THREE.Vector3(5.6, 6.8, -2.4), startYaw: 2.6,
      patrol: [
        new THREE.Vector3(5.6, 6.8, -2.4),
        new THREE.Vector3(8.2, 6.8, -4.4),
        new THREE.Vector3(1.2, 6.8, -1.2),
        new THREE.Vector3(-6.2, 6.8, -1.2),
        new THREE.Vector3(1.2, 6.8, -1.2),
      ],
    }),
    createNPC(ctx, {
      name: 'SALIM', voice: 'k2', tint: 0x3a4450,
      start: new THREE.Vector3(4.8, 0, -3.6), startYaw: -1.1,
      patrol: [
        new THREE.Vector3(4.8, 0, -3.6),
        new THREE.Vector3(8.6, 0, -2.2),
        new THREE.Vector3(8.6, 0, 3.6),
        new THREE.Vector3(-1.4, 0, 3.2),
        new THREE.Vector3(-1.6, 0, -1.4),
        new THREE.Vector3(4.8, 0, -3.6),
      ],
    }),
  ];
  ctx.girls = createGirls(ctx);
  ctx.director = createDirector(ctx);
  ctx.ui.setProgress(1, 'Ready');

  // ---------- menu ----------
  ctx.state = 'menu';
  ctx.ui.hideLoading();
  ctx.ui.showMenu();
  ctx.audio.resume();

  const img = new Image();
  img.onload = () => {
    document.getElementById('menu-screen').style.setProperty('--menu-bg', `url(${img.src})`);
    document.getElementById('loading-screen').style.background =
      `linear-gradient(180deg, rgba(3,5,9,0.72), rgba(3,5,9,0.9)), url(${img.src}) center/cover, #05070d`;
  };
  img.src = 'img/menu-bg.jpg';

  function startGame(training) {
    ctx.training = training;
    ctx.state = 'play';
    ctx.ui.hideMenu();
    ctx.audio.startAmbient();
    ctx.audio.resume();

    // ---- microphone: explicit consent, optional, local-only processing ----
    function enableMic() {
      ctx.mic.enable().then((ok) => {
        const el = document.getElementById('mic-enable-state');
        if (el) el.textContent = ok ? 'listening' : 'denied';
        ctx.events.emit('subtitle', {
          speaker: 'SYSTEM',
          text: ok
            ? 'Microphone live — your voice carries in the game. Whisper to stay hidden. Audio never leaves this device.'
            : 'Microphone unavailable — keyboard controls work fully.',
          italic: true,
        });
      });
    }
    function micFallbackLine() {
      const el = document.getElementById('mic-enable-state');
      if (el) el.textContent = 'off';
      ctx.events.emit('subtitle', {
        speaker: 'SYSTEM', text: 'No microphone — the captors cannot hear you. Keyboard controls work fully.', italic: true,
      });
    }
    const saved = loadSavedSettings();
    if (saved.micConsent === true) enableMic();
    else if (saved.micConsent === null) {
      ctx.ui.confirm(
        'VOICE DETECTION\n\nLets the captors hear you through your microphone — whispering, talking or shouting all carry in the game.\n\nAudio is processed on this device only. It is never recorded, stored, or sent anywhere.',
        () => { persistSettings({ micConsent: true }); enableMic(); },
        () => { persistSettings({ micConsent: false }); micFallbackLine(); }
      );
    } else {
      micFallbackLine();
    }
    if (training) {
      ctx.director.d.phase = 'gate';
      ctx.director.setObjective('TRAINING — explore the compound and test your gear');
      ctx.events.emit('subtitle', { speaker: 'COMMAND', text: 'Training mode. No one dies tonight. Learn the house.', italic: true });
    } else {
      ctx.director.startMission();
    }
  }

  function setPaused(on) {
    if (ctx.state !== 'play' && !on) return;
    ctx.state = on ? 'paused' : 'play';
    ctx.ui.showPause(on);
    if (!on && !ctx.cinematics.active) document.body.classList.remove('cinematic');
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (ctx.state === 'play') setPaused(true);
      else if (ctx.state === 'paused') setPaused(false);
    }
  });

  ctx.onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer?.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', ctx.onResize);

  // ---------- main loop ----------
  const clock = new THREE.Clock();
  const compassDirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  let menuAngle = 0.6;

  function menuCamera(dt) {
    menuAngle += dt * 0.045;
    const r = 36;
    camera.position.set(Math.cos(menuAngle) * r, 11 + Math.sin(ctx.elapsed * 0.19) * 1.6, Math.sin(menuAngle) * r - 4);
    camera.lookAt(0, 5.2, -2);
  }

  function frame() {
    requestAnimationFrame(frame);
    const dt = clamp(clock.getDelta(), 0, 0.05);
    ctx.elapsed += dt;
    ctx.perf.sample(dt);
    ctx.perf.tick(performance.now());
    if ((ctx.frameN = (ctx.frameN || 0) + 1) % 30 === 0) ctx.perf.updateLow();
    if (ctx.frameN % 120 === 0) ctx.ui.perfReadout?.(ctx.perf.readout());

    ctx.mic.update(dt);

    if (ctx.state === 'paused') {
      ctx.ui.update(dt, null);
      composer ? composer.render() : renderer.render(scene, camera);
      ctx.input.endFrame();
      return;
    }

    if (ctx.state === 'menu' || ctx.state === 'loading') {
      menuCamera(dt);
    } else {
      ctx.player.update(dt);
    }

    for (const npc of ctx.npcs) npc.update(dt);
    ctx.girls.update(dt, ctx.elapsed);
    ctx.weather.update(dt, ctx.elapsed, camera);
    ctx.sky.update(dt, ctx.elapsed);
    ctx.exterior.update(dt, ctx.elapsed);
    ctx.building.update(dt, ctx.elapsed);
    ctx.cinematics.update(dt);
    if (ctx.state === 'play') ctx.director.update(dt);
    ctx.audio.update(dt, camera);
    if (ctx.gradePass) ctx.gradePass.uniforms.time.value = ctx.elapsed;

    const yaw = ctx.player.yaw;
    const idx = ((Math.round(((-yaw - Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8);
    ctx.ui.update(dt, {
      mag: ctx.player.ammo,
      reserve: ctx.player.reserve,
      reloading: ctx.player.reloading,
      stance: ctx.player.stance,
      compass: compassDirs[idx],
      micLevel: ctx.mic.state.level,
      micActive: ctx.mic.state.enabled && ctx.mic.state.speaking,
      micShouting: ctx.mic.state.shouting,
      girlsLoudness: ctx.girls.loudness,
      alert: Math.max(0, ...ctx.npcs.map((n) => n.alert)) / 100,
      shushVisible: ctx.girls.state.shushPrompt,
      health: ctx.player.health,
    });

    composer ? composer.render() : renderer.render(scene, camera);
    ctx.input.endFrame();
  }
  frame();
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('loading-text');
  if (el) el.textContent = `ERROR: ${err.message}`;
});
