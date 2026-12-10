// Night sky dome, moon, stars, moonlight + lightning strikes with thunder.
import * as THREE from 'three';
import { randRange, clamp } from '../core/utils.js';
import { radialGlowTexture } from './textures.js';

export function createSky(ctx) {
  const { scene } = ctx;

  // ----- sky dome -----
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x050a18) },
    bottomColor: { value: new THREE.Color(0x141f36) },
    flash: { value: 0.0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(430, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float flash;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = smoothstep(-0.08, 0.55, h);
          vec3 col = mix(bottomColor, topColor, t);
          col += vec3(0.62, 0.7, 1.0) * flash * (0.35 + 0.65 * t);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(sky);

  // ----- stars -----
  const starGeo = new THREE.BufferGeometry();
  const N = 700;
  const pos = new Float32Array(N * 3);
  const sizes = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(randRange(0.05, 1));
    const r = 400;
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi) * 0.9 + 30;
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    sizes[i] = randRange(0.6, 2.2);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0x9db4e8, size: 1.6, sizeAttenuation: true, transparent: true, opacity: 0.8, depthWrite: false, fog: false,
  }));
  scene.add(stars);

  // ----- moon -----
  const moonDir = new THREE.Vector3(-0.55, 0.72, -0.42).normalize();
  const moonPos = moonDir.clone().multiplyScalar(380);
  const moonTex = radialGlowTexture('rgba(235,242,255,1)', 'rgba(160,190,255,0)');
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({
    map: moonTex, color: 0xdfe8ff, transparent: true, opacity: 0.95, depthWrite: false, fog: false,
  }));
  moon.position.copy(moonPos);
  moon.scale.setScalar(46);
  scene.add(moon);

  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialGlowTexture('rgba(120,160,255,0.35)', 'rgba(80,120,255,0)'),
    transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  moonGlow.position.copy(moonPos);
  moonGlow.scale.setScalar(150);
  scene.add(moonGlow);

  // ----- lights -----
  const hemi = new THREE.HemisphereLight(0x24406e, 0x05070a, 0.55);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(0x0c1830, 0.32);
  scene.add(ambient);

  const moonLight = new THREE.DirectionalLight(0xa8c4ff, 0.85);
  moonLight.position.copy(moonDir.clone().multiplyScalar(90));
  moonLight.castShadow = true;
  const q = ctx.settings.quality;
  moonLight.shadow.mapSize.set(q === 'high' ? 2048 : q === 'medium' ? 1536 : 1024, q === 'high' ? 2048 : q === 'medium' ? 1536 : 1024);
  const cam = moonLight.shadow.camera;
  cam.left = -48; cam.right = 48; cam.top = 48; cam.bottom = -48;
  cam.near = 10; cam.far = 220;
  moonLight.shadow.bias = -0.0009;
  moonLight.shadow.normalBias = 0.025;
  scene.add(moonLight);
  scene.add(moonLight.target);

  // ----- lightning -----
  let nextStrike = randRange(16, 34);
  let flashLevel = 0;
  let flickerSeq = null;

  function strike() {
    // multi-flicker flash
    flickerSeq = [
      { t: 0.0, v: 1.0 }, { t: 0.07, v: 0.15 }, { t: 0.13, v: 0.85 },
      { t: 0.22, v: 0.1 }, { t: 0.3, v: 0.55 }, { t: 0.55, v: 0.0 },
    ];
    ctx.events.emit('lightning', {});
    const strength = randRange(0.7, 1.35);
    // thunder rolls in after a delay based on "distance"
    const delay = randRange(0.6, 2.6);
    setTimeout(() => {
      ctx.audio.play('thunder', { volume: 0.45 + 0.5 * strength, rate: randRange(0.82, 1.05), maxDist: 1000 });
      ctx.events.emit('shake', { strength: 0.25 * strength });
    }, delay * 1000);
  }

  function update(dt, elapsed) {
    // flicker curve
    if (flickerSeq) {
      const t = flickerSeq._t != null ? (flickerSeq._t += dt) : (flickerSeq._t = dt);
      let v = 0;
      for (let i = 0; i < flickerSeq.length; i++) {
        const a = flickerSeq[i];
        const b = flickerSeq[i + 1];
        if (t >= a.t && (!b || t < b.t)) {
          const k = b ? (t - a.t) / (b.t - a.t) : 1;
          v = a.v + ((b ? b.v : 0) - a.v) * k;
          break;
        }
      }
      flashLevel = v;
      if (t > flickerSeq[flickerSeq.length - 1].t + 0.05) flickerSeq = null;
    } else {
      flashLevel = Math.max(0, flashLevel - dt * 2.2);
    }

    skyUniforms.flash.value = flashLevel * 0.85;
    hemi.intensity = 0.55 + flashLevel * 1.6;
    ambient.intensity = 0.32 + flashLevel * 1.15;
    moonLight.intensity = 0.85 + flashLevel * 2.2;
    stars.material.opacity = 0.8 - flashLevel * 0.6;

    // schedule the next strike
    nextStrike -= dt;
    if (nextStrike <= 0) {
      strike();
      nextStrike = randRange(18, 42);
    }
    // clouds drift over the moon slightly
    moonGlow.material.opacity = 0.45 + 0.14 * Math.sin(elapsed * 0.11);
  }

  return { update, strike, moonLight, hemi, ambient, moonDir, skyUniforms };
}
