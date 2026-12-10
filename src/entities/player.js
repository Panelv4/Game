// First-person player: movement (stairs-aware), footsteps + noise, flashlight,
// pistol, takedowns, interactions, health. Camera uses YXZ euler to avoid roll glitches.
import * as THREE from 'three';
import { clamp, damp, randRange, randInt } from '../core/utils.js';
import { resolveCircleXZ, groundHeightAt, STEP_HEIGHT } from '../core/physics.js';

export function createPlayer(ctx) {
  const camera = ctx.camera;
  camera.rotation.order = 'YXZ'; // yaw-pitch-roll: stable, no gimbal roll glitches

  const position = new THREE.Vector3(1.5, 0, -37);
  const velocity = new THREE.Vector3();
  let yaw = 0.12;          // facing the compound gate (south, +z)
  let pitch = -0.02;
  let roll = 0;
  let vy = 0;
  let onGround = true;
  let fovCurrent = 68;

  const player = {
    position,
    velocity,
    health: 100,
    dead: false,
    speed: 0,
    isCrouching: false,
    isSprinting: false,
    flashlightOn: true,
    ammo: 12,
    reserve: 24,
    reloading: false,
    reloadTimer: 0,
    fireCooldown: 0,
    shotsFired: 0,
    bobPhase: 0,
    lastStepSign: 1,
    stance: 'STANDING',
    y: 0,
  };

  // ---- flashlight (casts shadows) ----
  const flash = new THREE.SpotLight(0xe6eeff, 0, 42, 0.45, 0.55, 1.55);
  flash.castShadow = true;
  flash.shadow.mapSize.set(1024, 1024);
  flash.shadow.camera.near = 0.2;
  flash.shadow.camera.far = 46;
  flash.shadow.bias = -0.0016;
  const flashTarget = new THREE.Object3D();
  camera.add(flash);
  camera.add(flashTarget);
  flash.target = flashTarget;
  flashTarget.position.set(0.15, -0.12, -12);
  ctx.scene.add(camera);

  // ---- pistol viewmodel ----
  const gun = new THREE.Group();
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.38, metalness: 0.85, envMapIntensity: 1.4 });
  const gunDark = new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.5, metalness: 0.7 });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.072, 0.245), gunMat);
  slide.position.set(0, 0.018, -0.028);
  const serrations = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.05, 0.05), gunDark);
  serrations.position.set(0, 0.018, 0.062);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 0.08), gunDark);
  grip.position.set(0, -0.1, 0.058);
  grip.rotation.x = -0.21;
  const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 10), gunMat);
  triggerGuard.position.set(0, -0.052, -0.012);
  triggerGuard.rotation.y = Math.PI / 2;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.08, 10), gunDark);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.026, -0.175);
  const sight1 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.018), gunMat);
  sight1.position.set(0, 0.072, -0.12);
  const sight2 = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, 0.018), gunMat);
  sight2.position.set(0, 0.068, 0.07);
  gun.add(slide, serrations, grip, triggerGuard, barrel, sight1, sight2);
  gun.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  gun.position.set(0.235, -0.215, -0.46);
  gun.rotation.y = -0.045;
  camera.add(gun);

  const muzzleLight = new THREE.PointLight(0xffd9a0, 0, 16, 2);
  muzzleLight.position.set(0.235, -0.17, -0.75);
  camera.add(muzzleLight);
  let muzzleTimer = 0;

  // hands
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x23282f, roughness: 0.72, metalness: 0.12 });
  const handR = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.08, 0.13), gloveMat);
  handR.position.set(0.235, -0.25, -0.315);
  handR.rotation.x = -0.35;
  camera.add(handR);
  const handL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.075, 0.13), gloveMat);
  handL.position.set(-0.26, -0.3, -0.335);
  handL.rotation.x = -0.55;
  camera.add(handL);

  let recoil = 0;
  let swayX = 0, swayY = 0;

  function eyePosition() {
    return new THREE.Vector3(position.x, position.y + (player.isCrouching ? 1.06 : 1.62), position.z);
  }
  player.eyePosition = eyePosition;
  Object.defineProperty(player, 'yaw', { get: () => yaw });

  // ---- footsteps & noise ----
  function footstep(surface, stance) {
    const rate = stance === 'crouch' ? 0.78 : stance === 'sprint' ? 1.16 : 1;
    const vol = stance === 'crouch' ? 0.16 : stance === 'sprint' ? 0.82 : 0.42;
    ctx.audio.play(`footstep_${surface}_${randInt(1, 3)}`, {
      volume: vol, rate: randRange(0.94, 1.07) * rate,
    });
    const baseRadius = stance === 'crouch' ? 2.3 : stance === 'sprint' ? 13.5 : 5.8;
    const outdoorMask = ctx.world.isInside(position) ? 1 : 0.55;
    ctx.events.emit('noise', { pos: position.clone(), radius: baseRadius * outdoorMask, type: 'step' });
  }

  // ---- shooting ----
  function fire() {
    if (player.reloading || player.dead || ctx.cinematics?.active) return;
    if (player.fireCooldown > 0) return;
    if (player.ammo <= 0) {
      ctx.audio.play('ui_click', { volume: 0.25, rate: 1.4 });
      player.fireCooldown = 0.25;
      return;
    }
    player.ammo--;
    player.shotsFired++;
    player.fireCooldown = 0.17;
    recoil = Math.min(1, recoil + 0.65);
    muzzleTimer = 0.055;
    muzzleLight.intensity = 260;
    ctx.audio.play('gunshot', { volume: 0.95, rate: randRange(0.96, 1.05) });
    ctx.events.emit('noise', { pos: position.clone(), radius: 34, type: 'gun' });

    const spread = 0.004 + recoil * 0.012 + player.speed * 0.0016;
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    dir.x += randRange(-spread, spread);
    dir.y += randRange(-spread, spread);
    dir.normalize();
    const origin = eyePosition();

    let bestT = Infinity, bestNpc = null;
    for (const npc of ctx.npcs) {
      if (npc.isDown) continue;
      const center = npc.chest();
      const toC = center.clone().sub(origin);
      const t = toC.dot(dir);
      if (t < 0.5 || t > 90) continue;
      const closest = origin.clone().addScaledVector(dir, t);
      if (closest.distanceTo(center) < 0.62 && t < bestT) {
        bestT = t;
        bestNpc = npc;
      }
    }
    const ray = new THREE.Raycaster(origin, dir, 0.1, 90);
    const hits = ray.intersectObjects(ctx.world.occluders, false);
    const wallT = hits.length ? hits[0].distance : Infinity;

    if (bestNpc && bestT < wallT) {
      bestNpc.damage(68);
      ctx.events.emit('hitmark', {});
      ctx.audio.playAt('cloth', bestNpc.position, { volume: 0.4, maxDist: 12 });
    }
  }

  function reload() {
    if (player.reloading || player.ammo >= 12 || player.reserve <= 0 || player.dead) return;
    player.reloading = true;
    player.reloadTimer = 1.9;
    ctx.audio.play('reload', { volume: 0.7 });
    ctx.events.emit('noise', { pos: position.clone(), radius: 2.6, type: 'step' });
  }

  function tryTakedown() {
    let best = null, bestDist = 2.35;
    for (const npc of ctx.npcs) {
      if (npc.isDown) continue;
      const d = npc.position.distanceTo(position);
      if (d < bestDist && npc.isFacingAwayFrom(position)) {
        best = npc;
        bestDist = d;
      }
    }
    if (best) {
      best.down('takedown');
      recoil = 0.35;
      ctx.events.emit('shake', { strength: 0.4 });
      return true;
    }
    return false;
  }

  function damage(amount, fromPos) {
    if (player.dead || ctx.training) return;
    player.health -= amount;
    ctx.events.emit('playerHit', { amount, fromPos });
    ctx.events.emit('shake', { strength: clamp(amount / 16, 0.15, 0.7) });
    if (player.health <= 0) {
      player.health = 0;
      player.dead = true;
      ctx.events.emit('gameover', { win: false });
    }
  }
  player.damage = damage;

  // ---- interaction scan ----
  let interactTarget = null;
  let scanTimer = 0;
  function scanInteract() {
    interactTarget = null;
    if (ctx.cinematics?.active) { ctx.events.emit('prompt', { text: null }); return; }

    // takedown prompt
    for (const npc of ctx.npcs) {
      if (npc.isDown) continue;
      const d = npc.position.distanceTo(position);
      if (d < 2.35 && Math.abs(npc.position.y - position.y) < 1.6 && npc.isFacingAwayFrom(position)) {
        interactTarget = { type: 'takedown', npc };
        ctx.events.emit('prompt', { text: 'Takedown', key: 'F' });
        return;
      }
    }
    // back gate
    if (!ctx.exterior.gateOpen && position.distanceTo(ctx.exterior.gatePos) < 3.4) {
      interactTarget = { type: 'gate' };
      ctx.events.emit('prompt', { text: 'Open the back gate', key: 'F' });
      return;
    }
    // evidence pickups (environmental storytelling)
    if (ctx.intelItems) {
      for (const item of ctx.intelItems) {
        if (item.taken) continue;
        const d = position.distanceTo(item.pos);
        if (d < 2.5 && Math.abs(item.pos.y - position.y) < 2.2) {
          interactTarget = { type: 'intel', item };
          ctx.events.emit('prompt', { text: `Read the ${item.title.toLowerCase()}`, key: 'F' });
          return;
        }
      }
    }
    // free the girls
    if (!ctx.girls.anyFreed) {
      const c = ctx.girls.roomCenter();
      const d = Math.hypot(position.x - c.x, position.z - c.z);
      if (d < 3.6 && Math.abs(position.y - c.y) < 2.2) {
        interactTarget = { type: 'free' };
        ctx.events.emit('prompt', { text: 'Free the girls', key: 'F' });
        return;
      }
    }
    ctx.events.emit('prompt', { text: null });
  }

  function interact() {
    if (tryTakedown()) return;
    if (interactTarget?.type === 'gate') ctx.exterior.openGate();
    else if (interactTarget?.type === 'free') ctx.girls.free(position);
    else if (interactTarget?.type === 'intel') ctx.useIntel?.(interactTarget.item);
  }

  // ---- main update ----
  function update(dt) {
    if (player.dead) {
      camera.position.y = damp(camera.position.y, position.y + 0.5, 3, dt);
      return;
    }
    if (ctx.cinematics?.active) return;
    if (ctx.director && ctx.director.phase === 'intro') return;

    const input = ctx.input;
    const mv = input.moveVector();
    const sprintHeld = input.isDown('sprint') && mv.y > 0.3 && !player.isCrouching;
    const wantCrouch = input.isDown('crouch');
    player.isCrouching = wantCrouch;
    player.isSprinting = sprintHeld;

    const maxSpeed = wantCrouch ? 1.42 : sprintHeld ? 5.15 : 2.75;
    player.stance = wantCrouch ? 'CROUCHING' : sprintHeld ? 'SPRINTING' : 'STANDING';

    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = new THREE.Vector3().addScaledVector(forward, mv.y).addScaledVector(right, mv.x);
    if (wish.lengthSq() > 1) wish.normalize();

    velocity.x = damp(velocity.x, wish.x * maxSpeed, 9, dt);
    velocity.z = damp(velocity.z, wish.z * maxSpeed, 9, dt);
    player.speed = Math.hypot(velocity.x, velocity.z);

    // vertical: gravity + step-aware ground
    const ground = groundHeightAt(position, ctx.world.colliders, position.y);
    if (input.wasPressed('jump') && onGround) {
      vy = 3.9;
      onGround = false;
    }
    if (onGround && position.y < ground - 0.02) onGround = false;
    if (!onGround) {
      vy -= 13.5 * dt;
      position.y += vy * dt;
      if (position.y <= ground + 0.02) {
        position.y = ground;
        vy = 0;
        onGround = true;
      }
    } else {
      // smooth step up/down onto walkable surfaces
      position.y = damp(position.y, ground, 14, dt);
    }

    position.x += velocity.x * dt;
    position.z += velocity.z * dt;
    resolveCircleXZ(position, 0.36, ctx.world.colliders, 1.8);
    position.x = clamp(position.x, -46, 46);
    position.z = clamp(position.z, -48, 48);

    // look (YXZ euler — no roll accumulation)
    yaw -= input.look.dx;
    pitch = clamp(pitch - input.look.dy, -1.35, 1.35);

    // head bob & footsteps
    const speed01 = clamp(player.speed / 5.15, 0, 1);
    if (player.speed > 0.35 && onGround) {
      player.bobPhase += dt * (wantCrouch ? 6.2 : sprintHeld ? 11.4 : 8.1);
      const stepSign = Math.sign(Math.sin(player.bobPhase));
      if (stepSign !== player.lastStepSign) {
        player.lastStepSign = stepSign;
        footstep(ctx.world.surfaceAt(position), player.stance.toLowerCase());
      }
    }

    // subtle camera roll from strafing (single source of truth now)
    roll = damp(roll, -velocity.dot(right) * 0.0045, 6, dt);

    const eyeH = wantCrouch ? 1.06 : 1.62;
    const bobAmp = wantCrouch ? 0.012 : sprintHeld ? 0.036 : 0.022;
    const bobY = Math.sin(player.bobPhase) * bobAmp;
    const bobX = Math.cos(player.bobPhase * 0.5) * bobAmp * 0.7;

    camera.position.set(position.x + right.x * bobX, position.y + eyeH + bobY, position.z + right.z * bobX);
    camera.rotation.set(pitch, yaw, roll, 'YXZ');

    // sprint FOV kick
    const fovTarget = 68 + (sprintHeld ? 7 : 0) + recoil * 2.2;
    fovCurrent = damp(fovCurrent, fovTarget, 7, dt);
    if (Math.abs(camera.fov - fovCurrent) > 0.01) {
      camera.fov = fovCurrent;
      camera.updateProjectionMatrix();
    }

    // weapon sway + recoil
    recoil = damp(recoil, 0, 7.5, dt);
    swayX = damp(swayX, -input.look.dx * 6.5, 8, dt);
    swayY = damp(swayY, -input.look.dy * 6.5, 8, dt);
    gun.position.set(
      0.235 + swayX * 0.06 + bobX * 0.55,
      -0.215 + swayY * 0.055 + bobY * 0.6 - recoil * 0.028,
      -0.46 + recoil * 0.06
    );
    gun.rotation.x = recoil * 0.14 + swayY * 0.25;
    handR.position.set(0.235 + swayX * 0.05, -0.25 + bobY * 0.5 - recoil * 0.02, -0.315 + recoil * 0.04);
    handL.position.set(-0.26 - swayX * 0.04, -0.3 + bobY * 0.5, -0.335);

    if (muzzleTimer > 0) {
      muzzleTimer -= dt;
      if (muzzleTimer <= 0) muzzleLight.intensity = 0;
    }

    // flashlight
    if (input.wasPressed('flashlight')) {
      player.flashlightOn = !player.flashlightOn;
      ctx.audio.play('flashlight_click', { volume: 0.5 });
    }
    flash.intensity = damp(flash.intensity, player.flashlightOn ? 78 : 0, 10, dt);
    flashTarget.position.set(
      0.15 + Math.sin(ctx.elapsed * 1.7) * 0.18 + swayX * 0.4,
      -0.12 + Math.sin(ctx.elapsed * 2.3) * 0.12 + swayY * 0.4,
      -12
    );

    // actions
    if (input.wasPressed('fire')) fire();
    if (input.isDown('fire') && player.fireCooldown <= 0) fire();
    player.fireCooldown = Math.max(0, player.fireCooldown - dt);
    if (input.wasPressed('reload')) reload();
    if (player.reloading) {
      player.reloadTimer -= dt;
      if (player.reloadTimer <= 0) {
        player.reloading = false;
        const take = Math.min(12 - player.ammo, player.reserve);
        player.ammo += take;
        player.reserve -= take;
      }
    }
    if (input.wasPressed('interact')) interact();

    if (player.health < 40 && Math.random() < dt * 0.35) {
      ctx.audio.play('cloth', { volume: 0.12, rate: 0.7 });
    }

    scanTimer -= dt;
    if (scanTimer <= 0) {
      scanTimer = 0.12;
      scanInteract();
    }
    ctx.audio.setIndoor(ctx.world.isInside(position));
    player.y = position.y;
  }

  // exposed to the game loop — must stay attached (tree-shaking)
  player.update = update;
  player.fire = fire;
  player.reload = reload;
  player.interact = interact;
  player.tryTakedown = tryTakedown;
  player.footstep = footstep;

  return player;
}
