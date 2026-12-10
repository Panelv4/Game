// Character physics: circle-vs-AABB collision with step-up (stairs), ground height, LOS.
import * as THREE from 'three';

const tmp = new THREE.Vector3();

// Walkable step height — anything at most this far above the feet is climbed, not collided.
export const STEP_HEIGHT = 0.62;

export function resolveCircleXZ(pos, radius, colliders, height = 1.8, stepHeight = STEP_HEIGHT) {
  for (const box of colliders) {
    // vertical overlap test (skip anything the character can step onto or pass under)
    if (pos.y + height < box.min.y + 0.05 || pos.y > box.max.y - 0.05) continue;
    // walkable step: a low block whose top is near foot level becomes ground, not a wall
    const above = box.max.y - pos.y;
    if (above > 0.02 && above <= stepHeight) continue;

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

// Highest walkable surface under the character's XZ position (stairs, floors, terrain = 0).
export function groundHeightAt(pos, colliders, currentY = 0, stepHeight = STEP_HEIGHT) {
  let best = 0;
  for (const box of colliders) {
    const above = box.max.y - currentY;
    if (above > stepHeight + 0.05) continue; // can't reach this surface from here
    if (box.max.y <= best) continue;
    if (pos.x >= box.min.x - 0.12 && pos.x <= box.max.x + 0.12 &&
        pos.z >= box.min.z - 0.12 && pos.z <= box.max.z + 0.12) {
      best = box.max.y;
    }
  }
  return best;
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
