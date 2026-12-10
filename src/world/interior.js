// Interior of the safehouse: hallway, kidnappers' room, girls' room, furniture, lights.
import * as THREE from 'three';
import { randRange, damp } from '../core/utils.js';
import { plasterTexture, woodTexture, concreteTexture, metalTexture, fabricTexture, moonShaftTexture } from './textures.js';

const H = 3.1;      // ceiling height
const T = 0.35;     // wall thickness

export function createInterior(ctx) {
  const { scene } = ctx;
  const B = ctx.builder;

  const wallMat = new THREE.MeshStandardMaterial({ map: plasterTexture('#4c515c', 2), roughness: 0.94 });
  const wallMatIn = new THREE.MeshStandardMaterial({ map: plasterTexture('#565c68', 2), roughness: 0.94 });
  const floorMat = new THREE.MeshStandardMaterial({ map: woodTexture(7), roughness: 0.82 });
  const ceilMat = new THREE.MeshStandardMaterial({ map: plasterTexture('#2c3038', 2), roughness: 1 });
  const roofMat = new THREE.MeshStandardMaterial({ map: concreteTexture(4, '#22262c'), roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(1), roughness: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({ map: metalTexture(), roughness: 0.55, metalness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x18242f, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.16,
    side: THREE.DoubleSide,
  });

  // ---------- shell ----------
  // floor & ceiling
  B.addPlane(0, 0.035, -10, 22, 12, floorMat, { collide: false, occlude: false, castShadow: false });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(22, 12), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, H, -10);
  ceil.receiveShadow = true;
  scene.add(ceil);
  B.addBox(0, H, -10, 22.9, 0.32, 12.9, roofMat, { collide: false, occlude: true });

  function windowAt(cx, cz, alongX, w = 2.0) {
    // glass + frame; sill 1.0 -> 2.2
    const sill = 1.0, top = 2.2;
    const gw = alongX ? w : 0.07, gd = alongX ? 0.07 : w;
    B.addBox(cx, sill, cz, gw, top - sill, gd, glassMat, { collide: true, occlude: true, castShadow: false });
    const fw = alongX ? w + 0.18 : 0.14, fd = alongX ? 0.14 : w + 0.18;
    B.addBox(cx, sill - 0.08, cz, fw, 0.1, fd, metalMat, { collide: false, occlude: true });
    B.addBox(cx, top, cz, fw, 0.1, fd, metalMat, { collide: false, occlude: true });
    if (alongX) {
      B.addBox(cx - w / 2, sill, cz, 0.12, top - sill + 0.1, 0.16, metalMat, { collide: false, occlude: true });
      B.addBox(cx + w / 2, sill, cz, 0.12, top - sill + 0.1, 0.16, metalMat, { collide: false, occlude: true });
      B.addBox(cx, (sill + top) / 2, cz, w, 0.05, 0.09, metalMat, { collide: false, occlude: true });
    } else {
      B.addBox(cx, sill, cz - w / 2, 0.16, top - sill + 0.1, 0.12, metalMat, { collide: false, occlude: true });
      B.addBox(cx, sill, cz + w / 2, 0.16, top - sill + 0.1, 0.12, metalMat, { collide: false, occlude: true });
      B.addBox(cx, (sill + top) / 2, cz, 0.09, 0.05, w, metalMat, { collide: false, occlude: true });
    }
    // moonlight pool on the floor
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 3.2),
      new THREE.MeshBasicMaterial({
        map: moonShaftTexture(), transparent: true, opacity: 0.24,
        depthWrite: false, blending: THREE.AdditiveBlending,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(cx + (alongX ? 0 : Math.sign(-cx) * 0.9), 0.05, cz + (alongX ? Math.sign(-cz) * 0.9 : 0));
    scene.add(pool);
  }

  // south wall (z = -4) with entrance door at x in [-1.1, 1.1]
  B.addBox(-9.25, 0, -4, 3.5, H, T, wallMat);
  windowAt(-6.5, -4, true);
  B.addBox(-6.5, 0, -4, 2.0, 1.0, T, wallMat);
  B.addBox(-6.5, 2.2, -4, 2.0, H - 2.2, T, wallMat);
  B.addBox(-3.3, 0, -4, 4.4, H, T, wallMat);
  B.addBox(0, 2.2, -4, 2.2, H - 2.2, T, wallMat); // above door
  B.addBox(3.3, 0, -4, 4.4, H, T, wallMat);
  windowAt(6.5, -4, true);
  B.addBox(6.5, 0, -4, 2.0, 1.0, T, wallMat);
  B.addBox(6.5, 2.2, -4, 2.0, H - 2.2, T, wallMat);
  B.addBox(9.25, 0, -4, 3.5, H, T, wallMat);

  // north wall (z = -16)
  B.addBox(-9.25, 0, -16, 3.5, H, T, wallMat);
  windowAt(-6.5, -16, true);
  B.addBox(-6.5, 0, -16, 2.0, 1.0, T, wallMat);
  B.addBox(-6.5, 2.2, -16, 2.0, H - 2.2, T, wallMat);
  B.addBox(0, 0, -16, 11, H, T, wallMat);
  windowAt(6.5, -16, true);
  B.addBox(6.5, 0, -16, 2.0, 1.0, T, wallMat);
  B.addBox(6.5, 2.2, -16, 2.0, H - 2.2, T, wallMat);
  B.addBox(9.25, 0, -16, 3.5, H, T, wallMat);

  // west wall (x = -11)
  B.addBox(-11, 0, -14.75, T, H, 2.5, wallMat);
  windowAt(-11, -12.5, false);
  B.addBox(-11, 0, -12.5, T, 1.0, 2.0, wallMat);
  B.addBox(-11, 2.2, -12.5, T, H - 2.2, 2.0, wallMat);
  B.addBox(-11, 0, -6.5, T, H, 7, wallMat);

  // east wall (x = 11)
  B.addBox(11, 0, -14.75, T, H, 2.5, wallMat);
  windowAt(11, -12.5, false);
  B.addBox(11, 0, -12.5, T, 1.0, 2.0, wallMat);
  B.addBox(11, 2.2, -12.5, T, H - 2.2, 2.0, wallMat);
  B.addBox(11, 0, -6.5, T, H, 7, wallMat);

  // interior partition (x = 0) between the two rooms, doorway at z in [-12, -10.2]
  B.addBox(0, 0, -14, T, H, 4, wallMatIn);
  B.addBox(0, 0, -9.1, T, H, 2.2, wallMatIn);
  B.addBox(0, 2.2, -11.1, T, H - 2.2, 1.8, wallMatIn);

  // hallway divider (z = -8), doorways at x in [-6.4,-4.6] and [4.6,6.4]
  B.addBox(-8.7, 0, -8, 4.6, H, T, wallMatIn);
  B.addBox(0, 0, -8, 9.2, H, T, wallMatIn);
  B.addBox(8.7, 0, -8, 4.6, H, T, wallMatIn);
  B.addBox(-5.5, 2.2, -8, 1.8, H - 2.2, T, wallMatIn);
  B.addBox(5.5, 2.2, -8, 1.8, H - 2.2, T, wallMatIn);

  // entrance door (partly open, creaks in the wind visually via slight sway)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-1.1, 0, -4);
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.12, 2.2, 0.09), woodMat);
  door.position.set(1.06, 1.1, 0);
  door.castShadow = true; door.receiveShadow = true;
  doorPivot.add(door);
  doorPivot.rotation.y = -0.62;
  scene.add(doorPivot);
  ctx.world.colliders.push(new THREE.Box3(new THREE.Vector3(-2.4, 0, -4.4), new THREE.Vector3(-0.2, 2.2, -3.2)));

  // ---------- furniture ----------
  // kidnappers' room
  const roomA = new THREE.Vector3(-5.5, 0, -12);
  B.addBox(roomA.x, 0.72, roomA.z, 2.3, 0.08, 1.15, woodMat, { collide: true }); // tabletop
  // table legs
  for (const [lx, lz] of [[-1, -0.45], [1, -0.45], [-1, 0.45], [1, 0.45]]) {
    B.addBox(roomA.x + lx, 0, roomA.z + lz, 0.09, 0.72, 0.09, woodMat, { collide: false });
  }
  // chairs
  function chair(x, z, rotY) {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.46), woodMat);
    seat.position.y = 0.46; seat.castShadow = true; g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.55, 0.06), woodMat);
    back.position.set(0, 0.78, -0.2); back.castShadow = true; g.add(back);
    for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.46, 0.055), woodMat);
      leg.position.set(lx, 0.23, lz); g.add(leg);
    }
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
  }
  chair(roomA.x - 0.75, roomA.z + 1.15, Math.PI + 0.35);
  chair(roomA.x + 0.85, roomA.z - 1.15, 0.2);

  // TV on north wall of room A
  const tvFrame = B.addBox(roomA.x, 1.25, -15.72, 1.65, 1.0, 0.12, metalMat, { collide: true });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.84), new THREE.MeshStandardMaterial({
    color: 0x0a1224, emissive: 0x2c57c8, emissiveIntensity: 1.4, roughness: 0.35,
  }));
  tvScreen.position.set(roomA.x, 1.76, -15.63);
  scene.add(tvScreen);
  const tvLight = new THREE.PointLight(0x2c57c8, 9, 10, 2);
  tvLight.position.set(roomA.x, 1.8, -15.1);
  scene.add(tvLight);

  // desk lamp
  const lampBase = B.addCylinder(roomA.x + 0.7, 0.8, roomA.z - 0.25, 0.05, 0.07, 0.32, metalMat, { collide: false, segments: 8 });
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.18, 10, 1, true), new THREE.MeshStandardMaterial({
    color: 0x8a6b3f, emissive: 0xffb46b, emissiveIntensity: 0.7, side: THREE.DoubleSide,
  }));
  lampShade.position.set(roomA.x + 0.7, 1.18, roomA.z - 0.25);
  scene.add(lampShade);
  const deskLight = new THREE.PointLight(0xffb46b, 14, 11, 2);
  deskLight.position.set(roomA.x + 0.7, 1.32, roomA.z - 0.25);
  deskLight.castShadow = ctx.settings.quality !== 'low';
  if (deskLight.shadow) { deskLight.shadow.mapSize.set(1024, 1024); deskLight.shadow.bias = -0.004; }
  scene.add(deskLight);

  // bottles + radio on the table
  const bottleMat = new THREE.MeshStandardMaterial({ color: 0x2c4a2c, roughness: 0.25, metalness: 0.1 });
  for (const [bx, bz] of [[-0.55, 0.1], [-0.35, -0.28], [0.15, 0.22]]) {
    B.addCylinder(roomA.x + bx, 0.8, roomA.z + bz, 0.055, 0.06, 0.26, bottleMat, { collide: false, segments: 8 });
  }
  B.addBox(roomA.x - 0.15, 0.8, roomA.z - 0.15, 0.34, 0.16, 0.2, metalMat, { collide: false });

  // map on west wall
  const map = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.15), new THREE.MeshStandardMaterial({
    map: concreteTexture(1, '#6d6250'), roughness: 0.95,
  }));
  map.position.set(-10.79, 1.85, roomA.z);
  map.rotation.y = Math.PI / 2;
  scene.add(map);

  // ---------- hallway ----------
  B.addBox(-9.4, 0, -6.2, 1.5, 2.1, 0.45, woodMat, { collide: true }); // shelf unit
  B.addBox(-9.4, 0, -6.2, 1.45, 0.06, 0.42, metalMat, { collide: false });
  B.addBox(-9.4, 1.05, -6.2, 1.45, 0.06, 0.42, metalMat, { collide: false });
  B.addBox(9.2, 0, -5.8, 1.0, 0.75, 0.9, woodMat, { collide: true });
  B.addBox(9.35, 0.75, -5.75, 0.8, 0.6, 0.75, woodMat, { collide: true });

  // ---------- girls' room ----------
  const blanketColors = [0x7a4a44, 0x44557a, 0x5c4a70];
  const mattressSpots = [[2.7, -13.7, 0.12], [5.5, -13.55, -0.08], [8.2, -13.75, 0.16]];
  const fabricMats = blanketColors.map((c) => new THREE.MeshStandardMaterial({
    map: fabricTexture('#ffffff'), color: c, roughness: 0.95,
  }));
  mattressSpots.forEach(([x, z, rot], i) => {
    B.addBox(x, 0, z, 2.0, 0.18, 0.98, new THREE.MeshStandardMaterial({
      map: fabricTexture('#d8d2c4'), roughness: 0.98,
    }), { rotY: rot, collide: true });
    B.addBox(x, 0.18, z, 1.95, 0.09, 1.02, fabricMats[i], { rotY: rot, collide: false });
  });

  // ceiling bulbs
  function bulb(x, z, color, intensity, distance, flickerAmt) {
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 8), metalMat);
    holder.position.set(x, H - 0.1, z);
    scene.add(holder);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 2.4,
    }));
    glass.position.set(x, H - 0.3, z);
    scene.add(glass);
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, H - 0.38, z);
    scene.add(light);
    return { light, glass, base: intensity, flickerAmt, phase: Math.random() * 20 };
  }
  const hallBulb = bulb(0, -5.9, 0xffc788, 11, 13, 0.05);
  const girlsBulb = bulb(5.5, -11.6, 0xffa668, 12, 14, 0.16);
  const roomBulb = bulb(-5.5, -10.2, 0xffc08a, 8, 12, 0.08);

  // water bottles & bucket in girls' room
  B.addCylinder(1.2, 0, -15.2, 0.22, 0.19, 0.5, metalMat, { collide: true, segments: 12 });
  for (const [x, z] of [[3.4, -15.1], [7.6, -15.2]]) {
    B.addCylinder(x, 0, z, 0.06, 0.07, 0.28, bottleMat, { collide: false, segments: 8 });
  }

  // ---------- world helpers ----------
  const bounds = { minX: -11, maxX: 11, minZ: -16, maxZ: -4 };
  ctx.world.building = bounds;
  ctx.world.isInside = (p) => p.x > bounds.minX && p.x < bounds.maxX && p.z > bounds.minZ && p.z < bounds.maxZ;
  ctx.world.surfaceAt = (p) => {
    if (ctx.world.isInside(p)) return 'wood';
    if (p.x > -11.9 && p.x < 11.9 && p.z > -17 && p.z < -3.1) return 'concrete';
    if (Math.abs(p.x) < 3.3 && p.z > -3 && p.z < 38.5) return 'concrete';
    return 'grass';
  };

  const tvState = { next: randRange(4, 10) };

  function update(dt, elapsed) {
    // bulb flicker
    for (const b of [hallBulb, girlsBulb, roomBulb]) {
      const dip = Math.random() < 0.004 ? randRange(0.25, 0.6) : 1;
      const f = 1 + Math.sin(elapsed * 17 + b.phase) * b.flickerAmt;
      b.light.intensity = damp(b.light.intensity, b.base * f * dip, 16, dt);
      b.glass.material.emissiveIntensity = 1.8 + b.light.intensity / b.base;
    }
    // TV flicker / channel changes
    tvState.next -= dt;
    const tvFlicker = 1.2 + Math.sin(elapsed * 11) * 0.25 + Math.sin(elapsed * 27) * 0.18;
    tvScreen.material.emissiveIntensity = tvFlicker;
    tvLight.intensity = 7 + tvFlicker * 2.4;
    if (tvState.next <= 0) {
      tvState.next = randRange(6, 16);
      tvScreen.material.emissive.setHex([0x2c57c8, 0x1f7a4c, 0x8a2c2c, 0x6b4c9a][Math.floor(Math.random() * 4)]);
      tvLight.color.copy(tvScreen.material.emissive);
      ctx.audio.play('radio_blip', { volume: 0.22, rate: randRange(0.9, 1.1), pos: { x: roomA.x, y: 1.5, z: -15.5 }, maxDist: 18 });
    }
    // door sway in the wind
    doorPivot.rotation.y = -0.62 + Math.sin(elapsed * 0.6) * 0.02 * (ctx.wind ? ctx.wind.strength : 1);
  }

  return {
    update,
    roomA,
    girlsRoom: new THREE.Vector3(5.5, 0, -12),
    lights: { deskLight, tvLight, girlsBulb, hallBulb },
  };
}
