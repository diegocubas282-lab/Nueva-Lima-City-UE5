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
  const interiorCollider = { x: 8, y: 0, z: 8, w: 2, h: 3, d: 0.2, tag: 'interior_wall' };
  const colliders = [collider, interiorCollider];
  const scene = new THREE.Scene();
  const persistentDoor = new THREE.Group();
  persistentDoor.name = 'persistent-interior-door';
  scene.add(persistentDoor);
  const lods = [];
  const streamer = new CitySectorStreamer({
    scene,
    definitions: Array.from(registry.values()),
    colliders,
    lods,
    textures: { smpBuilding: new THREE.Texture(), concrete: new THREE.Texture() },
    roofMaterial: new THREE.MeshBasicMaterial({ color: 0xb8b3a8 }),
  });
  scene.userData.citySectorStreamer = streamer;
  scene.userData.getCityStreamingStats = () => streamer.getStats();
  scene.userData.updateCitySectors = (...args) => streamer.update(...args);
  scene.userData.citySectorDefinitions = Array.from(registry.values());
  scene.userData.cityLodObjects = lods;
  return { streamer, scene, lods, colliders, collider, interiorCollider, persistentDoor, recipe };
}

test('sector unload/reload preserves recipe identity and restores the same collider', () => {
  const { streamer, scene, lods, colliders, collider, interiorCollider, persistentDoor, recipe } = makeStreamer();
  const key = 'city:0:0';

  streamer.update(2, 2);
  assert.deepEqual(streamer.getLoadedSectorKeys(), [key]);
  assert.equal(lods.length, 1);
  assert.equal(streamer.getStats().totalSectors, 1);
  assert.equal(streamer.getStats().loadedSectors, 1);
  assert.equal(streamer.getStats().loadedBuildings, 1);
  assert.equal(streamer.getStats().activeBuildingColliders, 1);
  assert.ok(streamer.getStats().cachedMaterials > 0);
  assert.equal(streamer.getStats().cachedMaterials, streamer.getStats().retainedSectorMaterials);
  assert.equal(colliders.includes(collider), true);
  assert.equal(colliders.includes(interiorCollider), true);
  assert.equal(scene.getObjectByName('persistent-interior-door'), persistentDoor);
  const firstGroup = scene.getObjectByName(`city-sector:${key}`);
  assert.ok(firstGroup);
  const firstLod = firstGroup.children[0];
  assert.equal(firstLod.name, `city-building:${recipe.id}`);
  assert.deepEqual(firstLod.position.toArray(), [recipe.x, recipe.baseY, recipe.z]);

  let disposedGeometryCount = 0;
  let disposedMaterialCount = 0;
  const firstGeometries = new Set();
  const firstMaterials = new Set();
  firstGroup.traverse((object) => {
    if (object.isMesh && object.geometry) {
      if (!firstGeometries.has(object.geometry)) {
        firstGeometries.add(object.geometry);
        object.geometry.addEventListener('dispose', () => disposedGeometryCount++);
      }
    }
    if (object.isMesh) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) if (material && !firstMaterials.has(material)) {
        firstMaterials.add(material);
        material.addEventListener('dispose', () => disposedMaterialCount++);
      }
    }
  });

  streamer.update(900, 900);
  assert.deepEqual(streamer.getLoadedSectorKeys(), []);
  assert.equal(lods.length, 0);
  assert.equal(colliders.includes(collider), false);
  assert.equal(colliders.includes(interiorCollider), true);
  assert.equal(scene.getObjectByName('persistent-interior-door'), persistentDoor);
  assert.equal(scene.getObjectByName(`city-sector:${key}`), undefined);
  assert.equal(disposedGeometryCount, firstGeometries.size);
  assert.equal(disposedMaterialCount, firstMaterials.size - 1); // El material de techo pertenece al mundo, no al sector.
  assert.equal(streamer.getStats().cachedMaterials, 0);
  assert.equal(streamer.getStats().retainedSectorMaterials, 0);

  streamer.update(2, 2);
  assert.deepEqual(streamer.getLoadedSectorKeys(), [key]);
  assert.equal(lods.length, 1);
  assert.equal(colliders.includes(collider), true);
  assert.equal(colliders.filter((item) => item === collider).length, 1);
  assert.equal(colliders.includes(interiorCollider), true);
  assert.equal(scene.getObjectByName('persistent-interior-door'), persistentDoor);
  const rebuilt = scene.getObjectByName(`city-sector:${key}`);
  assert.ok(rebuilt);
  assert.equal(rebuilt.children[0].name, `city-building:${recipe.id}`);
  assert.deepEqual(rebuilt.children[0].position.toArray(), [recipe.x, recipe.baseY, recipe.z]);

  streamer.dispose();
  assert.equal(scene.userData.citySectorStreamer, undefined);
  assert.equal(scene.userData.getCityStreamingStats, undefined);
  assert.equal(scene.userData.updateCitySectors, undefined);
  assert.equal(scene.userData.citySectorDefinitions, undefined);
  assert.equal(scene.userData.cityLodObjects, undefined);
  assert.equal(streamer.getStats().totalSectors, 0);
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


test('preloads a sector ahead in the direction of travel', () => {
  const registry = new Map();
  registerCityBuilding(registry, {
    id: 'fixed:far-ahead', kind: 'fixed', x: 400, z: 2,
    width: 12, depth: 10, height: 18, baseY: 0,
    style: 'smp', color: 0xc7b79b, seed: 72,
  });
  const colliders = [{ x: 400, y: 0, z: 2, w: 12, h: 18, d: 10, tag: 'new_building' }];
  const scene = new THREE.Scene();
  const streamer = new CitySectorStreamer({
    scene, definitions: Array.from(registry.values()), colliders, lods: [],
    textures: { smpBuilding: new THREE.Texture() },
    roofMaterial: new THREE.MeshBasicMaterial({ color: 0xb8b3a8 }),
  });

  streamer.update(2, 2);
  assert.deepEqual(streamer.getLoadedSectorKeys(), []);
  streamer.update(50, 2);
  assert.deepEqual(streamer.getLoadedSectorKeys(), ['city:3:0']);
  assert.ok(scene.getObjectByName('city-sector:city:3:0'));
  streamer.dispose();
});


test('shared materials survive one sector unloading and dispose after the last reference', () => {
  const registry = new Map();
  const base = { kind: 'filler', z: 2, width: 12, depth: 10, height: 9, baseY: 0, style: 'smp', color: 0xc7b79b, seed: 90 };
  registerCityBuilding(registry, { ...base, id: 'filler:left', x: 2 });
  registerCityBuilding(registry, { ...base, id: 'filler:right', x: 130 });
  const colliders = [
    { x: 2, y: 4.5, z: 2, w: 12, h: 9, d: 10, tag: 'new_residential_building' },
    { x: 130, y: 4.5, z: 2, w: 12, h: 9, d: 10, tag: 'new_residential_building' },
  ];
  const scene = new THREE.Scene();
  const streamer = new CitySectorStreamer({ scene, definitions: Array.from(registry.values()), colliders, lods: [], textures: { smpBuilding: new THREE.Texture() }, roofMaterial: new THREE.MeshBasicMaterial({ color: 0xb8b3a8 }) });
  const leftKey = 'city:0:0';
  const rightKey = 'city:1:0';
  streamer.pinSector(leftKey);
  streamer.update(100, 2);
  assert.deepEqual(streamer.getLoadedSectorKeys(), [leftKey, rightKey]);
  const left = scene.getObjectByName('city-sector:' + leftKey);
  const right = scene.getObjectByName('city-sector:' + rightKey);
  const leftHigh = left.children[0].children[0].children[0].material;
  const rightHigh = right.children[0].children[0].children[0].material;
  assert.equal(leftHigh, rightHigh);
  let disposed = 0;
  leftHigh.addEventListener('dispose', () => disposed++);
  streamer.update(900, 900);
  assert.deepEqual(streamer.getLoadedSectorKeys(), [leftKey]);
  assert.equal(disposed, 0);
  assert.equal(colliders.includes(colliders[0]), true);
  assert.equal(colliders.includes(colliders[1]), false);
  streamer.unpinSector(leftKey);
  streamer.update(900, 900);
  assert.deepEqual(streamer.getLoadedSectorKeys(), []);
  assert.equal(disposed, 1);
  assert.equal(streamer.getStats().cachedMaterials, 0);
  assert.equal(colliders.includes(colliders[0]), false);
  streamer.dispose();
});
