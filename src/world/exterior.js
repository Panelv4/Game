// Compound exterior: perimeter wall, interactive back gate, yard, props, van, storm trees.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { randRange, damp } from '../core/utils.js';
import {
  grassTexture, concreteTexture, asphaltTexture, metalTexture, woodTexture,
  brickTexture, radialGlowTexture, normalFromTexture, roughnessTexture,
} from './textures.js';

const R = 32; // half-size of the compound

export function createExterior(ctx) {
  const { scene } = ctx;
  const B = ctx.builder;

  function pbr(map, opts = {}) {
    const m = new THREE.MeshStandardMaterial({
      map, roughness: opts.roughness ?? 0.95, metalness: opts.metalness ?? 0,
      color: opts.color ?? 0xffffff,
    });
    if (opts.normal !== false) {
      m.normalMap = normalFromTexture(map, opts.normalStrength ?? 0.85);
      m.normalScale.set(0.8, 0.8);
    }
    if (opts.roughnessMap) m.roughnessMap = opts.roughnessMap;
    return m;
  }

  // shared roughness variation (white = rough) — breaks up uniform specular
  const roughCoarse = roughnessTexture(5, 0.62, 1.0, 3.1, 7.7);
  const roughFine = roughnessTexture(9, 0.45, 1.0, 11.3, 2.9);

  const grassMap = grassTexture(30);
  const asphaltMap = asphaltTexture(9);
  const concreteMap = concreteTexture(7);
  const brickMap = brickTexture(5, '#4c362c');
  const metalMap = metalTexture();
  const woodMap = woodTexture(1, '#5a4630');

  const grassMat = pbr(grassMap, { roughness: 1, normalStrength: 1.15, roughnessMap: roughCoarse });
  const asphaltMat = pbr(asphaltMap, { roughness: 0.62, metalness: 0.12, normalStrength: 0.5, roughnessMap: roughFine }); // wet road
  const concreteMat = pbr(concreteMap, { roughness: 0.86, roughnessMap: roughCoarse });
  const wallMat = pbr(brickMap, { roughness: 0.95, normalStrength: 1.1, roughnessMap: roughCoarse });
  const metalMat = new THREE.MeshStandardMaterial({ map: metalMap, roughness: 0.5, metalness: 0.78 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ map: metalTexture('#171b21'), roughness: 0.56, metalness: 0.72 });
  const woodMat = pbr(woodMap, { roughness: 0.85 });

  // ---- ground & paths ----
  B.addPlane(0, 0, 0, 180, 180, grassMat, { collide: false, occlude: false, castShadow: false });
  B.addPlane(0, 0.012, 12, 6.8, 42, asphaltMat, { collide: false, occlude: false, castShadow: false });   // front road
  B.addPlane(0, 0.012, -22, 6.2, 22, concreteMat, { collide: false, occlude: false, castShadow: false }); // back path
  B.addPlane(0, 0.02, 9.5, 16, 6, concreteMat, { collide: false, occlude: false, castShadow: false });    // front apron

  // puddles (wet look: dark mirror-ish planes)
  for (const [px, pz, s] of [[-3.6, 16, 2.2], [4.2, -20, 1.8], [-8, 2, 2.6], [2.2, 21, 1.6], [-1.8, -13.5, 1.5]]) {
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(s, 18), new THREE.MeshStandardMaterial({
      color: 0x0c1420, roughness: 0.08, metalness: 0.72, transparent: true, opacity: 0.82,
      envMapIntensity: 1.8,
    }));
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(px, 0.03, pz);
    puddle.scale.y = 0.72;
    scene.add(puddle);
  }

  // ---- perimeter wall (brick) + fence top ----
  function wallRun(cx, cz, w, d) {
    B.addBox(cx, 0, cz, w, 2.3, d, wallMat);
    B.addBox(cx, 2.3, cz, w, 0.12, d, concreteMat, { collide: false });
  }
  wallRun(0, -R, R * 2 + 1, 0.6);
  wallRun(-R, 0, 0.6, R * 2 + 1);
  wallRun(R, 0, 0.6, R * 2 + 1);
  // south wall with a wide open front gap (x -4..4)
  wallRun(-18, R, 28, 0.6);
  wallRun(18, R, 28, 0.6);
  // north wall with the BACK GATE gap (x -3.2..3.2)
  wallRun(-17.6, -R, 28.8, 0.6);
  wallRun(17.6, -R, 28.8, 0.6);
  // fence spikes (visual) — one InstancedMesh instead of ~150 individual draw calls
  {
    const spikePositions = [];
    for (let i = -R + 1; i <= R - 1; i += 1.6) {
      if (Math.abs(i) < 4.2) continue;
      for (const [x, z] of [[i, -R], [i, R], [-R, i], [R, i]]) spikePositions.push([x, z]);
    }
    const spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.05, 0.38, 5), darkMetalMat, spikePositions.length);
    const dummy = new THREE.Object3D();
    spikePositions.forEach(([x, z], i) => {
      dummy.position.set(x, 2.55, z);
      dummy.updateMatrix();
      spikes.setMatrixAt(i, dummy.matrix);
    });
    spikes.instanceMatrix.needsUpdate = true;
    spikes.frustumCulled = false;
    scene.add(spikes);
  }

  // ---- back gate (interactive) ----
  const gate = new THREE.Group();
  const gateState = { open: false, angle: 0 };
  function gateLeaf(sign) {
    const leaf = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 2.15, 0.075), metalMat);
      bar.position.set(sign * (i * 0.52 + 0.26), 1.08, 0);
      bar.castShadow = true;
      leaf.add(bar);
    }
    for (const y of [0.35, 1.1, 1.9]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.085, 0.085), darkMetalMat);
      rail.position.set(sign * 1.58, y, 0);
      leaf.add(rail);
    }
    return leaf;
  }
  const leafL = gateLeaf(1); leafL.position.set(-3.15, 0, -R);
  const leafR = gateLeaf(-1); leafR.position.set(3.15, 0, -R);
  scene.add(leafL); scene.add(leafR);
  B.addBox(-3.4, 0, -R, 0.55, 3.1, 0.55, concreteMat);
  B.addBox(3.4, 0, -R, 0.55, 3.1, 0.55, concreteMat);

  function openGate() {
    if (gateState.open) return;
    gateState.open = true;
    ctx.audio.playAt('door_open', { x: 0, y: 1.2, z: -R }, { volume: 0.7, maxDist: 30 });
    ctx.events.emit('noise', { pos: new THREE.Vector3(0, 1, -R), radius: 9, type: 'generic' });
    ctx.events.emit('subtitle', { speaker: '—', text: '*the gate groans open*', italic: true });
    ctx.events.emit('gateOpened', {});
  }

  // ---- lamp posts ----
  const lamps = [];
  function lamp(x, z) {
    B.addCylinder(x, 0, z, 0.07, 0.11, 3.8, metalMat, { segments: 8 });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.3), darkMetalMat);
    head.position.set(x, 3.8, z);
    scene.add(head);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshStandardMaterial({
      color: 0xffb46b, emissive: 0xffb46b, emissiveIntensity: 3.6,
    }));
    bulb.position.set(x, 3.66, z);
    scene.add(bulb);
    const light = new THREE.PointLight(0xffb46b, 30, 27, 2);
    light.position.set(x, 3.55, z);
    scene.add(light);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialGlowTexture('rgba(255,180,107,0.5)', 'rgba(255,180,107,0)'),
      transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    glow.position.copy(light.position);
    glow.scale.setScalar(4.4);
    scene.add(glow);
    lamps.push({ light, bulb, base: 30, phase: Math.random() * 10 });
  }
  lamp(-5.2, 17); lamp(5.2, -17.5); lamp(-13, -2); lamp(13, 7);

  // ---- trees & bushes ---- (crowns merged per tree: 4 icosahedra → 1 draw call)
  const trees = [];
  const barkMat = new THREE.MeshStandardMaterial({ color: 0x201812, roughness: 1 });
  const LEAF_COLORS = [0x14261a, 0x1a3222, 0x10201a];
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
  function coloredGeom(geom, colorHex) {
    const n = geom.attributes.position.count;
    const col = new Float32Array(n * 3);
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geom;
  }
  function makeTree(x, z, s = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * s, 0.3 * s, 3.6 * s, 8), barkMat);
    trunk.position.y = 1.8 * s;
    trunk.castShadow = true;
    g.add(trunk);
    const crownGeos = [];
    for (let i = 0; i < 4; i++) {
      const geo = new THREE.IcosahedronGeometry((1.55 - i * 0.22) * s, 1);
      const m4 = new THREE.Matrix4().compose(
        new THREE.Vector3(randRange(-0.35, 0.35) * s, (3.3 + i * 0.95) * s, randRange(-0.35, 0.35) * s),
        new THREE.Quaternion(),
        new THREE.Vector3(1, 1.12, 1)
      );
      geo.applyMatrix4(m4);
      crownGeos.push(coloredGeom(geo, LEAF_COLORS[i % 3]));
    }
    const crowns = new THREE.Mesh(mergeGeometries(crownGeos), leafMat);
    crowns.castShadow = true;
    g.add(crowns);
    g.position.set(x, 0, z);
    scene.add(g);
    ctx.world.colliders.push(new THREE.Box3(new THREE.Vector3(x - 0.34 * s, 0, z - 0.34 * s), new THREE.Vector3(x + 0.34 * s, 3 * s, z + 0.34 * s)));
    ctx.world.occluders.push(trunk);
    trees.push({ g, phase: Math.random() * Math.PI * 2 });
  }
  const treeSpots = [
    [-22, 22], [-27, 8], [-24, -12], [-16, -24], [-4, -27], [10, -28], [22, -22], [27, -8],
    [24, 12], [18, 25], [-12, 28], [14, 30], [-28, -22], [28, -18], [-28, 26], [28, 24],
    [-15, 8], [16, -8], [-20, -2], [21, 2], [-9, -16], [12, -14],
  ];
  for (const [x, z] of treeSpots) makeTree(x, z, randRange(0.9, 1.55));
  for (const [x, z, s] of [[-7, 12, 1.4], [8, 10, 1.7], [-12, -20, 1.9], [15, 18, 1.5], [-18, 14, 1.6]]) {
    const bush = new THREE.Mesh(coloredGeom(new THREE.IcosahedronGeometry(s, 1), LEAF_COLORS[1]), leafMat);
    bush.position.set(x, s * 0.45, z);
    bush.scale.y = 0.62;
    bush.castShadow = true; bush.receiveShadow = true;
    scene.add(bush);
    ctx.world.colliders.push(new THREE.Box3(new THREE.Vector3(x - s, 0, z - s), new THREE.Vector3(x + s, s, z + s)));
  }

  // ---- instanced grass tufts (density + per-tuft colour variation + wind sway) ----
  {
    const MAX_TUFTS = 420;
    const tuftGeo = new THREE.PlaneGeometry(0.55, 0.5);
    tuftGeo.translate(0, 0.25, 0);
    // two crossed blades per tuft, merged
    const tuft2 = tuftGeo.clone();
    tuft2.rotateY(Math.PI / 2);
    const bladeGeo = mergeGeometries([tuftGeo, tuft2]);
    const tuftUniforms = { uTime: { value: 0 } };
    const tuftMat = new THREE.MeshStandardMaterial({
      color: 0x2e4426, roughness: 1, side: THREE.DoubleSide, alphaTest: 0.1,
    });
    tuftMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = tuftUniforms.uTime;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float sway = sin(uTime * 1.5 + instanceMatrix[3][0] * 0.9 + instanceMatrix[3][2] * 0.7) * 0.085;
          transformed.x += sway * position.y;
          transformed.z += sway * 0.55 * position.y;
        #endif`
      );
    };
    const tufts = new THREE.InstancedMesh(bladeGeo, tuftMat, MAX_TUFTS);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let placed = 0;
    for (let i = 0; i < MAX_TUFTS * 2 && placed < MAX_TUFTS; i++) {
      const x = randRange(-30, 30), z = randRange(-30, 30);
      if (Math.abs(x) < 12.2 && z > -9.2 && z < 7.2) continue; // keep house footprint clear
      if (Math.abs(x) < 3.6 && z > -32 && z < 30) continue;    // keep paths/road clear
      dummy.position.set(x, 0, z);
      dummy.rotation.y = Math.random() * Math.PI;
      const s = randRange(0.65, 1.5);
      dummy.scale.set(s, randRange(0.8, 1.45), s);
      dummy.updateMatrix();
      tufts.setMatrixAt(placed, dummy.matrix);
      col.setHSL(0.26 + Math.random() * 0.06, 0.34 + Math.random() * 0.18, 0.13 + Math.random() * 0.09);
      tufts.setColorAt(placed, col);
      placed++;
    }
    tufts.count = placed;
    tufts.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    tufts.castShadow = false;
    tufts.receiveShadow = true;
    tufts.frustumCulled = false;
    scene.add(tufts);
    ctx.grassMesh = tufts; // perf.js trims count per quality profile
    ctx.grassUniforms = tuftUniforms;
  }

  // ---- props: crates, barrels, generator ----
  const barrelMat = new THREE.MeshStandardMaterial({ map: metalTexture('#4a2f22'), roughness: 0.68, metalness: 0.55 });
  function crate(x, z, s = 1, rot = 0) {
    B.addBox(x, 0, z, 1.15 * s, 1.15 * s, 1.15 * s, woodMat, { rotY: rot });
  }
  crate(-6.2, 2.2, 1, 0.3); crate(-7.4, 2.9, 0.82, -0.2); crate(-6.7, 1.1, 0.75, 0.7);
  crate(6.4, 3.1, 1, -0.4); crate(7.6, 2.2, 0.85, 0.25); crate(6.9, 1.2, 0.7, 0.1);
  crate(-12.5, -2, 1.1, 0.5); crate(12.8, -1.6, 1, -0.35);
  for (const [x, z] of [[-9.5, 5.6], [9.2, 6.4], [-11.2, -6.5], [11.6, -7.2], [-2.2, -12.5]]) {
    B.addCylinder(x, 0, z, 0.44, 0.44, 1.18, barrelMat, { segments: 16 });
  }
  // generator near the NE corner of the house
  B.addBox(9.9, 0, -10.5, 1.5, 1.15, 1.0, metalMat, { collide: true });
  B.addBox(9.9, 1.15, -10.5, 0.5, 0.24, 0.5, darkMetalMat, { collide: false });

  // ---- getaway van ----
  const van = new THREE.Group();
  const vanMat = new THREE.MeshStandardMaterial({ map: metalTexture('#222a30'), roughness: 0.38, metalness: 0.72, envMapIntensity: 1.4 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0c1420, roughness: 0.08, metalness: 0.8, transparent: true, opacity: 0.86, envMapIntensity: 1.8,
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
  for (const wx of [1.12, -1.12]) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 1.1), glassMat);
    sideWin.position.set(wx, 2.42, -1.5);
    van.add(sideWin);
  }
  for (const [wx, wz] of [[1.15, -1.7], [-1.15, -1.7], [1.15, 1.7], [-1.15, 1.7]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.32, 18), darkMetalMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.52, wz);
    wheel.castShadow = true;
    van.add(wheel);
  }
  for (const hx of [-0.78, 0.78]) {
    const lampH = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.08), new THREE.MeshStandardMaterial({
      color: 0xfff2cc, emissive: 0xffe9b0, emissiveIntensity: 2.8,
    }));
    lampH.position.set(hx, 1.05, -2.67);
    van.add(lampH);
    const beam = new THREE.SpotLight(0xffe6b8, 26, 26, 0.5, 0.55, 1.6);
    beam.position.set(hx, 1.1, -2.6);
    beam.target.position.set(hx * 1.6, 0.2, -14);
    van.add(beam);
    van.add(beam.target);
  }
  const rearGlow = new THREE.PointLight(0x88ffcc, 3, 7, 2);
  rearGlow.position.set(0, 2.1, 2.4);
  van.add(rearGlow);
  van.position.set(0, 0, 26.2);
  van.rotation.y = Math.PI;
  scene.add(van);
  ctx.world.colliders.push(new THREE.Box3(new THREE.Vector3(-1.35, 0, 23.3), new THREE.Vector3(1.35, 2.9, 29.1)));

  // ---- gate animation + updates ----
  function update(dt, elapsed) {
    const target = gateState.open ? 1 : 0;
    gateState.angle = damp(gateState.angle, target, 1.6, dt);
    leafL.rotation.y = gateState.angle * 1.5;
    leafR.rotation.y = -gateState.angle * 1.5;

    const gust = ctx.wind ? ctx.wind.strength : 0.8;
    for (const t of trees) {
      const sway = Math.sin(elapsed * 1.35 + t.phase) * 0.024 * gust + Math.sin(elapsed * 2.9 + t.phase * 2) * 0.013 * gust;
      t.g.rotation.z = sway;
      t.g.rotation.x = sway * 0.6;
    }
    for (const l of lamps) {
      const f = 1 + Math.sin(elapsed * 13 + l.phase) * 0.03 + (Math.random() < 0.006 ? -0.5 : 0);
      l.light.intensity = damp(l.light.intensity, l.base * f, 18, dt);
    }
    if (ctx.grassUniforms) ctx.grassUniforms.uTime.value = elapsed;
  }

  return {
    update, van, trees, openGate,
    get gateOpen() { return gateState.open; },
    gatePos: new THREE.Vector3(0, 0, -R),
    extraction: { pos: new THREE.Vector3(0, 0, 25.2), radius: 5.4 },
  };
}
