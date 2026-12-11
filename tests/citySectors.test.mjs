import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CitySectorStreamer, registerCityBuilding } from '../src/game/citySectors.ts';

function makeStreamer() {
  const registry = new Map();
  const recipe = Object.freeze({
    id: 'fixed:roundtrip-1', kind: 'fixed', x: 2, z: 2,
    width: 12, depth: 10, height: 18, baseY: 0,
    style: 'smp', color: 0xc7b79b, seed: 71,
  });
  registerCityBuilding(registry, recipe);
  const collider = { x: 2, y: 0, z: 2, w: 12, h: 18, d: 10, tag: 'new_building' };
  const colliders = [collider];
  const scene = new THREE.Scene();
  const lods = [];
  const streamer = new CitySectorStreamer({
    scene,
    definitions: Array.from(registry.values()),
    colliders,
    lods,
    textures: {},
    roofMaterial: new THREE.MeshBasicMaterial({ color: 0xb8b3a8 }),
  });
  return { streamer, scene, lods, colliders, collider, recipe };
}

test('sector unload/reload preserves recipe identity and restores the same collider', () => {
  const { streamer, scene, lods, colliders, collider, recipe } = makeStreamer();
  const key = 'city:0:0';

  streamer.update(2, 2);
  assert.deepEqual(streamer.getLoadedSectorKeys(), [key]);
  assert.equal(lods.length, 1);
  assert.equal(colliders[0], collider);
  const firstGroup = scene.getObjectByName(`city-sector:${key}`);
  assert.ok(firstGroup);
  const firstLod = firstGroup.children[0];
  assert.equal(firstLod.name, `city-building:${recipe.id}`);
  assert.deepEqual(firstLod.position.toArray(), [recipe.x, recipe.baseY, recipe.z]);

  let disposedGeometryCount = 0;
  const firstGeometries = new Set();
  firstGroup.traverse((object) => {
    if (object.isMesh && object.geometry) {
      firstGeometries.add(object.geometry);
      object.geometry.addEventListener('dispose', () => disposedGeometryCount++);
    }
  });

  streamer.update(900, 900);
  assert.deepEqual(streamer.getLoadedSectorKeys(), []);
  assert.equal(lods.length, 0);
  assert.equal(colliders.includes(collider), false);
  assert.equal(scene.getObjectByName(`city-sector:${key}`), undefined);
  assert.equal(disposedGeometryCount, firstGeometries.size);

  streamer.update(2, 2);
  assert.deepEqual(streamer.getLoadedSectorKeys(), [key]);
  assert.equal(lods.length, 1);
  assert.equal(colliders.includes(collider), true);
  assert.equal(colliders.filter((item) => item === collider).length, 1);
  const rebuilt = scene.getObjectByName(`city-sector:${key}`);
  assert.ok(rebuilt);
  assert.equal(rebuilt.children[0].name, `city-building:${recipe.id}`);
  assert.deepEqual(rebuilt.children[0].position.toArray(), [recipe.x, recipe.baseY, recipe.z]);

  streamer.dispose();
});

test('pinned sectors stay loaded until explicitly unpinned', () => {
  const { streamer, colliders, collider } = makeStreamer();
  const key = 'city:0:0';
  streamer.pinSector(key);
  streamer.update(900, 900);
  assert.deepEqual(streamer.getLoadedSectorKeys(), [key]);
  assert.deepEqual(streamer.getPinnedSectorKeys(), [key]);
  assert.equal(colliders.includes(collider), true);

  streamer.unpinSector(key);
  streamer.update(900, 900);
  assert.deepEqual(streamer.getLoadedSectorKeys(), []);
  assert.equal(colliders.includes(collider), false);
  streamer.dispose();
});
