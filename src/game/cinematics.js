// Cinematic camera sequences + screen shake.
import * as THREE from 'three';
import { easeInOutSine, easeOutCubic } from '../core/utils.js';

export function createCinematics(ctx) {
  let active = null;
  const shakeState = { amount: 0 };

  ctx.events.on('shake', ({ strength }) => {
    shakeState.amount = Math.min(1.1, shakeState.amount + strength);
  });

  function play(shots, onDone) {
    active = { shots, idx: 0, t: 0, onDone };
    for (const s of shots) s._started = false;
    ctx.events.emit('cinematic', { active: true });
  }

  function stop() {
    active = null;
    ctx.events.emit('cinematic', { active: false });
    ctx.camera.fov = 68;
    ctx.camera.updateProjectionMatrix();
  }

  function update(dt) {
    // decaying screen shake (works during gameplay too)
    if (shakeState.amount > 0.001) {
      const s = shakeState.amount;
      ctx.camera.position.x += (Math.random() - 0.5) * s * 0.16;
      ctx.camera.position.y += (Math.random() - 0.5) * s * 0.13;
      ctx.camera.rotateZ((Math.random() - 0.5) * s * 0.03);
      shakeState.amount = Math.max(0, s - dt * 1.5);
    }
    if (!active) return;

    const shot = active.shots[active.idx];
    active.t += dt;
    const k = Math.min(1, active.t / shot.dur);
    const e = shot.ease ? shot.ease(k) : easeInOutSine(k);

    ctx.camera.position.lerpVectors(shot.fromPos, shot.toPos, e);
    const look = new THREE.Vector3().lerpVectors(shot.fromLook, shot.toLook, e);
    ctx.camera.lookAt(look);
    if (shot.fovFrom != null) {
      ctx.camera.fov = shot.fovFrom + ((shot.fovTo ?? shot.fovFrom) - shot.fovFrom) * e;
      ctx.camera.updateProjectionMatrix();
    }

    if (!shot._started) {
      shot._started = true;
      if (shot.voice) ctx.audio.playVoice(shot.voice);
      if (shot.sfx) ctx.audio.play(shot.sfx, { volume: shot.sfxVolume ?? 0.6, rate: shot.sfxRate ?? 1 });
      if (shot.onEnter) shot.onEnter();
    }

    if (k >= 1) {
      active.idx++;
      if (active.idx >= active.shots.length) {
        const done = active.onDone;
        active = null;
        ctx.events.emit('cinematic', { active: false });
        ctx.camera.fov = 68;
        ctx.camera.updateProjectionMatrix();
        done?.();
      }
    }
  }

  return {
    play, stop, update,
    get active() { return !!active; },
    easeOutCubic,
  };
}
