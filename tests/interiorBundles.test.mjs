import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { InteriorBundleRegistry } from '../src/game/interiorBundles.ts';

test('interior bundles unload geometry and colliders, then reload once near the player', () => {
  const scene = new THREE.Scene();
  const colliders = [];
  const registry = new InteriorBundleRegistry(scene, colliders, 20, 30);
  const root = new THREE.Group();
  const geometry = new THREE.BoxGeometry(2, 2, 2);
  const material = new THREE.MeshBasicMaterial();
  root.add(new THREE.Mesh(geometry, material));
  const collider = { x: 0, y: 0, z: 0, w: 2, h: 2, d: 2, tag: 'venue_a_wall' };
  scene.add(root);
  colliders.push(collider);
  registry.register({ id: 'venue_a', name: 'Venue A', root, bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 }, colliders: [collider] });
  let geometryDisposed = 0;
  geometry.addEventListener('dispose', () => geometryDisposed++);

  registry.initialize(0, 0);
  assert.equal(scene.children.includes(root), true);
  assert.equal(colliders.includes(collider), true);
  assert.equal(registry.getStats().loadedBundles, 1);

  registry.update(100, 100);
  assert.equal(scene.children.includes(root), false);
  assert.equal(colliders.includes(collider), false);
  assert.equal(geometryDisposed, 1);
  assert.equal(registry.getStats().unloadedBundles, 1);

  registry.update(100, 100, 'venue_a');
  assert.equal(scene.children.includes(root), true);
  assert.equal(colliders.filter((item) => item === collider).length, 1);

  registry.update(100, 100);
  assert.equal(scene.children.includes(root), false);
  registry.update(0, 0);
  assert.equal(scene.children.includes(root), true);
  assert.equal(colliders.filter((item) => item === collider).length, 1);
});