// Character factory: skinned GLB soldiers + animated girls (Michelle rig with
// soldier's Idle/Walk/Run clips retargeted onto her skeleton).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone, retargetClip } from 'three/addons/utils/SkeletonUtils.js';

export async function createCharacters(ctx) {
  const loader = new GLTFLoader();
  const [solGltf, micGltf] = await Promise.all([
    loader.loadAsync('models/Soldier.glb'),
    loader.loadAsync('models/Michelle.glb'),
  ]);

  function normalizeHeight(root, target) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const h = box.max.y - box.min.y || 1;
    root.scale.setScalar(target / h);
  }

  function dressMeshes(root, opts = {}) {
    root.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        // skinned meshes must never be frustum-culled by their bind-pose bounds
        o.frustumCulled = false;
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material) {
          o.material = o.material.clone();
          o.material.envMapIntensity = opts.envMapIntensity ?? 1.0;
          if (o.material.color && opts.tint != null) {
            o.material.color.lerp(new THREE.Color(opts.tint), opts.tintAmount ?? 0.5);
          }
          if (o.material.roughness !== undefined) {
            o.material.roughness = Math.min(1, (o.material.roughness ?? 0.8) * (opts.roughnessMul ?? 1));
          }
        }
      }
    });
  }

  // ---------- soldiers (agent guards) ----------
  const solSrc = solGltf.scene;
  normalizeHeight(solSrc, 1.78);

  function makeSoldier({ tint = 0x777f8c, scale = 1, tintAmount = 0.5 } = {}) {
    const root = skeletonClone(solSrc);
    dressMeshes(root, { tint, tintAmount, roughnessMul: 1.05 });
    root.scale.multiplyScalar(scale);
    const group = new THREE.Group();
    group.add(root);

    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const clip of solGltf.animations) {
      actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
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
    return { group, root, mixer, actions, play, update, kind: 'soldier' };
  }

  // ---------- girls: Michelle + retargeted soldier clips ----------
  normalizeHeight(micGltf.scene, 1.66);

  // Bake soldier clips onto the Michelle skeleton ONCE, reuse for every girl.
  const bakedClips = {};
  {
    const tmpGirl = skeletonClone(micGltf.scene);
    let skin = null;
    tmpGirl.traverse((o) => { if (o.isSkinnedMesh && !skin) skin = o; });
    for (const clip of solGltf.animations) {
      const key = clip.name.toLowerCase();
      if (key === 'tpose') continue;
      try {
        bakedClips[key] = retargetClip(skin, solSrc, clip, { hip: 'mixamorig:Hips' });
      } catch (e) {
        console.warn('retarget failed for', key, e);
        bakedClips[key] = clip; // fall back to direct playback (same rig names)
      }
    }
  }

  function makeGirl({ tint = 0x9a7f6a, scale = 1, tintAmount = 0.22 } = {}) {
    const root = skeletonClone(micGltf.scene);
    dressMeshes(root, { tint, tintAmount, roughnessMul: 1.02, envMapIntensity: 0.9 });
    root.scale.multiplyScalar(scale);
    const group = new THREE.Group();
    group.add(root);

    const mixer = new THREE.AnimationMixer(root);
    const actions = {};
    for (const [k, clip] of Object.entries(bakedClips)) {
      actions[k] = mixer.clipAction(clip);
    }
    let current = null;
    function play(name, fade = 0.28, opts = {}) {
      const a = actions[name] ?? actions.idle;
      if (!a || current === a) return;
      a.reset();
      a.enabled = true;
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.timeScale = opts.timeScale ?? 1;
      a.setEffectiveWeight(1);
      a.fadeIn(fade);
      if (current) current.fadeOut(fade);
      current = a;
    }
    function update(dt) { mixer.update(dt); }
    play('idle');
    return { group, root, mixer, actions, play, update, kind: 'girl' };
  }

  return { makeSoldier, makeGirl };
}
