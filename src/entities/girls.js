// The three rescued girls: whispering, loudness ("keep them quiet!") mechanic, escort behaviour.
import * as THREE from 'three';
import { clamp, randRange } from '../core/utils.js';
import { resolveCircleXZ } from '../core/physics.js';
import { speak, pickLine, GIRL_WHISPERS, GIRL_LOUD, GIRL_FREED } from '../game/dialogue.js';

export function createGirls(ctx) {
  const specs = [
    { name: 'PRIYA', blanket: 0x7a4a44, hair: 0x14100e, skin: 0xc79a74, x: 2.55, z: -13.15, voice: 'g1' },
    { name: 'ANANYA', blanket: 0x44557a, hair: 0x2b1a12, skin: 0xb98a66, x: 5.5, z: -12.95, voice: 'g2' },
    { name: 'KAVYA', blanket: 0x5c4a70, hair: 0x0e0a08, skin: 0xa87a58, x: 8.3, z: -13.3, voice: 'g1' },
  ];

  const list = specs.map((s) => {
    const girl = ctx.characters.makeGirl({ blanket: s.blanket, hair: s.hair, skin: s.skin, scale: 0.97 });
    girl.group.position.set(s.x, 0, s.z);
    girl.group.rotation.y = Math.PI + randRange(-0.5, 0.5); // faces south toward the door
    ctx.scene.add(girl.group);
    return {
      ...s, girl,
      freed: false,
      followOffset: new THREE.Vector3(),
      moveSpeed: 0,
    };
  });

  const state = {
    loudness: 16,          // 0..100 — how loudly the girls are talking/crying
    chatterTimer: randRange(10, 22),
    loudTimer: randRange(38, 60),
    overThresholdTimer: 0,
    shushPrompt: false,
    anyFreed: false,
    followPhase: Math.random() * 10,
  };

  const followOffsets = [
    new THREE.Vector3(-1.15, 0, 1.4),
    new THREE.Vector3(1.15, 0, 1.6),
    new THREE.Vector3(0, 0, 2.6),
  ];

  function roomCenter() { return new THREE.Vector3(5.5, 1.2, -12); }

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
    // the girls answer softly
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
      g.girl.setMode('standing');
    }
    ctx.audio.play('cloth', { volume: 0.6, pos: roomCenter(), maxDist: 18 });
    speak(ctx, pickLine(GIRL_FREED), { pos: roomCenter(), maxDist: 24 });
    ctx.events.emit('girlsFreed', {});
  }

  function update(dt, elapsed) {
    // ---- loudness dynamics (while captive) ----
    if (!state.anyFreed) {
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
        // a burst of crying — this is what the player must shush
        speak(ctx, pickLine(GIRL_LOUD), { pos: roomCenter(), maxDist: 18, volume: 1.15 });
        state.loudness = clamp(state.loudness + 34, 0, 100);
        ctx.events.emit('girlsGettingLoud', {});
      }

      // the player's own voice can panic them if he is close and loud
      const p = ctx.player;
      if (p && ctx.mic.state.speaking && ctx.mic.voiceTier() >= 2) {
        const d = p.position.distanceTo(roomCenter());
        if (d < 8) state.loudness = clamp(state.loudness + dt * 14, 0, 100);
      }

      // over the line -> they are audible to the guards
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
    } else {
      // ---- escort behaviour ----
      state.loudness = clamp(state.loudness - dt * 3.2, 0, 100);
      const p = ctx.player;
      state.followPhase += dt;
      if (p) {
        const yaw = p.yaw;
        list.forEach((g, i) => {
          const off = followOffsets[i % followOffsets.length].clone();
          off.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
          const target = tmpTarget.copy(p.position).add(off);
          const d = g.girl.group.position.distanceTo(target);
          const speed = d > 4.5 ? 3.4 : d > 1.6 ? 2.1 : 0;
          g.moveSpeed = speed;
          if (speed > 0.05) {
            const dir = tmpDir.copy(target).sub(g.girl.group.position);
            dir.y = 0;
            const dist = dir.length() || 1;
            dir.divideScalar(dist);
            g.girl.group.position.addScaledVector(dir, speed * dt);
            resolveCircleXZ(g.girl.group.position, 0.34, ctx.world.colliders);
            const targetYaw = Math.atan2(dir.x, dir.z);
            g.girl.group.rotation.y += (((targetYaw - g.girl.group.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 6);
          }
          g.girl.update(dt, elapsed, speed > 0.3);
        });
      }
      return;
    }

    for (const g of list) {
      g.girl.update(dt, elapsed, false);
    }
  }

  const tmpTarget = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  function anyNear(pos, radius) {
    return list.some((g) => g.girl.group.position.distanceTo(pos) < radius);
  }

  return {
    list, state, update, shush, free, anyNear, roomCenter,
    get anyFreed() { return state.anyFreed; },
    get allFreed() { return list.every((g) => g.freed); },
    get loudness() { return state.loudness; },
  };
}
