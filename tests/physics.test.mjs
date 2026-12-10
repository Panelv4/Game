// Regression tests: physics helpers (pure math, node-safe).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { groundHeightAt, resolveCircleXZ, STEP_HEIGHT, hasLineOfSight } from '../src/core/physics.js';

function box(x0, y0, z0, x1, y1, z1) {
  return new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
}

test('groundHeightAt returns the tallest surface under the point', () => {
  const colliders = [box(-1, 0, -1, 1, 0.3, 1), box(-0.5, 0, -0.5, 0.5, 2.0, 0.5)];
  const y = groundHeightAt(new THREE.Vector3(0, 5, 0), colliders, 5);
  assert.equal(y, 2.0);
});

test('groundHeightAt ignores surfaces higher than current feet', () => {
  const colliders = [box(-1, 0, -1, 1, 2.0, 1)];
  const y = groundHeightAt(new THREE.Vector3(0, 0.2, 0), colliders, 0.2);
  assert.equal(y, 0);
});

test('STEP_HEIGHT is the documented stair step', () => {
  assert.equal(STEP_HEIGHT, 0.62);
});

test('resolveCircleXZ pushes a circle out of a blocking box', () => {
  const colliders = [box(-1, -1, -1, 1, 3, 1)];
  const pos = new THREE.Vector3(1.2, 0, 0); // penetrating the east face
  resolveCircleXZ(pos, 0.5, colliders, 3);
  assert.ok(pos.x >= 1.45, `expected pushed out, got x=${pos.x}`);
});

test('resolveCircleXZ leaves free positions untouched', () => {
  const colliders = [box(-1, -1, -1, 1, 3, 1)];
  const pos = new THREE.Vector3(5, 0, 5);
  resolveCircleXZ(pos, 0.5, colliders, 3);
  assert.equal(pos.x, 5);
  assert.equal(pos.z, 5);
});

test('hasLineOfSight is blocked by an occluder between the points', () => {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.2));
  wall.position.set(0, 1, 0);
  wall.updateMatrixWorld(true);
  const from = new THREE.Vector3(0, 1, -3);
  const to = new THREE.Vector3(0, 1, 3);
  assert.equal(hasLineOfSight(from, to, [wall]), false);
});

test('hasLineOfSight passes when nothing is between', () => {
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.2));
  wall.position.set(10, 1, 0);
  wall.updateMatrixWorld(true);
  const from = new THREE.Vector3(0, 1, -3);
  const to = new THREE.Vector3(0, 1, 3);
  assert.equal(hasLineOfSight(from, to, [wall]), true);
});
