// Kidnapper NPC: patrol, hearing (incl. the player's real voice via mic), vision cones,
// alert states, gunfire, chatter, takedowns.
import * as THREE from 'three';
import { clamp, damp, randRange, pick, angleDiff } from '../core/utils.js';
import { resolveCircleXZ, hasLineOfSight } from '../core/physics.js';
import {
  speak, pickLine, NPC_CHATTER, NPC_HEAR_VOICE, NPC_HEAR_NOISE, NPC_ALERT,
} from '../game/dialogue.js';

const MODEL_FACING_OFFSET = Math.PI; // Soldier.glb faces -Z
const tmpV = new THREE.Vector3();

function yawToDir(dx, dz) { return Math.atan2(-dx, -dz); }

export function createNPC(ctx, cfg) {
  const char = ctx.characters.makeSoldier({ tint: cfg.tint, scale: cfg.scale ?? 1 });
  const group = char.group;
  group.position.copy(cfg.start);
  group.rotation.y = cfg.startYaw ?? 0;
  ctx.scene.add(group);

  // simple rifle prop carried across the chest
  const rifle = new THREE.Group();
  const rifleMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.55, metalness: 0.65 });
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
    state: 'idle',          // idle | suspicious | search | alert | down
    alert: 0,               // 0..100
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
  };

  const patrol = cfg.patrol ?? [cfg.start.clone()];
  const eyePos = new THREE.Vector3();
  const chestPos = new THREE.Vector3();

  function eye() { return eyePos.set(group.position.x, group.position.y + 1.62, group.position.z); }
  function chest() { return chestPos.set(group.position.x, group.position.y + 1.25, group.position.z); }

  function forwardVec() {
    const y = group.rotation.y;
    return tmpV.set(-Math.sin(y), 0, -Math.cos(y)).normalize();
  }

  function moveToward(target, speed, dt) {
    const dx = target.x - group.position.x;
    const dz = target.z - group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.12) { npc.moving = false; npc.speed = 0; return true; }
    const inv = 1 / dist;
    const dirX = dx * inv, dirZ = dz * inv;
    group.position.x += dirX * speed * dt;
    group.position.z += dirZ * speed * dt;
    resolveCircleXZ(group.position, 0.42, ctx.world.colliders);
    const targetYaw = yawToDir(dirX, dirZ);
    group.rotation.y += angleDiff(targetYaw, group.rotation.y) * Math.min(1, dt * 7);
    npc.moving = true;
    npc.speed = speed;
    return dist < 0.55;
  }

  function lookAt(yaw, dt, rate = 5) {
    group.rotation.y += angleDiff(yaw, group.rotation.y) * Math.min(1, dt * rate);
  }

  function addAlert(amount, stimulusPos = null, heardVoice = false) {
    if (npc.isDown) return;
    const before = npc.alert;
    npc.alert = clamp(npc.alert + amount, 0, 100);
    npc.lastStimulus = ctx.elapsed;
    if (stimulusPos) {
      npc.lastKnown = (npc.lastKnown ?? new THREE.Vector3()).copy(stimulusPos);
    }
    if (heardVoice) npc.heardVoice = true;
    // state escalation
    if (npc.alert >= 85 && npc.state !== 'alert') {
      enterAlert();
    } else if (npc.alert >= 38 && (npc.state === 'idle')) {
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
    if (before < 85 && npc.alert >= 85) ctx.events.emit('spotted', { npc });
  }

  function enterAlert() {
    npc.state = 'alert';
    npc.lastStimulus = ctx.elapsed;
    speak(ctx, pickLine(NPC_ALERT[npc.voice]), { pos: group.position, maxDist: 34 });
    ctx.audio.play('alert_sting', { volume: 0.45 });
    // the other guard snaps to alert too
    for (const other of ctx.npcs) {
      if (other !== npc && !other.isDown && other.state !== 'alert') {
        other.addAlert(62, npc.lastKnown ?? group.position);
      }
    }
  }

  function shootAtPlayer(dt) {
    const player = ctx.player;
    if (!player || player.dead) return;
    const toPlayer = tmpV.copy(player.position).sub(group.position);
    const dist = toPlayer.length();
    lookAt(yawToDir(toPlayer.x, toPlayer.z), dt, 9);
    npc.fireTimer -= dt;
    if (npc.fireTimer <= 0 && dist < 26) {
      npc.fireTimer = randRange(0.95, 1.5);
      // muzzle report + positional gunshot
      ctx.audio.playAt('gunshot', group.position, { volume: 0.85, rate: randRange(0.92, 1.06), maxDist: 60 });
      ctx.events.emit('noise', { pos: group.position.clone(), radius: 26, type: 'gun' });
      ctx.events.emit('enemyFired', { pos: group.position.clone() });
      const accuracy = clamp(0.72 - dist * 0.022 + (player.isCrouching ? -0.12 : 0) + (player.speed > 4 ? -0.12 : 0.06), 0.12, 0.72);
      if (Math.random() < accuracy) {
        player.damage(randRange(7, 15), group.position);
      }
    }
  }

  function onNoise(evt) {
    if (npc.isDown) return;
    const d = group.position.distanceTo(evt.pos);
    if (d > evt.radius) return;
    const strength = (1 - d / evt.radius);
    const isVoice = evt.type === 'voice';
    // mic voice vs physical noise
    addAlert(strength * (isVoice ? 30 : 22) + (evt.type === 'gun' ? 45 : 0), evt.pos, isVoice);
  }

  ctx.events.on('noise', onNoise);

  function update(dt) {
    if (npc.isDown) {
      npc.downTimer = Math.min(1, npc.downTimer + dt * 2.4);
      group.rotation.x = -Math.PI / 2 * npc.downTimer * 0.92;
      group.position.y = -0.02 * npc.downTimer;
      char.play('idle', 0.3, { timeScale: 0.2 });
      char.update(dt);
      return;
    }
    if (npc.reactionCd > 0) npc.reactionCd -= dt;

    const player = ctx.player;
    // -------- vision --------
    if (player && !player.dead && !ctx.cinematics?.active) {
      const toPlayer = tmpV.copy(player.position).sub(group.position);
      const dist = toPlayer.length();
      const fwd = forwardVec().clone();
      const angle = fwd.angleTo(toPlayer.clone().normalize());
      let range = 17;
      if (player.flashlightOn) range += 7;
      if (player.isCrouching) range *= 0.62;
      if (player.speed > 4) range += 2.5;
      const sees = dist < range && angle < 0.62 && hasLineOfSight(eye(), player.eyePosition(), ctx.world.occluders);
      if (sees) {
        const closeness = clamp(1 - dist / range, 0.15, 1);
        addAlert(closeness * (dist < 9 ? 62 : 30) * dt * 2.6, player.position);
      }
    }

    // natural decay
    const stale = ctx.elapsed - npc.lastStimulus;
    if (stale > 5 && npc.state !== 'alert') {
      npc.alert = clamp(npc.alert - dt * 4.2, 0, 100);
    } else if (stale > 8 && npc.state === 'alert' && npc.alert < 100) {
      npc.alert = clamp(npc.alert - dt * 1.5, 0, 100);
    }

    // state downgrade
    if (npc.state === 'alert' && stale > 14) {
      npc.state = 'search';
    }
    if ((npc.state === 'suspicious' || npc.state === 'search') && npc.alert < 12) {
      npc.state = 'idle';
    }

    // -------- behaviour --------
    switch (npc.state) {
      case 'idle': {
        npc.waitTimer -= dt;
        const wp = patrol[npc.waypointIdx % patrol.length];
        if (npc.waitTimer <= 0) {
          const arrived = moveToward(wp, 1.35, dt);
          if (arrived) {
            npc.waypointIdx++;
            npc.waitTimer = randRange(2.5, 6);
          }
          char.play(npc.speed > 3 ? 'run' : 'walk');
        } else {
          npc.moving = false;
          npc.speed = 0;
          char.play('idle');
          npc.scanYaw += dt * 0.24;
          lookAt(cfg.startYaw + Math.sin(npc.scanYaw) * 1.15, dt, 1.6);
        }
        // chatter
        npc.chatterTimer -= dt;
        if (npc.chatterTimer <= 0) {
          npc.chatterTimer = randRange(22, 46);
          const other = ctx.npcs.find((o) => o !== npc && !o.isDown);
          if (other && other.group.position.distanceTo(group.position) < 16 && npc.alert < 20) {
            speak(ctx, pickLine(NPC_CHATTER[npc.voice]), { pos: group.position, maxDist: 22 });
          }
        }
        break;
      }
      case 'suspicious': {
        if (npc.lastKnown) {
          const arrived = moveToward(npc.lastKnown, 2.25, dt);
          if (arrived) {
            npc.scanYaw += dt;
            lookAt(group.rotation.y + Math.sin(npc.scanYaw * 2.2) * 0.9, dt, 2.2);
            npc.alert = clamp(npc.alert - dt * 2.6, 0, 100);
          }
          char.play(npc.speed > 3 ? 'run' : 'walk');
        }
        break;
      }
      case 'search': {
        if (npc.lastKnown) {
          const arrived = moveToward(npc.lastKnown, 2.9, dt);
          if (arrived) {
            npc.scanYaw += dt * 1.4;
            lookAt(group.rotation.y + Math.sin(npc.scanYaw * 2.6) * 1.25, dt, 2.8);
            npc.alert = clamp(npc.alert - dt * 1.7, 0, 100);
          }
          char.play(npc.speed > 3 ? 'run' : 'walk');
        }
        break;
      }
      case 'alert': {
        const p = ctx.player;
        if (p && !p.dead) {
          const dist = group.position.distanceTo(p.position);
          if (dist > 9) {
            moveToward(p.position, 3.6, dt);
            char.play('run');
          } else {
            npc.moving = false;
            npc.speed = 0;
            char.play('idle');
          }
          shootAtPlayer(dt);
        } else {
          char.play('idle');
        }
        break;
      }
      default: break;
    }

    char.update(dt);
  }

  function damage(amount) {
    if (npc.isDown) return;
    npc.health -= amount;
    if (npc.health <= 0) {
      down('shot');
    } else {
      // being shot always reveals the player
      addAlert(100, ctx.player?.position ?? group.position);
    }
  }

  function down(cause = 'takedown') {
    if (npc.isDown) return;
    npc.isDown = true;
    npc.state = 'down';
    npc.downTimer = 0;
    if (cause === 'takedown') {
      ctx.audio.playAt('takedown', group.position, { volume: 0.85, maxDist: 22 });
    } else {
      ctx.audio.playAt('takedown', group.position, { volume: 0.7, rate: 0.85, maxDist: 22 });
      ctx.audio.playAt('cloth', group.position, { volume: 0.5, maxDist: 14 });
    }
    ctx.events.emit('noise', { pos: group.position.clone(), radius: cause === 'shot' ? 22 : 4.5, type: 'generic' });
    ctx.events.emit('npcDown', { npc, cause });
  }

  function isFacingAwayFrom(pos) {
    const fwd = forwardVec().clone();
    const to = tmpV.copy(pos).sub(group.position).normalize();
    return fwd.dot(to) < -0.1;
  }

  Object.assign(npc, {
    update, damage, down, addAlert, isFacingAwayFrom, eye, chest,
    get position() { return group.position; },
  });
  return npc;
}
