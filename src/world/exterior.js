// Exterior compound: ground, fence, gate, trees, lamps, crates, getaway van.
import * as THREE from 'three';
import { randRange, damp } from '../core/utils.js';
import { grassTexture, concreteTexture, metalTexture, woodTexture, radialGlowTexture, fabricTexture } from './textures.js';

export function createExterior(ctx) {
  const { scene } = ctx;
  const B = ctx.builder;

  const grassMat = new THREE.MeshStandardMaterial({ map: grassTexture(26), roughness: 1, metalness: 0 });
  const dirtMat = new THREE.MeshStandardMaterial({ map: concreteTexture(8, '#2c2a24'), roughness: 1 });
  const concreteMat = new THREE.MeshStandardMaterial({ map: concreteTexture(6), roughness: 0.92 });
  const metalMat = new THREE.MeshStandardMaterial({ map: metalTexture(), roughness: 0.55, metalness: 0.72 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ map: metalTexture('#1c2026'), roughness: 0.6, metalness: 0.7 });
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(1), roughness: 0.85 });

  // ---- ground & paths ----
  B.addPlane(0, 0, 0, 170, 170, grassMat, { collide: false, occlude: false, castShadow: false });
  B.addPlane(0, 0.012, 17, 6.4, 44, dirtMat, { collide: false, occlude: false, castShadow: false });   // gate -> building
  B.addPlane(0, 0.02, -10, 23.5, 14, concreteMat, { collide: false, occlude: false, castShadow: false }); // building pad

  // ---- perimeter fence (square compound, gate on south side) ----
  const fenceR = 38;
  const wireTex = null;
  function fenceRun(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.round(len / 4));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      B.addCylinder(x1 + dx * t, 0, z1 + dz * t, 0.07, 0.09, 2.3, metalMat, { segments: 8, collide: true, occlude: true });
    }
    // horizontal bars
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    const rotY = Math.atan2(dx, dz);
    for (const y of [0.75, 1.55, 2.25]) {
      B.addBox(cx, y - 0.03, cz, 0.06, 0.06, len, darkMetalMat, { rotY, collide: true, occlude: true });
    }
    // mesh panel (visual only)
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(len, 2.2),
      new THREE.MeshStandardMaterial({
        color: 0x39404a, transparent: true, opacity: 0.32, side: THREE.DoubleSide,
        roughness: 0.8, metalness: 0.4,
      })
    );
    panel.position.set(cx, 1.15, cz);
    panel.rotation.y = rotY + Math.PI / 2;
    scene.add(panel);
  }
  fenceRun(-fenceR, -fenceR, fenceR, -fenceR);
  fenceRun(-fenceR, -fenceR, -fenceR, fenceR);
  fenceRun(fenceR, -fenceR, fenceR, fenceR);
  fenceRun(-fenceR, fenceR, -3.6, fenceR);
  fenceRun(3.6, fenceR, fenceR, fenceR);

  // gate pillars + sliding leaves (partly open)
  B.addBox(-3.6, 0, fenceR, 0.5, 3.0, 0.5, concreteMat);
  B.addBox(3.6, 0, fenceR, 0.5, 3.0, 0.5, concreteMat);
  const gateLeaf = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.2, 0.07), metalMat);
    bar.position.set(i * 0.5, 1.1, 0);
    bar.castShadow = true;
    gateLeaf.add(bar);
  }
  for (const y of [0.4, 1.1, 1.9]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.08), darkMetalMat);
    rail.position.set(1.5, y, 0);
    gateLeaf.add(rail);
  }
  gateLeaf.position.set(-3.4, 0, fenceR);
  scene.add(gateLeaf);
  ctx.world.colliders.push(new THREE.Box3(new THREE.Vector3(-3.5, 0, fenceR - 0.2), new THREE.Vector3(0, 2.4, fenceR + 0.2)));

  // ---- trees (swaying in the wind) ----
  const trees = [];
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x241c14, roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x152a1c, roughness: 1, flatShading: true });
  function makeTree(x, z, s = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.26 * s, 3.4 * s, 7), barkMat);
    trunk.position.y = 1.7 * s;
    trunk.castShadow = true;
    g.add(trunk);
    for (let i = 0; i < 3; i++) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry((1.5 - i * 0.28) * s, 1), leafMat);
      crown.position.set(randRange(-0.3, 0.3) * s, (3.2 + i * 1.05) * s, randRange(-0.3, 0.3) * s);
      crown.scale.y = 1.15;
      crown.castShadow = true;
      g.add(crown);
    }
    g.position.set(x, 0, z);
    scene.add(g);
    ctx.world.colliders.push(new THREE.Box3(new THREE.Vector3(x - 0.32 * s, 0, z - 0.32 * s), new THREE.Vector3(x + 0.32 * s, 3 * s, z + 0.32 * s)));
    const trunkMesh = trunk;
    ctx.world.occluders.push(trunkMesh);
    trees.push({ g, phase: Math.random() * Math.PI * 2 });
  }
  const treeSpots = [
    [-24, 20], [-30, 4], [-27, -12], [-20, -26], [-6, -30], [10, -31], [24, -24], [30, -8],
    [27, 10], [22, 26], [-15, 31], [16, 33], [-33, -22], [33, -18], [-34, 26], [34, 24],
    [-13, 12], [13, 13],
  ];
  for (const [x, z] of treeSpots) makeTree(x, z, randRange(0.85, 1.5));

  // ---- lamp posts ----
  const lamps = [];
  function lamp(x, z) {
    B.addCylinder(x, 0, z, 0.06, 0.1, 3.6, metalMat, { segments: 8 });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.28), darkMetalMat);
    head.position.set(x, 3.6, z);
    scene.add(head);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshStandardMaterial({
      color: 0xffb46b, emissive: 0xffb46b, emissiveIntensity: 3.2,
    }));
    bulb.position.set(x, 3.48, z);
    scene.add(bulb);
    const light = new THREE.PointLight(0xffb46b, 26, 26, 2);
    light.position.set(x, 3.4, z);
    scene.add(light);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialGlowTexture('rgba(255,180,107,0.5)', 'rgba(255,180,107,0)'),
      transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glow.position.copy(light.position);
    glow.scale.setScalar(4);
    scene.add(glow);
    lamps.push({ light, bulb, base: 26, phase: Math.random() * 10 });
  }
  lamp(-8, 22); lamp(8, 22); lamp(-2.2, 4.5);

  // ---- crates & barrels (cover) ----
  const crateMat = new THREE.MeshStandardMaterial({ map: woodTexture(1, '#5a4630'), roughness: 0.9 });
  const barrelMat = new THREE.MeshStandardMaterial({ map: metalTexture('#4a2f22'), roughness: 0.7, metalness: 0.5 });
  function crate(x, z, s = 1, rot = 0) {
    B.addBox(x, 0, z, 1.15 * s, 1.15 * s, 1.15 * s, crateMat, { rotY: rot });
  }
  crate(-6.2, 2.2, 1, 0.3); crate(-7.4, 2.9, 0.8, -0.2); crate(-6.7, 1.1, 0.75, 0.7);
  crate(6.4, 3.1, 1, -0.4); crate(7.6, 2.2, 0.85, 0.25);
  crate(-13.5, -2, 1.1, 0.5); crate(13.8, -1.6, 1, -0.35);
  for (const [x, z] of [[-9.5, 5.6], [9.2, 6.4], [-12.2, -6.5], [12.6, -7.2]]) {
    B.addCylinder(x, 0, z, 0.42, 0.42, 1.15, barrelMat, { segments: 14 });
  }

  // ---- getaway van (extraction) ----
  const van = new THREE.Group();
  const vanMat = new THREE.MeshStandardMaterial({ map: metalTexture('#232b31'), roughness: 0.5, metalness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0c1420, roughness: 0.12, metalness: 0.75, transparent: true, opacity: 0.85,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.75, 5.3), vanMat);
  body.position.y = 1.28;
  body.castShadow = true; body.receiveShadow = true;
  van.add(body);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 1.7), vanMat);
  cabin.position.set(0, 2.5, -1.55);
  cabin.castShadow = true;
  van.add(cabin);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.75, 0.1), glassMat);
  windshield.position.set(0, 2.42, -2.38);
  van.add(windshield);
  const sideWin1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 1.1), glassMat);
  sideWin1.position.set(1.12, 2.42, -1.5);
  van.add(sideWin1);
  const sideWin2 = sideWin1.clone(); sideWin2.position.x = -1.12;
  van.add(sideWin2);
  for (const [wx, wz] of [[1.15, -1.7], [-1.15, -1.7], [1.15, 1.7], [-1.15, 1.7]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.32, 16), darkMetalMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.52, wz);
    wheel.castShadow = true;
    van.add(wheel);
  }
  // headlights
  for (const hx of [-0.78, 0.78]) {
    const lampH = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.08), new THREE.MeshStandardMaterial({
      color: 0xfff2cc, emissive: 0xffe9b0, emissiveIntensity: 2.6,
    }));
    lampH.position.set(hx, 1.05, -2.67);
    van.add(lampH);
    const beam = new THREE.SpotLight(0xffe6b8, 30, 30, 0.5, 0.55, 1.6);
    beam.position.set(hx, 1.1, -2.6);
    beam.target.position.set(hx * 1.6, 0.2, -16);
    van.add(beam);
    van.add(beam.target);
  }
  // rear interior light
  const rearGlow = new THREE.PointLight(0x88ffcc, 4, 8, 2);
  rearGlow.position.set(0, 2.1, 2.4);
  van.add(rearGlow);
  van.position.set(0, 0, 31.2);
  van.rotation.y = Math.PI; // rear doors face the compound
  scene.add(van);
  ctx.world.colliders.push(new THREE.Box3(new THREE.Vector3(-1.35, 0, 28.3), new THREE.Vector3(1.35, 2.9, 34.1)));

  function update(dt, elapsed) {
    // tree sway follows the wind field
    const gust = ctx.wind ? ctx.wind.strength : 0.8;
    for (const t of trees) {
      const sway = Math.sin(elapsed * 1.35 + t.phase) * 0.022 * gust + Math.sin(elapsed * 2.9 + t.phase * 2) * 0.012 * gust;
      t.g.rotation.z = sway;
      t.g.rotation.x = sway * 0.6;
    }
    // lamp flicker
    for (const l of lamps) {
      const f = 1 + Math.sin(elapsed * 13 + l.phase) * 0.03 + (Math.random() < 0.006 ? -0.5 : 0);
      l.light.intensity = damp(l.light.intensity, l.base * f, 18, dt);
    }
  }

  return {
    update, van, trees,
    extraction: { pos: new THREE.Vector3(0, 0, 30.5), radius: 5.2 },
  };
}
