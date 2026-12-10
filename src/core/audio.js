// WebAudio manager: buses, one-shots, positional playback, ambient beds, voice lines.
import { clamp, damp, randRange } from './utils.js';

const FILES = {
  wind_loop: 'audio/wind_loop.wav',
  rain_loop: 'audio/rain_loop.wav',
  thunder: 'audio/thunder.wav',
  door_creak: 'audio/door_creak.wav',
  door_open: 'audio/door_open.wav',
  gunshot: 'audio/gunshot.wav',
  reload: 'audio/reload.wav',
  takedown: 'audio/takedown.wav',
  heartbeat: 'audio/heartbeat.wav',
  stinger: 'audio/stinger.wav',
  alert_sting: 'audio/alert_sting.wav',
  shush: 'audio/shush.wav',
  radio_blip: 'audio/radio_blip.wav',
  ui_click: 'audio/ui_click.wav',
  van_idle: 'audio/van_idle.wav',
  whoosh: 'audio/whoosh.wav',
  cloth: 'audio/cloth.wav',
  flashlight_click: 'audio/flashlight_click.wav',
};
for (const surf of ['grass', 'wood', 'concrete']) {
  for (let i = 1; i <= 3; i++) FILES[`footstep_${surf}_${i}`] = `audio/footstep_${surf}_${i}.wav`;

}

export function createAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  const buffers = new Map();
  const voiceBuffers = new Map();

  const master = ac.createGain(); master.gain.value = 0.85;
  const sfxBus = ac.createGain(); sfxBus.gain.value = 0.9;
  const ambBus = ac.createGain(); ambBus.gain.value = 0.8;
  const voiceBus = ac.createGain(); voiceBus.gain.value = 1.0;
  const duckGain = ac.createGain(); duckGain.gain.value = 1.0;

  // Ambience is ducked while voice lines play.
  ambBus.connect(duckGain); duckGain.connect(master);
  sfxBus.connect(master); voiceBus.connect(master); master.connect(ac.destination);

  // Wind gets a lowpass so it muffles when the player is indoors.
  const windFilter = ac.createBiquadFilter();
  windFilter.type = 'lowpass'; windFilter.frequency.value = 20000;
  windFilter.connect(ambBus);

  let listenerPos = { x: 0, y: 1.6, z: 0 };
  let listenerRight = { x: 1, y: 0, z: 0 };

  async function loadBuffer(url, store, key) {
    if (store.has(key)) return store.get(key);
    const res = await fetch(url);
    const arr = await res.arrayBuffer();
    const buf = await ac.decodeAudioData(arr);
    store.set(key, buf);
    return buf;
  }

  async function loadAll(onProgress) {
    const entries = Object.entries(FILES);
    let done = 0;
    for (const [key, url] of entries) {
      await loadBuffer(url, buffers, key);
      done++;
      onProgress?.(done / entries.length, key);
    }
  }

  function resume() { if (ac.state === 'suspended') ac.resume(); }

  function spatialGainPan(pos, maxDist = 40) {
    const dx = pos.x - listenerPos.x, dy = pos.y - listenerPos.y, dz = pos.z - listenerPos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const vol = clamp(1 - dist / maxDist, 0, 1) ** 1.6;
    const inv = dist > 0.001 ? 1 / dist : 0;
    const pan = clamp((dx * listenerRight.x + dz * listenerRight.z) * inv, -1, 1) * 0.8;
    return { vol, pan, dist };
  }

  function play(name, opts = {}) {
    const buf = buffers.get(name);
    if (!buf) return null;
    resume();
    const { volume = 1, rate = 1, bus = sfxBus, pos = null, maxDist = 45, loop = false, attack = 0.008 } = opts;
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    src.playbackRate.value = rate * randRange(0.985, 1.015);
    const g = ac.createGain();
    let pan = null;
    let vol = volume;
    if (pos) {
      const sp = spatialGainPan(pos, maxDist);
      vol = volume * sp.vol;
      pan = ac.createStereoPanner();
      pan.pan.value = sp.pan;
    }
    const t = ac.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    src.connect(g);
    if (pan) { g.connect(pan); pan.connect(bus); } else { g.connect(bus); }
    src.start(t);
    return {
      src, g, pan,
      stop(fade = 0.1) {
        try {
          g.gain.linearRampToValueAtTime(0, ac.currentTime + fade);
          src.stop(ac.currentTime + fade + 0.02);
        } catch (e) { /* already stopped */ }
      },
      setVolume(v, ramp = 0.1) { g.gain.linearRampToValueAtTime(v, ac.currentTime + ramp); },
    };
  }

  function playAt(name, pos, opts = {}) { return play(name, { ...opts, pos }); }

  async function playVoice(id, opts = {}) {
    // Voice line assets live in /public/voice (generated per-voice with TTS).
    try {
      if (!voiceBuffers.has(id)) {
        const res = await fetch(`voice/${id}.mp3`);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        voiceBuffers.set(id, await ac.decodeAudioData(arr));
      }
    } catch (e) { return null; }
    const buf = voiceBuffers.get(id);
    if (!buf) return null;
    resume();
    const { pos = null, volume = 1, maxDist = 30, bus = voiceBus } = opts;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const g = ac.createGain();
    let pan = null;
    let vol = volume;
    if (pos) {
      const sp = spatialGainPan(pos, maxDist);
      vol = volume * (0.25 + 0.75 * sp.vol);
      pan = ac.createStereoPanner();
      pan.pan.value = sp.pan;
    }
    src.connect(g);
    if (pan) { g.connect(pan); pan.connect(bus); } else { g.connect(bus); }
    // Duck ambience during speech.
    duckGain.gain.cancelScheduledValues(ac.currentTime);
    duckGain.gain.setValueAtTime(duckGain.gain.value, ac.currentTime);
    duckGain.gain.linearRampToValueAtTime(0.45, ac.currentTime + 0.15);
    const dur = buf.duration;
    duckGain.gain.setValueAtTime(0.45, ac.currentTime + dur - 0.1);
    duckGain.gain.linearRampToValueAtTime(1.0, ac.currentTime + dur + 0.35);
    src.start();
    return new Promise((resolve) => { src.onended = () => resolve(); });
  }

  // ---- ambient beds ----
  let windNode = null, rainNode = null, vanNode = null, heartNode = null;
  let indoor = false;
  let heartRate = 1.0;
  let heartAccum = 0;
  const heartVolume = { v: 0 };

  function startAmbient() {
    resume();
    if (!windNode) {
      const buf = buffers.get('wind_loop');
      if (buf) {
        windNode = play('wind_loop', { loop: true, volume: 0.75, bus: windFilter, attack: 1.5 });
      }
    }
    if (!rainNode && buffers.get('rain_loop')) {
      rainNode = play('rain_loop', { loop: true, volume: 0.25, bus: ambBus, attack: 2.0 });
    }
    if (!vanNode && buffers.get('van_idle')) {
      vanNode = play('van_idle', { loop: true, volume: 0.35, bus: ambBus, pos: { x: 0, y: 1, z: 30 }, maxDist: 55, attack: 2.0 });
    }
    if (!heartNode && buffers.get('heartbeat')) {
      heartNode = play('heartbeat', { loop: true, volume: 0, bus: sfxBus, attack: 0.01 });
    }
  }

  function setIndoor(v) {
    indoor = v;
    windFilter.frequency.setTargetAtTime(v ? 420 : 20000, ac.currentTime, 0.4);
  }

  function setTension(t) {
    // t: 0..1 — drives heartbeat volume/rate.
    heartVolume.v = damp(heartVolume.v, t, 2, 0.05);
    heartRate = 0.85 + t * 0.9;
    if (heartNode) heartNode.setVolume(heartVolume.v * 0.8, 0.4);
    if (heartNode) heartNode.src.playbackRate.setTargetAtTime(heartRate, ac.currentTime, 0.5);
    if (rainNode) rainNode.setVolume(indoor ? 0.12 : 0.3, 0.5);
    if (windNode) windNode.setVolume(indoor ? 0.32 : 0.8, 0.5);
    if (vanNode) vanNode.setVolume(indoor ? 0.12 : 0.38, 0.5);
  }

  function update(dt, camera) {
    if (!camera) return;
    listenerPos = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
    const e = camera.matrixWorld.elements;
    listenerRight = { x: e[0], y: e[1], z: e[2] };
  }

  function setVolume(bus, v) {
    if (bus === 'master') master.gain.value = v;
    else if (bus === 'sfx') sfxBus.gain.value = v;
    else if (bus === 'amb') ambBus.gain.value = v;
    else if (bus === 'voice') voiceBus.gain.value = v;
  }

  return {
    ac, loadAll, resume, play, playAt, playVoice, startAmbient,
    setIndoor, setTension, update, setVolume,
    get indoor() { return indoor; },
  };
}
