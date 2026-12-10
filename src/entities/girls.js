// The three girls v2: fully animated characters (retargeted Mixamo rig), whisper
// loudness mechanic, escort behaviour with walk/run + stair navigation.
import * as THREE from 'three';
import { clamp, randRange, damp } from '../core/utils.js';
import { resolveCircleXZ, groundHeightAt } from '../core/physics.js';
import { speak, pickLine, GIRL_WHISPERS, GIRL_LOUD, GIRL_FREED } from '../game/dialogue.js';

export function createGirls(ctx) {
  const specs = [
    { name: 'PRIYA', tint: 0x9a7f6a, x: -8.7, z: -3.9, yaw: 1.2 },
    { name: 'ANANYA', tint: 0x8a6f5c, x: -8.2, z: -1.6, yaw: 1.9 },
    { name: 'KAVYA', tint: 0xa8886e, x: -8.6, z: 0.6, yaw: 1.5 },
  ];

  const list = specs.map((s) => {
    const girl = ctx.characters.makeGirl({ tint: s.tint, scale: randRange(0.94, 1.0) });
    girl.group.position.set(s.x, 0, s.z);
    girl.group.rotation.y = s.yaw;
    ctx.scene.add(girl.group);
    return { ...s, girl, freed: false, moveSpeed: 0, sway: Math.random() * 10 };
  });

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

  function roomCenter() { return new THREE.Vector3(-8.2, 0, -1.6); }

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
    for (const g of list) g.freed = true;
    ctx.audio.play('cloth', { volume: 0.6, pos: roomCenter(), maxDist: 18 });
    speak(ctx, pickLine(GIRL_FREED), { pos: roomCenter(), maxDist: 24 });
    ctx.events.emit('girlsFreed', {});
  }

  function update(dt, elapsed) {
    if (!state.anyFreed) {
      // ---- captive behaviour: huddled, whispering, occasional crying ----
      state.loudness = clamp(state.loudness - dt * 2.1, 0, 100);

      state.chatterTimer -= dt;
      if (state.chatterTimer <= 0) {
        state.chatterTimer = randRange(18, 34);
        const key = pickLine(GIRL_WHISPERS);
        speak(ctx, key, { pos: roomCenter(), maxDist: 12, volume: 0.75 });
        if (key === 'g2_shh') state.loudness = clamp(state.loudness + 10, 0, 100);
      }

      state.loudTimer -= dt;
      if (state.loudTimer <= 0) {
        state.loudTimer = randRange(42, 75);
        speak(ctx, pickLine(GIRL_LOUD), { pos: roomCenter(), maxDist: 18, volume: 1.15 });
        state.loudness = clamp(state.loudness + 34, 0, 100);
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
      const off = followOffsets[i % followOffsets.length].clone();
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

  const api = {
    list, state, update, shush, free, anyNear, roomCenter,
  };
  Object.defineProperties(api, {
    anyFreed: { get: () => state.anyFreed },
    allFreed: { get: () => list.every((g) => g.freed) },
    loudness: { get: () => state.loudness },
  });
  return api;
}
