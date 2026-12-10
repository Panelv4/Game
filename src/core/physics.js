// Minimal circle-vs-AABB collision for characters moving through the world.
import * as THREE from 'three';

const tmp = new THREE.Vector3();

export function resolveCircleXZ(pos, radius, colliders, height = 1.8) {
  for (const box of colliders) {
    // vertical overlap test (skip anything the character can step over / duck under)
    if (pos.y + height < box.min.y + 0.05 || pos.y > box.max.y - 0.05) continue;

    // closest point on the box to the character's XZ circle
    const cx = Math.max(box.min.x, Math.min(pos.x, box.max.x));
    const cz = Math.max(box.min.z, Math.min(pos.z, box.max.z));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;

    if (d2 > radius * radius) continue;

    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      const push = (radius - d) / d;
      pos.x += dx * push;
      pos.z += dz * push;
    } else {
      // center is inside the box: push out along the shallowest axis
      const toMinX = pos.x - box.min.x + radius;
      const toMaxX = box.max.x - pos.x + radius;
      const toMinZ = pos.z - box.min.z + radius;
      const toMaxZ = box.max.z - pos.z + radius;
      const m = Math.min(toMinX, toMaxX, toMinZ, toMaxZ);
      if (m === toMinX) pos.x = box.min.x - radius;
      else if (m === toMaxX) pos.x = box.max.x + radius;
      else if (m === toMinZ) pos.z = box.min.z - radius;
      else pos.z = box.max.z + radius;
    }
  }
  return pos;
}

// Line of sight: is `to` visible from `from` (blocked by occluder meshes)?
const ray = new THREE.Raycaster();
ray.far = 120;

export function hasLineOfSight(from, to, occluders) {
  tmp.copy(to).sub(from);
  const dist = tmp.length();
  if (dist < 0.05) return true;
  tmp.divideScalar(dist);
  ray.set(from, tmp);
  ray.far = dist - 0.15;
  const hits = ray.intersectObjects(occluders, false);
  return hits.length === 0;
}
