// Storm weather: wind field, rain, ground mist, flying debris.
import * as THREE from 'three';
import { randRange } from '../core/utils.js';
import { rainStreakTexture, mistTexture } from './textures.js';

export function createWeather(ctx) {
  const { scene } = ctx;

  // ---- shared wind state (read by trees, audio, particles) ----
  const wind = {
    strength: 0.8,
    dir: new THREE.Vector3(0.82, 0, 0.57).normalize(),
  };
  ctx.wind = wind;

  // ---- rain ---- (count follows the active quality profile; drawRange trims it live)
  const rainCount = 2200;
  ctx.rainMax = rainCount;
  const rainGeo = new THREE.BufferGeometry();
  const rPos = new Float32Array(rainCount * 3);
  const rVel = new Float32Array(rainCount);
  const RAIN_BOX = { x: 64, y: 26, z: 64 };
  for (let i = 0; i < rainCount; i++) {
    rPos[i * 3] = randRange(-RAIN_BOX.x, RAIN_BOX.x);
    rPos[i * 3 + 1] = randRange(0, RAIN_BOX.y);
    rPos[i * 3 + 2] = randRange(-RAIN_BOX.z, RAIN_BOX.z);
    rVel[i] = randRange(20, 30);
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  rainGeo.setDrawRange(0, 1400); // profile-driven; perf.js adjusts live
  const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({
    map: rainStreakTexture(),
    size: 0.5,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    color: 0x9db4dd,
  }));
  rain.frustumCulled = false;
  scene.add(rain);
  ctx.rainGeo = rainGeo; // perf.js trims drawRange per quality profile

  // ---- ground mist banks ----
  const mistTex = mistTexture();
  const mists = [];
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(randRange(18, 34), randRange(9, 16)),
      new THREE.MeshBasicMaterial({
        map: mistTex, transparent: true, opacity: randRange(0.05, 0.11),
        depthWrite: false, side: THREE.DoubleSide,
      })
    );
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.random() * Math.PI;
    m.position.set(randRange(-34, 34), randRange(0.3, 2.1), randRange(-34, 34));
    m.userData.speed = randRange(0.12, 0.35);
    scene.add(m);
    mists.push(m);
  }

  // ---- flying debris / leaves ----
  const debrisCount = 90;
  const debrisGeo = new THREE.BufferGeometry();
  const dPos = new Float32Array(debrisCount * 3);
  const dRot = new Float32Array(debrisCount);
  const dSpin = new Float32Array(debrisCount);
  for (let i = 0; i < debrisCount; i++) {
    dPos[i * 3] = randRange(-40, 40);
    dPos[i * 3 + 1] = randRange(0.2, 9);
    dPos[i * 3 + 2] = randRange(-40, 40);
    dRot[i] = Math.random() * Math.PI * 2;
    dSpin[i] = randRange(-4, 4);
  }
  debrisGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  const debris = new THREE.Points(debrisGeo, new THREE.PointsMaterial({
    color: 0x4c5544, size: 0.16, transparent: true, opacity: 0.75, depthWrite: false,
  }));
  debris.frustumCulled = false;
  scene.add(debris);

  let frameToggle = 0;
  function update(dt, elapsed, camera) {
    frameToggle ^= 1;
    // on the low profile the rain field updates at half rate (imperceptible for streaks)
    const skipRain = ctx.qName === 'low' && frameToggle === 1;
    // wind gust field
    wind.strength = 0.62
      + 0.3 * Math.sin(elapsed * 0.13 + 1.2)
      + 0.16 * Math.sin(elapsed * 0.53 + 4.1)
      + 0.08 * Math.sin(elapsed * 1.7 + 0.6);
    wind.dir.set(
      0.82 + 0.1 * Math.sin(elapsed * 0.07), 0,
      0.57 + 0.12 * Math.sin(elapsed * 0.05 + 2.0)
    ).normalize();

    const gust = wind.strength;

    // rain follows camera
    const cx = camera.position.x, cz = camera.position.z;
    const arr = rain.geometry.attributes.position.array;
    if (!skipRain) for (let i = 0; i < rainCount; i++) {
      let x = arr[i * 3], y = arr[i * 3 + 1], z = arr[i * 3 + 2];
      y -= rVel[i] * dt;
      x += wind.dir.x * gust * 9 * dt;
      z += wind.dir.z * gust * 9 * dt;
      // wrap around the camera volume
      if (y < -1) {
        y = RAIN_BOX.y + randRange(0, 4);
        x = cx + randRange(-RAIN_BOX.x, RAIN_BOX.x);
        z = cz + randRange(-RAIN_BOX.z, RAIN_BOX.z);
      }
      if (x < cx - RAIN_BOX.x) x += RAIN_BOX.x * 2;
      if (x > cx + RAIN_BOX.x) x -= RAIN_BOX.x * 2;
      if (z < cz - RAIN_BOX.z) z += RAIN_BOX.z * 2;
      if (z > cz + RAIN_BOX.z) z -= RAIN_BOX.z * 2;
      arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
    }
    if (!skipRain) rain.geometry.attributes.position.needsUpdate = true;

    // mist drift
    for (const m of mists) {
      m.position.x += wind.dir.x * m.userData.speed * gust * dt * 2.2;
      m.position.z += wind.dir.z * m.userData.speed * gust * dt * 2.2;
      if (m.position.x > 40) m.position.x = -40;
      if (m.position.x < -40) m.position.x = 40;
      if (m.position.z > 40) m.position.z = -40;
      if (m.position.z < -40) m.position.z = 40;
    }

    // debris
    const darr = debris.geometry.attributes.position.array;
    for (let i = 0; i < debrisCount; i++) {
      let x = darr[i * 3], y = darr[i * 3 + 1], z = darr[i * 3 + 2];
      x += wind.dir.x * gust * 7.5 * dt + Math.sin(elapsed * 2 + i) * dt * 1.4;
      z += wind.dir.z * gust * 7.5 * dt;
      y += Math.sin(elapsed * 3 + i * 1.7) * dt * 1.1 - 0.25 * dt;
      if (x > 42) x = -42;
      if (x < -42) x = 42;
      if (z > 42) z = -42;
      if (z < -42) z = 42;
      if (y < 0.1) y = randRange(4, 9);
      darr[i * 3] = x; darr[i * 3 + 1] = y; darr[i * 3 + 2] = z;
    }
    debris.geometry.attributes.position.needsUpdate = true;
  }

  return { update, wind };
}
