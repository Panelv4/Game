// The three captives v3: distinct personalities (Priya/Ananya/Kavya), per-character
// dialogue, trust progression, whisper loudness mechanic, animated escort with
// walk/run + stair navigation.
import * as THREE from 'three';
import { clamp, randRange, damp } from '../core/utils.js';
import { resolveCircleXZ, groundHeightAt } from '../core/physics.js';
import { speak, pickLine, GIRL_WHISPERS, GIRL_LOUD, GIRL_FREED, GIRL_LINES } from '../game/dialogue.js';

export function createGirls(ctx) {
  // personality drives talk frequency, fear loudness, escort spacing
  const specs = [
    { id: 'priya',  name: 'PRIYA',  tint: 0xb3404a, x: -8.7, z: -3.9, yaw: 1.2, talkP: 0.30, fear: 0.55, followDist: 1.0 },
    { id: 'ananya', name: 'ANANYA', tint: 0x5277b8, x: -8.2, z: -1.6, yaw: 1.9, talkP: 0.52, fear: 0.95, followDist: 0.8 },
    { id: 'kavya',  name: 'KAVYA',  tint: 0x2f8f74, x: -8.6, z: 0.6,  yaw: 1.5, talkP: 0.18, fear: 0.65, followDist: 1.25 },
  ];

  const list = specs.map((s) => {
    const girl = ctx.characters.makeGirl({ tint: s.tint, scale: randRange(0.94, 1.0) });
    girl.group.position.set(s.x, 0, s.z);
    girl.group.rotation.y = s.yaw;
    ctx.scene.add(girl.group);
    return { ...s, girl, freed: false, moveSpeed: 0, sway: Math.random() * 10, trust: 0.5, talkTimer: randRange(6, 16) };
  });

  // per-character speech: subtitle always; voice clip when the line carries one
  function girlSay(g, line, opts = {}) {
    if (!line) return;
    ctx.events.emit('subtitle', {
      speaker: g.name, text: line.text, italic: opts.italic !== false,
    });
    if (line.voice && ctx.voicesEnabled) {
      ctx.audio.playVoice(line.voice, {
        pos: opts.pos ? { x: opts.pos.x, y: opts.pos.y ?? 1.2, z: opts.pos.z } : null,
        volume: opts.volume ?? 0.95,
        maxDist: opts.maxDist ?? 22,
      });
    } else if (opts.clothSound) {
      ctx.audio.play('cloth', { volume: 0.3, pos: opts.pos, maxDist: 12 });
    }
  }

  function pickGirlLine(g, poolName) {
    const pools = GIRL_LINES[g.id];
    const pool = pools?.[poolName];
    return pool?.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  }

  const state = {
    loudness: 16,
    chatterTimer: randRange(10, 22),
    loudTimer: randRange(38, 60),
    overThresholdTimer: 0,
    shushPrompt: false,
    anyFreed: false,
  };

  const followOffsets = [
    new THREE.Vector3(-1.15, 0, 1.4),
    new THREE.Vector3(1.15, 0, 1.6),
    new THREE.Vector3(0, 0, 2.6),
  ];
  const tmpTarget = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  function roomCenter() {
    return ctx.world.building?.girlsRoom?.clone?.() ?? new THREE.Vector3(-8.2, 0, -2.2);
  }

  function shush() {
    if (state.loudness < 8 && state.anyFreed) {
      speak(ctx, 'agent_move', { maxDist: 20 });
      return;
    }
    state.loudness = clamp(state.loudness - 52, 0, 100);
    state.overThresholdTimer = 0;
    state.shushPrompt = false;
    ctx.audio.play('shush', { volume: 0.7 });
    speak(ctx, Math.random() < 0.5 ? 'agent_shh' : 'agent_speaklow', { maxDist: 22 });
    setTimeout(() => {
      ctx.events.emit('subtitle', { speaker: 'PRIYA', text: 'Sorry... we will keep it down.', italic: true });
      ctx.audio.play('cloth', { volume: 0.35, pos: roomCenter(), maxDist: 14 });
    }, 2200);
    ctx.events.emit('shushed', {});
  }

  function free(playerPos) {
    if (state.anyFreed) return;
    state.anyFreed = true;
    state.loudness = clamp(state.loudness + 12, 0, 100);
    for (const g of list) {
      g.freed = true;
      g.trust = clamp(g.trust + 0.1, 0, 1);
    }
    ctx.audio.play('cloth', { volume: 0.6, pos: roomCenter(), maxDist: 18 });
    // each girl reacts in her own voice
    list.forEach((g, i) => {
      setTimeout(() => girlSay(g, pickGirlLine(g, 'freed'), { pos: g.girl.group.position, maxDist: 24 }), 700 + i * 1600);
    });
    setTimeout(() => speak(ctx, pickLine(GIRL_FREED), { pos: roomCenter(), maxDist: 24 }), 300);
    ctx.events.emit('girlsFreed', {});
  }

  function update(dt, elapsed) {
    if (!state.anyFreed) {
      // ---- captive behaviour: huddled, whispering, occasional crying ----
      state.loudness = clamp(state.loudness - dt * 2.1, 0, 100);

      state.chatterTimer -= dt;
      if (state.chatterTimer <= 0) {
        state.chatterTimer = randRange(12, 26);
        // weighted by personality: Ananya talks most, Kavya least
        const total = list.reduce((a, g) => a + g.talkP, 0);
        let r = Math.random() * total;
        const g = list.find((x) => (r -= x.talkP) <= 0) || list[0];
        if (Math.random() < 0.35) {
          // legacy voice clip (subtitled)
          const key = pickLine(GIRL_WHISPERS);
          speak(ctx, key, { pos: roomCenter(), maxDist: 12, volume: 0.75 });
          if (key === 'g2_shh') state.loudness = clamp(state.loudness + 10, 0, 100);
        } else {
          girlSay(g, pickGirlLine(g, 'idle'), { pos: roomCenter(), maxDist: 12, volume: 0.8, clothSound: true });
        }
      }

      state.loudTimer -= dt;
      if (state.loudTimer <= 0) {
        state.loudTimer = randRange(42, 75);
        // the most fearful girl is the one who raises her voice
        const g = list.reduce((a, b) => (b.fear > a.fear ? b : a), list[0]);
        girlSay(g, pickGirlLine(g, 'scared'), { pos: roomCenter(), maxDist: 18, volume: 1.15 });
        if (Math.random() < 0.5) speak(ctx, pickLine(GIRL_LOUD), { pos: roomCenter(), maxDist: 18, volume: 1.15 });
        state.loudness = clamp(state.loudness + 34 * g.fear + 12, 0, 100);
        ctx.events.emit('girlsGettingLoud', {});
      }

      const p = ctx.player;
      if (p && ctx.mic.state.speaking && ctx.mic.voiceTier() >= 2) {
        const d = p.position.distanceTo(roomCenter());
        if (d < 8) state.loudness = clamp(state.loudness + dt * 14, 0, 100);
      }

      if (state.loudness > 72) {
        state.overThresholdTimer += dt;
        if (state.overThresholdTimer > 8) {
          state.overThresholdTimer = 0;
          state.loudness = clamp(state.loudness + 6, 0, 100);
          ctx.events.emit('noise', { pos: roomCenter(), radius: 15, type: 'voice' });
          ctx.audio.play('radio_blip', { volume: 0.3, rate: 0.8, pos: roomCenter(), maxDist: 16 });
        }
        if (!state.shushPrompt) {
          state.shushPrompt = true;
          ctx.events.emit('shushPrompt', { show: true });
        }
      } else if (state.shushPrompt && state.loudness < 55) {
        state.shushPrompt = false;
        ctx.events.emit('shushPrompt', { show: false });
      }

      // idle animation: nervous sway + occasional look-around
      for (const g of list) {
        g.sway += dt;
        g.girl.play('idle', 0.4, { timeScale: 0.82 + Math.sin(g.sway * 0.7) * 0.06 });
        g.girl.update(dt);
        g.girl.group.rotation.y = g.yaw + Math.sin(g.sway * 0.23) * 0.16;
      }
      return;
    }

    // ---- escort behaviour ----
    state.loudness = clamp(state.loudness - dt * 3.2, 0, 100);
    const p = ctx.player;
    if (!p) return;
    const yaw = p.yaw;
    list.forEach((g, i) => {
      // per-character escort line every so often
      g.talkTimer -= dt;
      if (g.talkTimer <= 0) {
        g.talkTimer = randRange(24, 50) / (g.talkP + 0.35);
        girlSay(g, pickGirlLine(g, 'escort'), { pos: g.girl.group.position, maxDist: 18, clothSound: true });
      }
      const off = followOffsets[i % followOffsets.length].clone().multiplyScalar(g.followDist);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const target = tmpTarget.copy(p.position).add(off);
      const d = g.girl.group.position.distanceTo(target);
      const speed = d > 5.5 ? 3.6 : d > 1.7 ? 2.15 : 0;
      g.moveSpeed = speed;
      if (speed > 0.05) {
        const dir = tmpDir.copy(target).sub(g.girl.group.position);
        dir.y = 0;
        const dist = dir.length() || 1;
        dir.divideScalar(dist);
        g.girl.group.position.addScaledVector(dir, speed * dt);
        resolveCircleXZ(g.girl.group.position, 0.34, ctx.world.colliders, 1.6);
        const gY = groundHeightAt(g.girl.group.position, ctx.world.colliders, g.girl.group.position.y);
        g.girl.group.position.y = damp(g.girl.group.position.y, gY, 10, dt);
        const targetYaw = Math.atan2(dir.x, dir.z);
        g.girl.group.rotation.y += (((targetYaw - g.girl.group.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 6);
        g.girl.play(speed > 3.1 ? 'run' : 'walk', 0.3, { timeScale: clamp(speed / 1.5, 0.85, 1.5) });
      } else {
        g.girl.play('idle', 0.35, { timeScale: 1 });
      }
      g.girl.update(dt);
    });
  }

  function anyNear(pos, radius) {
    return list.some((g) => g.girl.group.position.distanceTo(pos) < radius);
  }

  // ---- trust progression (0..1 per girl) ----
  function modifyTrust(id, delta) {
    const g = list.find((x) => x.id === id);
    if (g) g.trust = clamp(g.trust + delta, 0, 1);
  }
  function trustOf(id) {
    return list.find((x) => x.id === id)?.trust ?? 0.5;
  }

  const api = {
    list, state, update, shush, free, anyNear, roomCenter, modifyTrust, trustOf,
    girlSay, // director uses this for the story lines on arrival
  };
  Object.defineProperties(api, {
    anyFreed: { get: () => state.anyFreed },
    allFreed: { get: () => list.every((g) => g.freed) },
    loudness: { get: () => state.loudness },
    avgTrust: { get: () => list.reduce((a, g) => a + g.trust, 0) / list.length },
  });
  return api;
}
