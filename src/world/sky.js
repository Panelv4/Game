// Night sky: cloud shader dome, moon + halo, stars, PMREM reflections, lightning.
import * as THREE from 'three';
import { randRange } from '../core/utils.js';
import { radialGlowTexture } from './textures.js';

export function createSky(ctx) {
  const { scene, renderer } = ctx;

  const skyUniforms = {
    topColor: { value: new THREE.Color(0x040810) },
    bottomColor: { value: new THREE.Color(0x182436) },
    flash: { value: 0.0 },
    time: { value: 0.0 },
    moonDir: { value: new THREE.Vector3(-0.55, 0.72, -0.42).normalize() },
  };

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(430, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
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
        uniform float time;
        uniform vec3 moonDir;
        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                     mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.55;
          for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p = p * 2.03 + vec2(11.7, 4.3);
            a *= 0.52;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;
          float t = smoothstep(-0.08, 0.55, h);
          vec3 col = mix(bottomColor, topColor, t);

          // cloud layer projected onto a plane above
          float horizon = max(h, 0.02);
          vec2 uv = dir.xz / (horizon + 0.18);
          float cl = fbm(uv * 1.15 + vec2(time * 0.012, time * 0.006));
          float clouds = smoothstep(0.42, 0.85, cl) * smoothstep(0.0, 0.14, h);
          float moonLight = pow(max(dot(dir, moonDir), 0.0), 2.0);
          vec3 cloudCol = mix(vec3(0.045, 0.058, 0.095), vec3(0.16, 0.20, 0.30), moonLight);
          cloudCol += vec3(0.55, 0.62, 0.85) * flash * (0.35 + 0.65 * smoothstep(0.3, 0.9, cl));
          col = mix(col, cloudCol, clouds * 0.92);

          col += vec3(0.62, 0.7, 1.0) * flash * (0.3 + 0.7 * t);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  scene.add(sky);

  // stars
  const starGeo = new THREE.BufferGeometry();
  const N = 900;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(randRange(0.05, 1));
    const r = 400;
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi) * 0.9 + 30;
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xa8bcee, size: 1.5, sizeAttenuation: true, transparent: true,
    opacity: 0.85, depthWrite: false, fog: false,
  }));
  scene.add(stars);

  // moon + halo
  const moonDir = skyUniforms.moonDir.value.clone();
  const moonPos = moonDir.clone().multiplyScalar(380);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialGlowTexture('rgba(240,246,255,1)', 'rgba(170,200,255,0)'),
    color: 0xe8f0ff, transparent: true, opacity: 1, depthWrite: false, fog: false,
  }));
  moon.position.copy(moonPos);
  moon.scale.setScalar(52);
  scene.add(moon);

  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialGlowTexture('rgba(130,170,255,0.4)', 'rgba(80,120,255,0)'),
    transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  moonGlow.position.copy(moonPos);
  moonGlow.scale.setScalar(170);
  scene.add(moonGlow);

  // ---- lights ----
  const hemi = new THREE.HemisphereLight(0x2a4776, 0x070a10, 0.5);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0x101c34, 0.22);
  scene.add(ambient);

  const moonLight = new THREE.DirectionalLight(0xb8ccff, 1.35);
  moonLight.position.copy(moonDir.clone().multiplyScalar(95));
  moonLight.castShadow = true;
  const q = ctx.settings.quality;
  const shadowRes = q === 'high' ? 2048 : q === 'medium' ? 1536 : 1024;
  moonLight.shadow.mapSize.set(shadowRes, shadowRes);
  const cam = moonLight.shadow.camera;
  cam.left = -34; cam.right = 34; cam.top = 34; cam.bottom = -34;
  cam.near = 30; cam.far = 220;
  moonLight.shadow.bias = -0.0008;
  moonLight.shadow.normalBias = 0.035;
  scene.add(moonLight);
  scene.add(moonLight.target);

  // ---- environment reflections (PMREM from the sky itself) ----
  function buildEnvironment() {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const rt = pmrem.fromScene(scene, 0.06, 1, 900);
      scene.environment = rt.texture;
      scene.environmentIntensity = 0.85;
      pmrem.dispose();
    } catch (e) {
      console.warn('PMREM environment failed', e);
    }
  }

  // ---- lightning ----
  let nextStrike = randRange(14, 30);
  let flashLevel = 0;
  let flickerSeq = null;

  function strike() {
    flickerSeq = [
      { t: 0.0, v: 1.0 }, { t: 0.07, v: 0.15 }, { t: 0.13, v: 0.85 },
      { t: 0.22, v: 0.1 }, { t: 0.3, v: 0.55 }, { t: 0.55, v: 0.0 },
    ];
    flickerSeq._t = 0;
    ctx.events.emit('lightning', {});
    const strength = randRange(0.7, 1.35);
    const delay = randRange(0.6, 2.6);
    setTimeout(() => {
      ctx.audio.play('thunder', { volume: 0.45 + 0.5 * strength, rate: randRange(0.82, 1.05), maxDist: 1000 });
      ctx.events.emit('shake', { strength: 0.28 * strength });
    }, delay * 1000);
  }

  function update(dt, elapsed) {
    skyUniforms.time.value = elapsed;
    if (flickerSeq) {
      flickerSeq._t += dt;
      const t = flickerSeq._t;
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

    skyUniforms.flash.value = flashLevel * 0.9;
    hemi.intensity = 1.35 + flashLevel * 1.8;
    ambient.intensity = 0.7 + flashLevel * 1.3;
    moonLight.intensity = 3.4 + flashLevel * 3.2;
    stars.material.opacity = 0.85 - flashLevel * 0.65;

    nextStrike -= dt;
    if (nextStrike <= 0) {
      strike();
      nextStrike = randRange(18, 42);
    }
    moonGlow.material.opacity = 0.5 + 0.15 * Math.sin(elapsed * 0.11);
  }

  return { update, strike, buildEnvironment, moonLight, hemi, ambient, moonDir, skyUniforms };
}
