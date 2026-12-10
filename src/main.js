// NIGHTFALL — Silent Extraction. Bootstrap + main loop.
import * as THREE from 'three';
import { EventBus, clamp, randRange } from './core/utils.js';
import { createAudio } from './core/audio.js';
import { createInput } from './core/input.js';
import { createMic } from './core/mic.js';
import { createUI } from './ui/ui.js';
import { createBuilder } from './world/builder.js';
import { createSky } from './world/sky.js';
import { createWeather } from './world/weather.js';
import { createExterior } from './world/exterior.js';
import { createInterior } from './world/interior.js';
import { createCharacters } from './entities/characters.js';
import { createPlayer } from './entities/player.js';
import { createNPC } from './entities/npc.js';
import { createGirls } from './entities/girls.js';
import { createCinematics } from './game/cinematics.js';
import { createDirector } from './game/director.js';

const DEFAULT_SETTINGS = {
  master: 85, sfx: 90, amb: 80, voice: 100, mic: 55, look: 100, quality: 'medium',
};

function loadSettings() {
  try {
    const raw = localStorage.getItem('nightfall_settings');
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (e) { /* ignore */ }
  return { ...DEFAULT_SETTINGS };
}

async function boot() {
  const canvas = document.getElementById('game-canvas');
  const settings = loadSettings();
  const isTouch = 'ontouchstart' in window;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: settings.quality !== 'low',
    powerPreference: 'high-performance',
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, settings.quality === 'high' ? 2 : 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0a1222, 0.0125);
  const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 520);
  scene.add(camera);

  const ctx = {
    THREE, scene, camera, renderer, settings,
    events: new EventBus(),
    world: { colliders: [], occluders: [], isInside: () => false, surfaceAt: () => 'grass' },
    elapsed: 0,
    state: 'loading', // loading | menu | play | paused
    voicesEnabled: true,
    training: false,
    isTouch,
  };
  window.__nightfall = ctx;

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
  await ctx.audio.loadAll((f, name) => ctx.ui.setProgress(0.02 + f * 0.5, `Audio · ${name}`));
  ctx.ui.setProgress(0.55, 'Loading characters…');
  ctx.characters = await createCharacters(ctx);
  ctx.ui.setProgress(0.68, 'Building the compound…');
  ctx.builder = createBuilder(ctx);
  ctx.exterior = createExterior(ctx);
  ctx.interior = createInterior(ctx);
  ctx.ui.setProgress(0.82, 'Calling the storm…');
  ctx.sky = createSky(ctx);
  ctx.weather = createWeather(ctx);
  ctx.cinematics = createCinematics(ctx);
  ctx.ui.setProgress(0.92, 'Deploying agents…');
  ctx.player = createPlayer(ctx);
  ctx.npcs = [
    createNPC(ctx, {
      name: 'RANA', voice: 'k1', tint: 0x4c3f38,
      start: new THREE.Vector3(-6.2, 0, -11.2), startYaw: 2.4,
      patrol: [
        new THREE.Vector3(-6.2, 0, -11.2),
        new THREE.Vector3(-8.6, 0, -14.4),
        new THREE.Vector3(-3.2, 0, -13.6),
        new THREE.Vector3(-6.2, 0, -11.2),
      ],
    }),
    createNPC(ctx, {
      name: 'SALIM', voice: 'k2', tint: 0x3a4450,
      start: new THREE.Vector3(-3.4, 0, -14.2), startYaw: -1.2,
      patrol: [
        new THREE.Vector3(-3.4, 0, -14.2),
        new THREE.Vector3(-8.8, 0, -9.6),
        new THREE.Vector3(-4.6, 0, -9.2),
        new THREE.Vector3(-3.4, 0, -14.2),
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

  // menu backdrop image (generated art), used as CSS background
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
    // the mic makes the world hear you — ask politely on first run
    ctx.mic.enable().then((ok) => {
      const el = document.getElementById('mic-enable-state');
      if (el) el.textContent = ok ? 'listening' : 'denied';
      ctx.events.emit('subtitle', {
        speaker: 'SYSTEM',
        text: ok
          ? 'Microphone live — your voice carries in the game. Whisper to stay hidden.'
          : 'Microphone off — enable it in settings for voice detection.',
        italic: true,
      });
    });
    if (training) {
      ctx.director.d.phase = 'infiltrate';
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

  // pause key handling (works across states)
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (ctx.state === 'play') setPaused(true);
      else if (ctx.state === 'paused') setPaused(false);
    }
  });

  // ---------- resize ----------
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---------- main loop ----------
  const clock = new THREE.Clock();
  const compassDirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  let menuAngle = 0.6;

  function menuCamera(dt) {
    menuAngle += dt * 0.045;
    const r = 34;
    camera.position.set(Math.cos(menuAngle) * r, 9 + Math.sin(ctx.elapsed * 0.19) * 1.4, Math.sin(menuAngle) * r + 2);
    camera.lookAt(0, 2.4, -8);
  }

  function frame() {
    requestAnimationFrame(frame);
    const dt = clamp(clock.getDelta(), 0, 0.05);
    ctx.elapsed += dt;

    ctx.mic.update(dt);

    if (ctx.state === 'paused') {
      ctx.ui.update(dt, null);
      renderer.render(scene, camera);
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
    ctx.interior.update(dt, ctx.elapsed);
    ctx.cinematics.update(dt);
    if (ctx.state === 'play') ctx.director.update(dt);
    ctx.audio.update(dt, camera);

    // HUD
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
    });

    renderer.render(scene, camera);
    ctx.input.endFrame();
  }
  frame();
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('loading-text');
  if (el) el.textContent = `ERROR: ${err.message}`;
});
