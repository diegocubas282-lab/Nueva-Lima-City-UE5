import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Une las mallas fijas del mundo que comparten material (por zonas, para que
 * el descarte fuera de cámara siga funcionando). Reduce las llamadas de dibujo.
 * Lo que el juego mueve, oculta o recolorea (referenciado en `handles`) no se toca.
 */
export function mergeStaticMeshes(scene: THREE.Scene, handles: object) {
  const keepObjects = new Set<THREE.Object3D>();
  const keepMaterials = new Set<THREE.Material>();
  const visit = (value: unknown, seen: Set<unknown>) => {
    if (!value || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    if (value instanceof THREE.Object3D) {
      value.traverse((o) => keepObjects.add(o));
    } else if (value instanceof THREE.Material) {
      keepMaterials.add(value);
    } else {
      Object.values(value).forEach((v) => visit(v, seen));
    }
  };
  visit(handles, new Set());

  // Materiales lisos (sin texturas, sin emisión): el color se hornea en colores de vértice
  // y comparten un único material, así mallas de distinto color también se fusionan.
  const bakeable = (m: THREE.Material): m is THREE.MeshStandardMaterial => {
    const s = m as THREE.MeshStandardMaterial;
    return !!s.isMeshStandardMaterial && !keepMaterials.has(m) && !s.map && !s.normalMap && !s.roughnessMap &&
      !s.metalnessMap && !s.emissiveMap && !s.alphaMap && !s.aoMap && !s.envMap && s.emissive.getHex() === 0 &&
      !s.transparent && s.opacity === 1 && !s.wireframe && !s.flatShading;
  };
  const bakedMaterials = new Map<string, THREE.MeshStandardMaterial>();
  const bakedKey = (s: THREE.MeshStandardMaterial) =>
    ['baked', s.roughness, s.metalness, s.side, s.polygonOffset, s.polygonOffsetFactor, s.polygonOffsetUnits, s.depthWrite, s.depthTest].join('|');
  const materialKey = (m: THREE.Material): string => {
    const s = m as THREE.MeshStandardMaterial;
    if (!s.isMeshStandardMaterial || keepMaterials.has(m)) return m.uuid;
    if (bakeable(m)) return bakedKey(s);
    return [
      s.color.getHex(), s.emissive.getHex(), s.emissiveIntensity, s.roughness, s.metalness, s.side,
      s.map?.uuid, s.normalMap?.uuid, s.roughnessMap?.uuid, s.emissiveMap?.uuid,
      s.normalScale.x, s.flatShading, s.polygonOffset, s.polygonOffsetFactor, s.vertexColors,
    ].join('|');
  };

  scene.updateMatrixWorld(true);
  const groups = new Map<string, THREE.Mesh[]>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    const mat = mesh.material;
    if (keepObjects.has(mesh) || mesh.children.length || Array.isArray(mat)) return;
    if (mat.transparent || (mesh.name && !/^(nuevo-edificio|nuevo-trazado-vial|empalme-asfaltado|edificio-relleno|nuevo-muro-interior|acantilado-costa-verde-colisionable|contenedor-patio-portuario|metro-l3-anden-transitable)/.test(mesh.name)) || !mesh.visible || mesh.renderOrder !== 0) return;
    if (mesh.matrixWorld.determinant() < 0) return;
    const p = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
    const attrs = Object.keys(mesh.geometry.attributes).filter((k) => !(bakeable(mat) && k === 'color')).sort().join();
    const key = [
      materialKey(mat), attrs, !!mesh.geometry.index, mesh.castShadow, mesh.receiveShadow,
      Math.floor(p.x / 180), Math.floor(p.z / 180),
    ].join('#');
    const list = groups.get(key);
    if (list) list.push(mesh);
    else groups.set(key, [mesh]);
  });

  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const first = list[0].material as THREE.Material;
    const bake = bakeable(first);
    const geometries = list.map((m) => {
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
      if (bake) {
        const mat = m.material as THREE.MeshStandardMaterial;
        const n = g.attributes.position.count;
        const arr = new Float32Array(n * 3);
        const old = g.attributes.color;
        for (let i = 0; i < n; i++) {
          const k = old && mat.vertexColors ? old.getX(i) : 1;
          const k2 = old && mat.vertexColors ? old.getY(i) : 1;
          const k3 = old && mat.vertexColors ? old.getZ(i) : 1;
          arr[i * 3] = mat.color.r * k; arr[i * 3 + 1] = mat.color.g * k2; arr[i * 3 + 2] = mat.color.b * k3;
        }
        g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      }
      return g;
    });
    const merged = mergeGeometries(geometries, false);
    geometries.forEach((g) => g.dispose());
    if (!merged) continue;
    let material: THREE.Material = first;
    if (bake) {
      const key = bakedKey(first as THREE.MeshStandardMaterial);
      let shared = bakedMaterials.get(key);
      if (!shared) {
        shared = (first as THREE.MeshStandardMaterial).clone();
        shared.color.setRGB(1, 1, 1);
        shared.vertexColors = true;
        bakedMaterials.set(key, shared);
      }
      material = shared;
    }
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list[0].receiveShadow;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    list.forEach((m) => m.removeFromParent());
  }
}
