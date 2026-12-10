// Kidnapper NPC v2: patrol, hearing (incl. player's mic voice), vision, alert/panic,
// screams + ally-down reactions, hit flinches, strafing combat, stair navigation.
import * as THREE from 'three';
import { clamp, damp, randRange, pick, angleDiff } from '../core/utils.js';
import { resolveCircleXZ, hasLineOfSight, groundHeightAt } from '../core/physics.js';
import {
  speak, pickLine, NPC_CHATTER, NPC_HEAR_VOICE, NPC_HEAR_NOISE, NPC_ALERT,
  NPC_REACT_ALLY, NPC_REACT_BODY, NPC_HURT,
} from '../game/dialogue.js';

function yawToDir(dx, dz) { return Math.atan2(-dx, -dz); }

export function createNPC(ctx, cfg) {
  const char = ctx.characters.makeSoldier({ tint: cfg.tint, scale: cfg.scale ?? 1 });
  const group = char.group;
  group.position.copy(cfg.start);
  group.rotation.y = cfg.startYaw ?? 0;
  ctx.scene.add(group);

  // rifle prop
  const rifle = new THREE.Group();
  const rifleMat = new THREE.MeshStandardMaterial({ color: 0x111419, roughness: 0.5, metalness: 0.7, envMapIntensity: 1.3 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.62), rifleMat);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 8), rifleMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = -0.46;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.2), rifleMat);
  stock.position.z = 0.36;
  rifle.add(body, barrel, stock);
  rifle.position.set(0.17, 1.16, 0.32);
  rifle.rotation.set(-0.22, 0.12, 0.06);
  rifle.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  group.add(rifle);

  const npc = {
    name: cfg.name,
    voice: cfg.voice,
    group,
    char,
    state: 'idle',      // idle | suspicious | search | alert | down
    alert: 0,
    health: 100,
    lastKnown: null,
    lastStimulus: -999,
    heardVoice: false,
    waypointIdx: 0,
    waitTimer: randRange(1.5, 4),
    chatterTimer: randRange(14, 30),
    reactionCd: 0,
    fireTimer: randRange(0.4, 1.2),
    scanYaw: 0,
    downTimer: 0,
    isDown: false,
    speed: 0,
    moving: false,
    rage: 0,            // seconds of heightened aggression after witnessing violence
    flinch: 0,          // hit-stun timer
    strafeDir: Math.random() < 0.5 ? 1 : -1,
    bodyTarget: null,   // position of a downed ally to investigate
    visionAcc: Math.random() * 0.1, // staggered 10 Hz vision ticks
  };

  const patrol = cfg.patrol ?? [cfg.start.clone()];
  const eyePos = new THREE.Vector3();
  const chestPos = new THREE.Vector3();
  const _vToPlayer = new THREE.Vector3();
  const _vNorm = new THREE.Vector3();
  const _fwd = new THREE.Vector3();

  function eye() { return eyePos.set(group.position.x, group.position.y + 1.62, group.position.z); }
  function chest() { return chestPos.set(group.position.x, group.position.y + 1.25, group.position.z); }
  // scratch vector — callers must consume immediately, never store
  function forwardVec() {
    const y = group.rotation.y;
    return _fwd.set(-Math.sin(y), 0, -Math.cos(y)).normalize();
  }

  function moveToward(target, speed, dt) {
    const dx = target.x - group.position.x;
    const dz = target.z - group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.12) { npc.moving = false; npc.speed = 0; return true; }
    const inv = 1 / dist;
    group.position.x += dx * inv * speed * dt;
    group.position.z += dz * inv * speed * dt;
    resolveCircleXZ(group.position, 0.42, ctx.world.colliders, 1.8);
    // stair-aware vertical movement
    const g = groundHeightAt(group.position, ctx.world.colliders, group.position.y);
    group.position.y = damp(group.position.y, g, 10, dt);
    const targetYaw = yawToDir(dx * inv, dz * inv);
    group.rotation.y += angleDiff(targetYaw, group.rotation.y) * Math.min(1, dt * 7);
    npc.moving = true;
    npc.speed = speed;
    return dist < 0.55;
  }

  function lookAt(yaw, dt, rate = 5) {
    group.rotation.y += angleDiff(yaw, group.rotation.y) * Math.min(1, dt * rate);
  }

  function animate() {
    if (npc.speed > 3.1) {
      char.play('run', 0.25, { timeScale: clamp(npc.speed / 5.2, 0.8, 1.35) });
    } else if (npc.speed > 0.4) {
      char.play('walk', 0.28, { timeScale: clamp(npc.speed / 1.55, 0.7, 1.7) });
    } else {
      char.play('idle', 0.3, { timeScale: npc.flinch > 0 ? 2.2 : 1 });
    }
  }

  function addAlert(amount, stimulusPos = null, heardVoice = false) {
    if (npc.isDown) return;
    npc.alert = clamp(npc.alert + amount, 0, 100);
    npc.lastStimulus = ctx.elapsed;
    if (stimulusPos) {
      npc.lastKnown = (npc.lastKnown ?? new THREE.Vector3()).copy(stimulusPos);
    }
    if (heardVoice) npc.heardVoice = true;
    if (npc.alert >= 85 && npc.state !== 'alert') {
      enterAlert();
    } else if (npc.alert >= 38 && npc.state === 'idle') {
      npc.state = 'suspicious';
      if (npc.reactionCd <= 0) {
        const pool = heardVoice ? NPC_HEAR_VOICE[npc.voice] : NPC_HEAR_NOISE[npc.voice];
        speak(ctx, pickLine(pool), { pos: group.position, maxDist: 30 });
        npc.reactionCd = 6;
      }
    } else if (npc.alert >= 22 && npc.state === 'idle' && npc.reactionCd <= 0) {
      speak(ctx, pickLine(NPC_HEAR_NOISE[npc.voice]), { pos: group.position, maxDist: 24 });
      npc.reactionCd = 7;
    }
  }

  function enterAlert() {
    if (npc.state === 'alert') return;
    npc.state = 'alert';
    npc.lastStimulus = ctx.elapsed;
    speak(ctx, pickLine(NPC_ALERT[npc.voice]), { pos: group.position, maxDist: 34 });
    ctx.audio.play('alert_sting', { volume: 0.42 });
    for (const other of ctx.npcs) {
      if (other !== npc && !other.isDown && other.state !== 'alert') {
        other.addAlert(62, npc.lastKnown ?? group.position);
      }
    }
    ctx.events.emit('alerted', { npc });
  }

  // ---- witness an ally go down ----
  function onAllyDown({ npc: downed, cause }) {
    if (npc.isDown || downed === npc) return;
    const d = group.position.distanceTo(downed.position);
    if (d > 34) return;
    // scream!
    speak(ctx, pickLine(NPC_REACT_ALLY[npc.voice]), { pos: group.position, maxDist: 40, volume: 1.2 });
    ctx.audio.play('alert_sting', { volume: 0.5 });
    ctx.events.emit('shake', { strength: 0.12 });
    npc.rage = 26;
    npc.bodyTarget = downed.position.clone();
    addAlert(100, ctx.player?.position ?? downed.position);
  }
  ctx.events.on('npcDown', onAllyDown);

  // ---- take fire ----
  function damage(amount) {
    if (npc.isDown) return;
    npc.health -= amount;
    npc.flinch = 0.5;
    if (npc.health <= 0) {
      down('shot');
    } else {
      if (npc.reactionCd <= 0 && Math.random() < 0.75) {
        speak(ctx, pickLine(NPC_HURT[npc.voice]), { pos: group.position, maxDist: 32, volume: 1.15 });
        npc.reactionCd = 4.5;
      }
      addAlert(100, ctx.player?.position ?? group.position);
    }
  }

  function down(cause = 'takedown') {
    if (npc.isDown) return;
    npc.isDown = true;
    npc.state = 'down';
    npc.downTimer = 0;
    ctx.audio.playAt('takedown', group.position, { volume: cause === 'takedown' ? 0.85 : 0.7, rate: cause === 'takedown' ? 1 : 0.85, maxDist: 22 });
    ctx.audio.playAt('cloth', group.position, { volume: 0.5, maxDist: 14 });
    // the dying scream — everyone hears a body fall
    ctx.events.emit('noise', { pos: group.position.clone(), radius: cause === 'shot' ? 26 : 5, type: 'generic' });
    ctx.events.emit('npcDown', { npc, cause });
  }

  function shootAtPlayer(dt, player) {
    const toPlayer = new THREE.Vector3().copy(player.position).sub(group.position);
    const dist = toPlayer.length();
    lookAt(yawToDir(toPlayer.x, toPlayer.z), dt, 9);
    npc.fireTimer -= dt;
    if (npc.fireTimer <= 0 && dist < 26) {
      npc.fireTimer = randRange(npc.rage > 0 ? 0.7 : 0.95, npc.rage > 0 ? 1.1 : 1.5);
      ctx.audio.playAt('gunshot', group.position, { volume: 0.85, rate: randRange(0.92, 1.06), maxDist: 60 });
      ctx.events.emit('noise', { pos: group.position.clone(), radius: 28, type: 'gun' });
      ctx.events.emit('enemyFired', { pos: group.position.clone() });
      const accuracy = clamp(
        0.72 - dist * 0.022 + (player.isCrouching ? -0.12 : 0) + (player.speed > 4 ? -0.12 : 0.06) + (npc.rage > 0 ? 0.08 : 0),
        0.12, 0.78
      );
      if (Math.random() < accuracy) player.damage(randRange(7, 15), group.position);
    }
  }

  function onNoise(evt) {
    if (npc.isDown) return;
    const d = group.position.distanceTo(evt.pos);
    if (d > evt.radius) return;
    const strength = (1 - d / evt.radius);
    const isVoice = evt.type === 'voice';
    addAlert(strength * (isVoice ? 30 : 22) + (evt.type === 'gun' ? 42 : 0), evt.pos, isVoice);
    if (evt.type === 'gun' && d < 20 && npc.state !== 'alert') {
      // gunshot nearby: shout about it
      if (npc.reactionCd <= 0) {
        speak(ctx, pickLine(NPC_HEAR_NOISE[npc.voice]), { pos: group.position, maxDist: 30, volume: 1.1 });
        npc.reactionCd = 5;
      }
    }
  }
  ctx.events.on('noise', onNoise);

  function isFacingAwayFrom(pos) {
    return forwardVec().dot(_vNorm.copy(pos).sub(group.position).normalize()) < -0.1;
  }

  // ---- per-frame ----
  function update(dt) {
    if (npc.isDown) {
      npc.downTimer = Math.min(1, npc.downTimer + dt * 2.4);
      group.rotation.x = -Math.PI / 2 * npc.downTimer * 0.92;
      group.position.y = Math.max(0, group.position.y - 0.02 * npc.downTimer);
      char.play('idle', 0.3, { timeScale: 0.15 });
      char.update(dt);
      return;
    }

    if (npc.reactionCd > 0) npc.reactionCd -= dt;
    if (npc.flinch > 0) {
      npc.flinch -= dt;
      // stumble back a touch when hit
      const fwd = forwardVec();
      group.position.addScaledVector(fwd, -dt * 0.9);
      resolveCircleXZ(group.position, 0.42, ctx.world.colliders, 1.8);
    }
    if (npc.rage > 0) npc.rage -= dt;

    // -------- vision (10 Hz staggered — the LOS raycast is the hot cost) --------
    npc.visionAcc = (npc.visionAcc || 0) + dt;
    if (npc.visionAcc >= 0.1) {
      const vdt = npc.visionAcc;
      npc.visionAcc = 0;
      const player = ctx.player;
      if (player && !player.dead && !ctx.cinematics?.active && npc.flinch <= 0) {
        const toPlayer = _vToPlayer.copy(player.position).sub(group.position);
        const dist = toPlayer.length();
        const angle = forwardVec().angleTo(_vNorm.copy(toPlayer).normalize());
        let range = 17;
        if (player.flashlightOn) range += 7;
        if (player.isCrouching) range *= 0.62;
        if (player.speed > 4) range += 2.5;
        const sees = dist < range && angle < 0.62 &&
          Math.abs(toPlayer.y) < 2.6 &&
          hasLineOfSight(eye(), player.eyePosition(), ctx.world.occluders);
        if (sees) {
          const closeness = clamp(1 - dist / range, 0.15, 1);
          addAlert(closeness * (dist < 9 ? 62 : 30) * vdt * 2.6, player.position);
        }
      }
    }

    // decay
    const stale = ctx.elapsed - npc.lastStimulus;
    if (stale > 5 && npc.state !== 'alert') npc.alert = clamp(npc.alert - dt * 4.2, 0, 100);
    else if (stale > 10 && npc.state === 'alert') npc.alert = clamp(npc.alert - dt * 1.6, 0, 100);

    if (npc.state === 'alert' && stale > 16 && npc.rage <= 0) npc.state = 'search';
    if ((npc.state === 'suspicious' || npc.state === 'search') && npc.alert < 12) npc.state = 'idle';

    // -------- behaviour --------
    switch (npc.state) {
      case 'idle': {
        npc.waitTimer -= dt;
        const wp = patrol[npc.waypointIdx % patrol.length];
        if (npc.waitTimer <= 0) {
          const arrived = moveToward(wp, 1.45, dt);
          if (arrived) {
            npc.waypointIdx++;
            npc.waitTimer = randRange(2.5, 6);
          }
        } else {
          npc.moving = false;
          npc.speed = 0;
          npc.scanYaw += dt * 0.24;
          lookAt(cfg.startYaw + Math.sin(npc.scanYaw) * 1.15, dt, 1.6);
        }
        npc.chatterTimer -= dt;
        if (npc.chatterTimer <= 0) {
          npc.chatterTimer = randRange(22, 46);
          const other = ctx.npcs.find((o) => o !== npc && !o.isDown);
          if (other && other.group.position.distanceTo(group.position) < 18 && npc.alert < 20) {
            speak(ctx, pickLine(NPC_CHATTER[npc.voice]), { pos: group.position, maxDist: 22 });
          }
        }
        break;
      }
      case 'suspicious': {
        if (npc.lastKnown) {
          const arrived = moveToward(npc.lastKnown, 2.3, dt);
          if (arrived) {
            npc.scanYaw += dt;
            lookAt(group.rotation.y + Math.sin(npc.scanYaw * 2.2) * 0.9, dt, 2.2);
            npc.alert = clamp(npc.alert - dt * 2.6, 0, 100);
          }
        }
        break;
      }
      case 'search': {
        // go look at the downed ally first, if we saw one
        const target = npc.bodyTarget ?? npc.lastKnown;
        if (target) {
          const arrived = moveToward(target, 2.9, dt);
          if (arrived) {
            if (npc.bodyTarget && npc.reactionCd <= 0) {
              speak(ctx, pickLine(NPC_REACT_BODY[npc.voice]), { pos: group.position, maxDist: 36, volume: 1.15 });
              npc.reactionCd = 7;
              npc.bodyTarget = null;
              npc.rage = 18;
              addAlert(95, ctx.player?.position ?? target);
            }
            npc.scanYaw += dt * 1.4;
            lookAt(group.rotation.y + Math.sin(npc.scanYaw * 2.6) * 1.25, dt, 2.8);
            npc.alert = clamp(npc.alert - dt * 1.7, 0, 100);
          }
        }
        break;
      }
      case 'alert': {
        const p = ctx.player;
        if (p && !p.dead) {
          const dist = group.position.distanceTo(p.position);
          if (dist > 11) {
            moveToward(p.position, npc.rage > 0 ? 4.3 : 3.7, dt);
          } else {
            // close-range strafing combat
            npc.moving = true;
            npc.speed = 1.6;
            const to = new THREE.Vector3().copy(p.position).sub(group.position);
            to.y = 0;
            to.normalize();
            const side = new THREE.Vector3(-to.z, 0, to.x).multiplyScalar(npc.strafeDir);
            group.position.addScaledVector(side, dt * 1.7);
            if (Math.random() < dt * 0.4) npc.strafeDir *= -1;
            resolveCircleXZ(group.position, 0.42, ctx.world.colliders, 1.8);
            const g = groundHeightAt(group.position, ctx.world.colliders, group.position.y);
            group.position.y = damp(group.position.y, g, 10, dt);
            lookAt(yawToDir(to.x, to.z), dt, 9);
          }
          shootAtPlayer(dt, p);
        }
        break;
      }
      default: break;
    }

    animate();
    char.update(dt);
  }

  Object.assign(npc, {
    update, damage, down, addAlert, isFacingAwayFrom, eye, chest, enterAlert,
    get position() { return group.position; },
  });
  return npc;
}
