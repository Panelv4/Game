// Small geometry helpers that also register collision / occlusion volumes.
import * as THREE from 'three';

export function createBuilder(ctx) {
  const { scene } = ctx;

  function register(mesh, opts) {
    mesh.updateMatrixWorld(true);
    if (opts.collide !== false) ctx.world.colliders.push(new THREE.Box3().setFromObject(mesh));
    if (opts.occlude !== false) ctx.world.occluders.push(mesh);
  }

  // y is the BOTTOM of the box.
  function addBox(x, y, z, w, h, d, material, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y + h / 2, z);
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    (opts.parent ?? scene).add(mesh);
    register(mesh, opts);
    return mesh;
  }

  function addCylinder(x, y, z, rTop, rBot, h, material, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, opts.segments ?? 12), material);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    (opts.parent ?? scene).add(mesh);
    register(mesh, opts);
    return mesh;
  }

  // y is the surface height (plane centered at y).
  function addPlane(x, y, z, w, d, material, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
    mesh.rotation.x = opts.vertical ? 0 : -Math.PI / 2;
    if (opts.rotZ) mesh.rotation.z = opts.rotZ;
    if (opts.rotY) mesh.rotation.y = opts.rotY;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = opts.receiveShadow ?? true;
    mesh.castShadow = opts.castShadow ?? false;
    (opts.parent ?? scene).add(mesh);
    if (opts.collide) register(mesh, opts);
    return mesh;
  }

  return { addBox, addCylinder, addPlane };
}
