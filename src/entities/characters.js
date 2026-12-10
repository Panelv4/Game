// Character factory: skinned GLB soldiers (guard/agent) + procedural girl figures.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { fabricTexture } from '../world/textures.js';
import { randRange } from '../core/utils.js';

export async function createCharacters(ctx) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync('models/Soldier.glb');

  // normalise the source to ~1.78 m tall
  const tmpBox = new THREE.Box3().setFromObject(gltf.scene);
  const srcHeight = tmpBox.max.y - tmpBox.min.y;
  const baseScale = 1.78 / srcHeight;

  function makeSoldier({ tint = 0x777f8c, scale = 1 } = {}) {
    const root = skeletonClone(gltf.scene);
    root.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = true;
        if (o.material) {
          o.material = o.material.clone();
          if (o.material.color) o.material.color.lerp(new THREE.Color(tint), 0.55);
          o.material.roughness = 0.85;
          o.material.metalness = 0.12;
        }
      }
    });
    root.scale.setScalar(baseScale * scale);
    const group = new THREE.Group();
    group.add(root);

    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of gltf.animations) {
      const a = mixer.clipAction(clip);
      actions[clip.name.toLowerCase()] = a;
    }
    let current = null;
    function play(name, fade = 0.22, opts = {}) {
      const a = actions[name];
      if (!a || current === a) return;
      a.reset();
      a.enabled = true;
      if (opts.once) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      } else {
        a.setLoop(THREE.LoopRepeat, Infinity);
      }
      a.timeScale = opts.timeScale ?? 1;
      a.setEffectiveWeight(1);
      a.fadeIn(fade);
      if (current) current.fadeOut(fade);
      current = a;
    }
    function update(dt) { mixer.update(dt); }
    return { group, root, mixer, actions, play, update, current: () => current };
  }

  // ---- procedural girl figure: seated blanket mound -> standing blanket-wrapped survivor ----
  function makeGirl({ blanket = 0x7a4a44, hair = 0x1a1210, skin = 0xc79a74, scale = 1 } = {}) {
    const g = new THREE.Group();
    const fabricMat = new THREE.MeshStandardMaterial({ map: fabricTexture('#ffffff'), color: blanket, roughness: 0.96 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.9 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x272c35, roughness: 0.9 });

    // seated bundle
    const bundle = new THREE.Group();
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), fabricMat);
    mound.scale.set(1, 0.68, 1.18);
    mound.position.y = 0.36;
    mound.castShadow = true; mound.receiveShadow = true;
    bundle.add(mound);
    const knees = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), fabricMat);
    knees.scale.set(1, 0.72, 1.1);
    knees.position.set(0, 0.42, 0.3);
    bundle.add(knees);
    const shoulder = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.2, 6, 12), fabricMat);
    shoulder.position.y = 0.78;
    shoulder.castShadow = true;
    bundle.add(shoulder);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), skinMat);
    head.position.y = 1.07;
    head.castShadow = true;
    bundle.add(head);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.166, 16, 12), hairMat);
    hairCap.scale.set(1, 1.06, 1.05);
    hairCap.position.set(0, 1.1, -0.012);
    bundle.add(hairCap);
    const hairBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.22, 4, 8), hairMat);
    hairBack.position.set(0, 0.92, -0.14);
    bundle.add(hairBack);
    g.add(bundle);

    // standing figure (blanket wrapped)
    const stand = new THREE.Group();
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.42, 4, 8), legMat);
    legs.position.set(0, 0.38, 0);
    legs.castShadow = true;
    stand.add(legs);
    const cape = new THREE.Mesh(new THREE.CapsuleGeometry(0.225, 0.52, 8, 14), fabricMat);
    cape.position.y = 1.02;
    cape.scale.set(1.12, 1, 1.05);
    cape.castShadow = true;
    stand.add(cape);
    const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 12), skinMat);
    sHead.position.y = 1.56;
    sHead.castShadow = true;
    stand.add(sHead);
    const sHair = new THREE.Mesh(new THREE.SphereGeometry(0.166, 16, 12), hairMat);
    sHair.scale.set(1, 1.06, 1.05);
    sHair.position.set(0, 1.59, -0.012);
    stand.add(sHair);
    const sHairBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.3, 4, 8), hairMat);
    sHairBack.position.set(0, 1.36, -0.15);
    stand.add(sHairBack);
    stand.visible = false;
    g.add(stand);

    g.scale.setScalar(scale);
    const state = { mode: 'seated', phase: Math.random() * 10, panic: 0 };

    function setMode(mode) {
      state.mode = mode;
      bundle.visible = mode === 'seated';
      stand.visible = mode === 'standing';
    }
    function update(dt, t, moving = false) {
      state.phase += dt * (moving ? 7.4 : 1.15);
      const breathe = Math.sin(state.phase) * (moving ? 0.022 : 0.012);
      if (state.mode === 'seated') {
        shoulder.scale.y = 1 + breathe * 1.6;
        head.position.y = 1.07 + breathe * 0.5;
      } else {
        cape.scale.y = 1 + breathe * 1.2;
        sHead.position.y = 1.56 + breathe * 0.6 + (moving ? Math.abs(Math.sin(state.phase * 0.5)) * 0.03 : 0);
        stand.rotation.z = moving ? Math.sin(state.phase * 0.5) * 0.035 : 0;
      }
    }
    return { group: g, setMode, update, state };
  }

  return { makeSoldier, makeGirl };
}
