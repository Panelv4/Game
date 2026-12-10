// The safehouse: a 3-floor building with roof terrace, external back stairs,
// interior stairwell, furnished floors. Stairs are walkable (ground-height physics).
import * as THREE from 'three';
import { randRange, damp } from '../core/utils.js';
import {
  plasterTexture, woodTexture, concreteTexture, brickTexture, metalTexture,
  fabricTexture, curtainTexture, moonShaftTexture, normalFromTexture, roughnessTexture,
  radialGlowTexture,
} from './textures.js';

const FLOOR_H = 3.4;          // floor-to-floor
const T = 0.36;               // wall thickness
const X0 = -11, X1 = 11;      // footprint
const Z0 = -8, Z1 = 6;
const ROOF_Y = 3 * FLOOR_H;   // 10.2 — terrace level

function pbr(map, opts = {}) {
  const m = new THREE.MeshStandardMaterial({
    map,
    roughness: opts.roughness ?? 0.9,
    metalness: opts.metalness ?? 0.0,
    color: opts.color ?? 0xffffff,
    ...opts.extra,
  });
  if (opts.normal !== false) {
    m.normalMap = normalFromTexture(map, opts.normalStrength ?? 0.8);
    m.normalScale.set(0.75, 0.75);
  }
  if (opts.roughnessMap) m.roughnessMap = opts.roughnessMap;
  return m;
}

export function createBuilding(ctx) {
  const { scene } = ctx;
  const B = ctx.builder;

  const brickMap = brickTexture(4, '#54372c');
  const plasterMap = plasterTexture('#565c66', 3);
  const plasterInMap = plasterTexture('#666c78', 2);
  const concreteMap = concreteTexture(4);
  const woodMap = woodTexture(6);
  const metalMap = metalTexture();
  const roughCoarse = roughnessTexture(5, 0.6, 1.0, 1.7, 5.3);
  const roughFine = roughnessTexture(10, 0.5, 1.0, 6.2, 9.1);

  const brickMat = pbr(brickMap, { roughness: 0.94, normalStrength: 1.1, roughnessMap: roughCoarse });
  const plasterMat = pbr(plasterMap, { roughness: 0.92, roughnessMap: roughFine });
  const plasterInMat = pbr(plasterInMap, { roughness: 0.9, roughnessMap: roughFine });
  const floorMat = pbr(woodMap, { roughness: 0.78, normalStrength: 0.55, roughnessMap: roughFine });
  const stairMat = pbr(concreteTexture(3, '#4a4f56'), { roughness: 0.88, normalStrength: 0.9, roughnessMap: roughCoarse });
  const roofMat = pbr(concreteTexture(5, '#2c3138'), { roughness: 0.95, normalStrength: 1.1, roughnessMap: roughCoarse });
  const metalMat = new THREE.MeshStandardMaterial({ map: metalMap, roughness: 0.5, metalness: 0.78 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ map: metalTexture('#171b21'), roughness: 0.56, metalness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1c2836, roughness: 0.06, metalness: 0.55, transparent: true, opacity: 0.2,
    envMapIntensity: 1.6, side: THREE.DoubleSide,
  });
  const woodMat = pbr(woodTexture(2), { roughness: 0.82 });
  const fabricRed = new THREE.MeshStandardMaterial({ map: fabricTexture('#8a4038'), roughness: 0.96 });
  const fabricBlue = new THREE.MeshStandardMaterial({ map: fabricTexture('#3c4c68'), roughness: 0.96 });
  const fabricGrey = new THREE.MeshStandardMaterial({ map: fabricTexture('#6c6f74'), roughness: 0.96 });
  const curtainMat = new THREE.MeshStandardMaterial({
    map: curtainTexture('#702f34'), roughness: 0.98, transparent: true, opacity: 0.92, side: THREE.DoubleSide,
  });
  const curtainMat2 = new THREE.MeshStandardMaterial({
    map: curtainTexture('#3a4250'), roughness: 0.98, transparent: true, opacity: 0.92, side: THREE.DoubleSide,
  });

  // ---------- slabs & shell ----------
  const floors = [];
  for (let f = 0; f <= 3; f++) {
    const y = f * FLOOR_H;
    const isRoof = f === 3;
    const slab = B.addBox(0, y - 0.28, (Z0 + Z1) / 2, X1 - X0 + 0.8, 0.28, Z1 - Z0 + 0.8,
      isRoof ? roofMat : floorMat,
      { collide: true, occlude: !isRoof, castShadow: false });
    if (isRoof) {
      slab.receiveShadow = true;
    }
    floors.push(y);
  }

  function windowAt(cx, cz, y, alongX, w = 1.9, opts = {}) {
    const sill = y + 1.0, top = y + 2.35;
    const gw = alongX ? w : 0.07, gd = alongX ? 0.07 : w;
    B.addBox(cx, sill, cz, gw, top - sill, gd, glassMat, { collide: true, occlude: true, castShadow: false });
    const fw = alongX ? w + 0.22 : 0.16, fd = alongX ? 0.16 : w + 0.22;
    const fmat = plasterMat;
    B.addBox(cx, sill - 0.1, cz, fw, 0.12, fd, fmat, { collide: false, occlude: true });
    B.addBox(cx, top, cz, fw, 0.12, fd, fmat, { collide: false, occlude: true });
    if (alongX) {
      B.addBox(cx - w / 2, sill, cz, 0.14, top - sill + 0.12, 0.18, fmat, { collide: false, occlude: true });
      B.addBox(cx + w / 2, sill, cz, 0.14, top - sill + 0.12, 0.18, fmat, { collide: false, occlude: true });
    } else {
      B.addBox(cx, sill, cz - w / 2, 0.18, top - sill + 0.12, 0.14, fmat, { collide: false, occlude: true });
      B.addBox(cx, sill, cz + w / 2, 0.18, top - sill + 0.12, 0.14, fmat, { collide: false, occlude: true });
    }
    // curtain inside
    const cur = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, top - sill), Math.random() < 0.5 ? curtainMat : curtainMat2);
    if (alongX) {
      cur.position.set(cx + (Math.random() - 0.5) * 0.4, (sill + top) / 2, cz - Math.sign(cz || 1) * 0.16 + (cz < 0 ? -0.1 : 0.1));
    } else {
      cur.position.set(cx - Math.sign(cx || 1) * 0.16 + (cx < 0 ? -0.1 : 0.1), (sill + top) / 2, cz + (Math.random() - 0.5) * 0.4);
      cur.rotation.y = Math.PI / 2;
    }
    scene.add(cur);
    // moonlight pool on the floor
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.0), new THREE.MeshBasicMaterial({
      map: moonShaftTexture(), transparent: true, opacity: 0.22,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(cx + (alongX ? 0 : -Math.sign(cx) * 1.0), y + 0.02, cz + (alongX ? -Math.sign(cz) * 1.0 : 0));
    scene.add(pool);
  }

  // walls per floor
  for (let f = 0; f < 3; f++) {
    const y = f * FLOOR_H;
    const h = FLOOR_H;
    // south wall (z = Z1) — entrance door on ground floor at x in [-1.1, 1.1]
    if (f === 0) {
      B.addBox(-8.4, y, Z1, 5.2, h, T, brickMat);
      windowAt(-4.6, Z1, y, true);
      B.addBox(-4.6, y, Z1, 1.9, 1.0, T, brickMat);
      B.addBox(-4.6, y + 2.35, Z1, 1.9, h - 2.35, T, brickMat);
      B.addBox(-2.8, y, Z1, 1.7, h, T, brickMat);
      B.addBox(0, y + 2.5, Z1, 2.3, h - 2.5, T, brickMat); // over door
      B.addBox(2.8, y, Z1, 1.7, h, T, brickMat);
      windowAt(4.7, Z1, y, true);
      B.addBox(4.7, y, Z1, 1.9, 1.0, T, brickMat);
      B.addBox(4.7, y + 2.35, Z1, 1.9, h - 2.35, T, brickMat);
      B.addBox(8.4, y, Z1, 5.2, h, T, brickMat);
    } else {
      B.addBox(-8.4, y, Z1, 5.2, h, T, brickMat);
      windowAt(-4.6, Z1, y, true);
      B.addBox(-4.6, y, Z1, 1.9, 1.0, T, brickMat);
      B.addBox(-4.6, y + 2.35, Z1, 1.9, h - 2.35, T, brickMat);
      B.addBox(0, y, Z1, 7.3, h, T, brickMat);
      windowAt(4.6, Z1, y, true);
      B.addBox(4.6, y, Z1, 1.9, 1.0, T, brickMat);
      B.addBox(4.6, y + 2.35, Z1, 1.9, h - 2.35, T, brickMat);
      B.addBox(8.4, y, Z1, 5.2, h, T, brickMat);
    }
    // north wall (z = Z0) — windows + external stair access gaps on top floor
    B.addBox(-8.4, y, Z0, 5.2, h, T, brickMat);
    windowAt(-4.6, Z0, y, true);
    B.addBox(-4.6, y, Z0, 1.9, 1.0, T, brickMat);
    B.addBox(-4.6, y + 2.35, Z0, 1.9, h - 2.35, T, brickMat);
    B.addBox(0, y, Z0, 7.3, h, T, brickMat);
    windowAt(4.6, Z0, y, true);
    B.addBox(4.6, y, Z0, 1.9, 1.0, T, brickMat);
    B.addBox(4.6, y + 2.35, Z0, 1.9, h - 2.35, T, brickMat);
    B.addBox(8.4, y, Z0, 5.2, h, T, brickMat);
    // west wall (x = X0)
    B.addBox(X0, y, -5.4, T, h, 5.2, brickMat);
    windowAt(X0, -2.5, y, false);
    B.addBox(X0, y, -2.5, T, 1.0, 1.9, brickMat);
    B.addBox(X0, y + 2.35, -2.5, T, h - 2.35, 1.9, brickMat);
    B.addBox(X0, y, 0.2, T, h, 3.4, brickMat);
    windowAt(X0, 3.2, y, false);
    B.addBox(X0, y, 3.2, T, 1.0, 1.9, brickMat);
    B.addBox(X0, y + 2.35, 3.2, T, h - 2.35, 1.9, brickMat);
    B.addBox(X0, y, 5.2, T, h, 1.6, brickMat);
    // east wall (x = X1)
    B.addBox(X1, y, -5.4, T, h, 5.2, brickMat);
    windowAt(X1, -2.5, y, false);
    B.addBox(X1, y, -2.5, T, 1.0, 1.9, brickMat);
    B.addBox(X1, y + 2.35, -2.5, T, h - 2.35, 1.9, brickMat);
    B.addBox(X1, y, 0.2, T, h, 3.4, brickMat);
    windowAt(X1, 3.2, y, false);
    B.addBox(X1, y, 3.2, T, 1.0, 1.9, brickMat);
    B.addBox(X1, y + 2.35, 3.2, T, h - 2.35, 1.9, brickMat);
    B.addBox(X1, y, 5.2, T, h, 1.6, brickMat);
  }

  // ---- window illumination: warm interior light visible through the glass ----
  // One InstancedMesh for all 24 windows; per-window brightness variation
  // (a few dark rooms tell their own story). No extra lights: emissive panels only.
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffc07a, transparent: true, opacity: 0.42, depthWrite: false,
    side: THREE.DoubleSide,
  });
  {
    const winSpots = [];
    for (let f = 0; f < 3; f++) {
      const y = f * FLOOR_H + 1.675;
      winSpots.push([-4.6, Z1, y, true], [f === 0 ? 4.7 : 4.6, Z1, y, true]);
      winSpots.push([-4.6, Z0, y, true], [4.6, Z0, y, true]);
      winSpots.push([X0, -2.5, y, false], [X0, 3.2, y, false]);
      winSpots.push([X1, -2.5, y, false], [X1, 3.2, y, false]);
    }
    const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.72, 1.22), glowMat, winSpots.length);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    winSpots.forEach(([x, z, y, alongX], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, alongX ? 0 : Math.PI / 2, 0);
      dummy.updateMatrix();
      glow.setMatrixAt(i, dummy.matrix);
      // brightness story: mostly lit, some dim, a couple dark
      const r = Math.random();
      const b = r < 0.12 ? 0.06 : r < 0.3 ? 0.45 : 0.85 + Math.random() * 0.35;
      col.setRGB(b, b * 0.82, b * 0.58);
      glow.setColorAt(i, col);
    });
    glow.instanceMatrix.needsUpdate = true;
    if (glow.instanceColor) glow.instanceColor.needsUpdate = true;
    glow.frustumCulled = false;
    scene.add(glow);
  }

  // ---- entrance lamp (emissive fixture + glow sprite; no extra dynamic light) ----
  {
    const fixture = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.2), new THREE.MeshStandardMaterial({
      color: 0x2c3138, emissive: 0xffc07a, emissiveIntensity: 1.6, roughness: 0.5, metalness: 0.6,
    }));
    fixture.position.set(0, 2.78, Z1 + 0.32);
    scene.add(fixture);
    const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialGlowTexture('rgba(255,186,112,0.55)', 'rgba(255,186,112,0)'),
      transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glowSprite.position.set(0, 2.72, Z1 + 0.5);
    glowSprite.scale.setScalar(3.4);
    scene.add(glowSprite);
  }

  // interior partitions — each floor: west room / east side, with doorways
  // wall along z at x=-3.3, doorway at z in [2.0, 3.8]
  for (let f = 0; f < 3; f++) {
    const y = f * FLOOR_H;
    B.addBox(-3.3, y, -3.0, T, FLOOR_H, 10, plasterInMat);
    B.addBox(-3.3, y, 4.9, T, FLOOR_H, 2.2, plasterInMat);
    B.addBox(-3.3, y + 2.3, 2.9, T, FLOOR_H - 2.3, 1.8, plasterInMat);
    if (f > 0) {
      // cross wall at z=0.8 on upper floors, doorway at x in [4, 5.8]
      B.addBox(0.35, y, 0.8, 7.3, FLOOR_H, T, plasterInMat);
      B.addBox(8.4, y, 0.8, 5.2, FLOOR_H, T, plasterInMat);
      B.addBox(4.9, y + 2.3, 0.8, 1.8, FLOOR_H - 2.3, T, plasterInMat);
    }
  }

  // ---------- entrance door (ground, south) ----------
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-1.15, 0, Z1);
  const door = new THREE.Mesh(new THREE.BoxGeometry(2.24, 2.5, 0.11), woodMat);
  door.position.set(1.12, 1.25, 0);
  door.castShadow = true; door.receiveShadow = true;
  doorPivot.add(door);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), metalMat);
  knob.position.set(2.02, 1.25, 0.1);
  doorPivot.add(knob);
  doorPivot.rotation.y = -0.55;
  scene.add(doorPivot);
  ctx.world.colliders.push(new THREE.Box3(new THREE.Vector3(-2.6, 0, Z1 - 0.5), new THREE.Vector3(-0.4, 2.5, Z1 + 0.5)));

  // ---------- interior staircase (west shaft, walkable steps) ----------
  const stepGeos = new THREE.BoxGeometry(1, 1, 1);
  function stairFlight(x, zStart, zEnd, yStart, yEnd, width = 2.2, mat = stairMat) {
    const steps = Math.ceil(Math.abs(yEnd - yStart) / 0.18);
    const dir = Math.sign(zEnd - zStart);
    const dz = Math.abs(zEnd - zStart);
    const group = new THREE.Group();
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const y = yStart + (yEnd - yStart) * t;
      const z = zStart + dir * dz * t;
      const rise = Math.abs(yEnd - yStart) / steps;
      const step = new THREE.Mesh(stepGeos, mat);
      step.scale.set(width, rise + 0.02, dz / steps + 0.06);
      step.position.set(x, y + rise / 2, z);
      step.castShadow = true; step.receiveShadow = true;
      scene.add(step);
      // register each step as a walkable collider
      step.updateMatrixWorld(true);
      ctx.world.colliders.push(new THREE.Box3().setFromObject(step));
    }
    return group;
  }

  // ground -> F1 -> F2 -> roof (switchback inside the west shaft)
  stairFlight(-8.6, 5.2, -1.4, 0, FLOOR_H, 2.4);
  B.addBox(-8.6, FLOOR_H - 0.24, -2.4, 2.6, 0.24, 1.8, stairMat, { collide: true }); // landing
  stairFlight(-6.6, -1.4, 5.2, FLOOR_H, 2 * FLOOR_H, 2.2);
  B.addBox(-6.6, 2 * FLOOR_H - 0.24, 5.4, 2.6, 0.24, 1.8, stairMat, { collide: true });
  stairFlight(-8.6, 5.2, -1.4, 2 * FLOOR_H, 3 * FLOOR_H, 2.4);
  B.addBox(-8.6, 3 * FLOOR_H - 0.24, -2.4, 2.6, 0.24, 1.8, stairMat, { collide: true });

  // stairwell hut on the terrace (exit to roof)
  const hutX = -7.2, hutZ = -0.6;
  // hut walls with a doorway on the south side (x in [-6.75, -5.75])
  B.addBox(hutX - 1.6, ROOF_Y, hutZ - 2, T, 2.7, 4, plasterMat);
  B.addBox(hutX + 1.6, ROOF_Y, hutZ - 2, T, 2.7, 4, plasterMat);
  B.addBox(hutX, ROOF_Y, hutZ - 4, 3.2, 2.7, T, plasterMat);
  B.addBox(-7.775, ROOF_Y, hutZ + 2, 2.05, 2.7, T, plasterMat);
  B.addBox(-5.675, ROOF_Y, hutZ + 2, 0.15, 2.7, T, plasterMat);
  B.addBox(-6.25, ROOF_Y + 2.15, hutZ + 2, 1.0, 0.55, T, plasterMat);
  B.addBox(hutX, ROOF_Y + 2.7, hutZ - 1, 3.6, 0.22, 6.4, roofMat, { collide: true, occlude: true });
  // hut doorway (open, south side)
  const hutDoor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.15, 0.09), woodMat);
  hutDoor.position.set(hutX + 1.35, ROOF_Y + 1.08, hutZ + 1.95);
  hutDoor.rotation.y = -0.9;
  hutDoor.castShadow = true;
  scene.add(hutDoor);

  // ---------- parapet on terrace ----------
  const py = ROOF_Y, ph = 1.05;
  B.addBox(0, py, Z1 + 0.1, X1 - X0 + 0.9, ph, T, brickMat, { collide: true });
  B.addBox(0, py, Z0 - 0.1, X1 - X0 + 0.9, ph, T, brickMat, { collide: true });
  // north parapet has a gap where the external stairs arrive (x 4.6..8.6)
  B.addBox(-7.5, py, Z0 - 0.1, 8, ph, T, brickMat, { collide: true });
  B.addBox(10, py, Z0 - 0.1, 2.4, ph, T, brickMat, { collide: true });
  B.addBox(X0 - 0.1, py, (Z0 + Z1) / 2, T, ph, Z1 - Z0 + 0.9, brickMat, { collide: true });
  B.addBox(X1 + 0.1, py, (Z0 + Z1) / 2, T, ph, Z1 - Z0 + 0.9, brickMat, { collide: true });

  // ---------- external zigzag staircase (north face -> terrace) ----------
  // F1: ground (z=-16.4) -> y3.4 (z=-10.6) at x 5.6..8.0
  stairFlight(6.8, -16.4, -10.6, 0, FLOOR_H, 2.4);
  B.addBox(6.8, FLOOR_H - 0.24, -9.5, 2.4, 0.24, 2.2, stairMat, { collide: true });
  // F2: y3.4 (z=-8.6) -> y6.8 (z=-14.4) at x 8.6..11? keep inside compound: x 8.6..10.8 — overhang ok
  stairFlight(9.7, -8.6, -14.4, FLOOR_H, 2 * FLOOR_H, 2.4);
  B.addBox(9.7, 2 * FLOOR_H - 0.24, -15.6, 2.4, 0.24, 2.2, stairMat, { collide: true });
  // F3: y6.8 (z=-16.4) -> roof y10.2 (z=-10.6) at x 5.6..8.0
  stairFlight(6.8, -16.4, -10.6, 2 * FLOOR_H, 3 * FLOOR_H, 2.4);
  // railings (visual)
  for (const [x, z1, z2, y1, y2] of [
    [5.5, -16.4, -10.6, 0, FLOOR_H], [11, -8.6, -14.4, FLOOR_H, 2 * FLOOR_H], [5.5, -16.4, -10.6, 2 * FLOOR_H, 3 * FLOOR_H],
  ]) {
    const len = Math.abs(z2 - z1);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, len), darkMetalMat);
    rail.position.set(x, (y1 + y2) / 2 + 1.02, (z1 + z2) / 2);
    rail.rotation.x = Math.atan2(y2 - y1, len) * Math.sign(z2 - z1);
    scene.add(rail);
  }

  // ---------- terrace props ----------
  // water tank on legs
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.7, 18), darkMetalMat);
  tank.position.set(-3.2, ROOF_Y + 1.55, -4.6);
  tank.castShadow = true; tank.receiveShadow = true;
  scene.add(tank);
  for (const [lx, lz] of [[-4, -5.4], [-2.4, -5.4], [-4, -3.8], [-2.4, -3.8]]) {
    B.addBox(lx, ROOF_Y, lz, 0.12, 0.7, 0.12, darkMetalMat, { collide: false });
  }
  // AC units
  for (const [ax, az] of [[3.2, 2.8], [8.2, -3.4]]) {
    B.addBox(ax, ROOF_Y, az, 1.2, 0.85, 0.8, metalMat, { collide: true });
  }
  // clothes line
  for (const cx of [1.6, 7.2]) {
    B.addBox(cx, ROOF_Y, 4.4, 0.08, 1.9, 0.08, darkMetalMat, { collide: false });
  }
  const lineGeo = new THREE.CylinderGeometry(0.012, 0.012, 5.6, 6);
  const line = new THREE.Mesh(lineGeo, darkMetalMat);
  line.rotation.z = Math.PI / 2;
  line.position.set(4.4, ROOF_Y + 1.75, 4.4);
  scene.add(line);
  // chairs + crate on the terrace
  B.addBox(0.2, ROOF_Y, 3.1, 0.55, 0.5, 0.55, woodMat, { collide: true });
  B.addBox(-0.9, ROOF_Y, 2.2, 0.95, 0.95, 0.95, woodMat, { collide: true });

  // ---------- interior furnishing ----------
  // ---- ground floor: girls' room (west) ----
  const mattressSpots = [[-8.6, -4.6, 0.1], [-8.6, -2.2, -0.06], [-8.6, 0.2, 0.14]];
  const blanketColors = [0x7a4a44, 0x44557a, 0x5c4a70];
  mattressSpots.forEach(([x, z, rot], i) => {
    B.addBox(x, 0, z, 1.9, 0.22, 0.95, fabricGrey, { rotY: rot, collide: true });
    B.addBox(x, 0.22, z, 1.85, 0.1, 0.98,
      [fabricRed, fabricBlue, fabricGrey][i % 3], { rotY: rot, collide: false });
  });
  // ---- ground floor: living room (east) ----
  B.addBox(6.2, 0, -5.6, 2.5, 0.09, 1.25, woodMat, { collide: true }); // table top
  for (const [lx, lz] of [[-1.1, -0.5], [1.1, -0.5], [-1.1, 0.5], [1.1, 0.5]]) {
    B.addBox(6.2 + lx, 0, -5.6 + lz, 0.1, 0.74, 0.1, woodMat, { collide: false });
  }
  // sofa
  B.addBox(8.9, 0, -1.2, 1.1, 0.55, 2.6, fabricBlue, { rotY: 0, collide: true });
  B.addBox(9.5, 0, -1.2, 0.35, 1.05, 2.6, fabricBlue, { collide: true });
  // TV on north wall
  const tvFrame = B.addBox(4.6, 1.15, Z0 + 0.45, 1.9, 1.15, 0.14, darkMetalMat, { collide: true });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.95), new THREE.MeshStandardMaterial({
    color: 0x0a1224, emissive: 0x2c57c8, emissiveIntensity: 1.5, roughness: 0.32,
  }));
  tvScreen.position.set(4.6, 1.72, Z0 + 0.53);
  scene.add(tvScreen);
  const tvLight = new THREE.PointLight(0x2c57c8, 7, 9, 2);
  tvLight.position.set(4.6, 1.8, Z0 + 1.2);
  scene.add(tvLight);
  // crates & bottles
  B.addBox(-4.9, 0, -6.4, 1.05, 1.05, 1.05, woodMat, { collide: true });
  B.addBox(-4.4, 1.05, -6.2, 0.85, 0.85, 0.85, woodMat, { collide: true, });
  const bottleMat = new THREE.MeshStandardMaterial({ color: 0x2c4a2c, roughness: 0.24, metalness: 0.12 });
  for (const [bx, bz] of [[6.9, -5.3], [5.7, -5.85], [6.2, -6.05]]) {
    B.addCylinder(bx, 0.78, bz, 0.055, 0.062, 0.26, bottleMat, { collide: false, segments: 8 });
  }

  // ---- first floor: bedroom (east) & office (west) ----
  B.addBox(6.4, FLOOR_H, -3.4, 2.1, 0.32, 1.6, fabricGrey, { collide: true }); // bed
  B.addBox(6.4, FLOOR_H + 0.32, -3.75, 1.5, 0.14, 0.65, fabricRed, { collide: false });
  B.addBox(6.4, FLOOR_H + 0.32, -2.95, 1.3, 0.16, 0.4, fabricGrey, { collide: false }); // pillow
  B.addBox(8.2, FLOOR_H, -5.2, 1.1, 2.1, 0.6, woodMat, { collide: true }); // wardrobe
  B.addBox(-7.8, FLOOR_H, -4.6, 1.9, 0.09, 0.95, woodMat, { collide: true }); // desk
  for (const [lx, lz] of [[-0.85, -0.38], [0.85, -0.38], [-0.85, 0.38], [0.85, 0.38]]) {
    B.addBox(-7.8 + lx, FLOOR_H, -4.6 + lz, 0.08, 0.72, 0.08, woodMat, { collide: false });
  }
  B.addBox(-9.9, FLOOR_H, -4.6, 0.5, 1.9, 1.7, woodMat, { collide: true }); // shelf
  // map on wall
  const map = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.15), new THREE.MeshStandardMaterial({
    map: concreteTexture(1, '#6d6250'), roughness: 0.95,
  }));
  map.position.set(-10.78, FLOOR_H + 1.85, -2.2);
  map.rotation.y = Math.PI / 2;
  scene.add(map);

  // ---- second floor: storage + bedroom ----
  for (const [x, z] of [[3.4, -4.4], [4.6, -4.2], [3.8, -3.1], [-8.4, -4.9], [-7.2, -4.4]]) {
    B.addBox(x, 2 * FLOOR_H, z, 1.0, 0.95, 1.0, woodMat, { collide: true });
  }
  B.addBox(6.4, 2 * FLOOR_H, -3.4, 2.0, 0.3, 1.5, fabricBlue, { collide: true });
  B.addBox(6.4, 2 * FLOOR_H + 0.3, -2.95, 1.25, 0.15, 0.4, fabricGrey, { collide: false });

  // ---------- lights (one per floor + doorway glow) ----------
  const lights = [];
  function bulb(x, y, z, color, intensity, distance, flickerAmt) {
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 2.6,
    }));
    glass.position.set(x, y, z);
    scene.add(glass);
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, y - 0.06, z);
    scene.add(light);
    lights.push({ light, glass, base: intensity, flickerAmt, phase: Math.random() * 20 });
    return light;
  }
  bulb(-8.2, 2.85, -2.2, 0xffa668, 10, 12, 0.18);   // girls' room (dim, flickering)
  bulb(5.4, 2.85, -2.2, 0xffc08a, 13, 13, 0.06);    // living room
  bulb(-2.6, 6.25, -1.4, 0xffc788, 11, 12, 0.08);   // F1 corridor
  bulb(5.4, 6.25, -3.4, 0xffb98a, 9, 11, 0.1);      // F1 bedroom
  bulb(-2.6, 9.65, -1.4, 0x9ab4d8, 7, 11, 0.12);    // F2 corridor (cold)
  bulb(4.4, 9.65, -3.2, 0xffb98a, 8, 11, 0.14);     // F2 bedroom
  const deskLight = bulb(-7.8, FLOOR_H + 1.28, -4.6, 0xffb46b, 9, 8, 0.05);
  if (ctx.settings.quality !== 'low') {
    deskLight.castShadow = true;
    deskLight.shadow.mapSize.set(512, 512);
    deskLight.shadow.bias = -0.004;
  }

  // ---------- helpers exposed ----------
  const bounds = { minX: X0, maxX: X1, minZ: Z0, maxZ: Z1 };
  ctx.world.building = bounds;
  const isInside = (p) => p.x > X0 && p.x < X1 && p.z > Z0 && p.z < Z1 && p.y < ROOF_Y + 0.2;
  const isOnTerrace = (p) => p.x > X0 && p.x < X1 && p.z > Z0 && p.z < Z1 && p.y > ROOF_Y - 0.4;
  ctx.world.isInside = isInside;
  ctx.world.isOnTerrace = isOnTerrace;
  ctx.world.surfaceAt = (p) => {
    if (isInside(p)) return 'wood';
    if (p.x > -12.4 && p.x < 12.4 && p.z > Z1 && p.z < 10) return 'concrete';
    return 'grass';
  };

  const tvState = { next: randRange(4, 10) };

  function update(dt, elapsed) {
    // gentle interior-glow breathing (single material — free)
    glowMat.opacity = 0.4 + 0.045 * Math.sin(elapsed * 2.1) + 0.02 * Math.sin(elapsed * 7.3);
    for (const b of lights) {
      const dip = Math.random() < 0.004 ? randRange(0.25, 0.6) : 1;
      const f = 1 + Math.sin(elapsed * 17 + b.phase) * b.flickerAmt;
      b.light.intensity = damp(b.light.intensity, b.base * f * dip, 16, dt);
      b.glass.material.emissiveIntensity = 1.9 + b.light.intensity / b.base;
    }
    tvState.next -= dt;
    const tvFlicker = 1.3 + Math.sin(elapsed * 11) * 0.28 + Math.sin(elapsed * 27) * 0.2;
    tvScreen.material.emissiveIntensity = tvFlicker;
    tvLight.intensity = 5.5 + tvFlicker * 2.2;
    if (tvState.next <= 0) {
      tvState.next = randRange(6, 16);
      tvScreen.material.emissive.setHex([0x2c57c8, 0x1f7a4c, 0x8a2c2c, 0x6b4c9a][Math.floor(Math.random() * 4)]);
      tvLight.color.copy(tvScreen.material.emissive);
      ctx.audio.play('radio_blip', { volume: 0.22, rate: randRange(0.9, 1.1), pos: { x: 4.6, y: 1.5, z: Z0 + 1 }, maxDist: 20 });
    }
    doorPivot.rotation.y = -0.55 + Math.sin(elapsed * 0.6) * 0.018 * (ctx.wind ? ctx.wind.strength : 1);
  }

  return {
    update,
    floors, // [0, 3.4, 6.8, 10.2]
    ROOF_Y,
    girlsRoom: new THREE.Vector3(-8.2, 0, -2.2),
    livingRoom: new THREE.Vector3(5.4, 0, -3),
    terraceEntry: new THREE.Vector3(6.8, ROOF_Y, -9.6),
    doorPivot,
  };
}
