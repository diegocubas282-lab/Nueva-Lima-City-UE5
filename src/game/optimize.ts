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

  const materialKey = (m: THREE.Material): string => {
    const s = m as THREE.MeshStandardMaterial;
    if (!s.isMeshStandardMaterial || keepMaterials.has(m)) return m.uuid;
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
    if (mat.transparent || (mesh.name && !/^(nuevo-edificio|nuevo-trazado-vial|empalme-asfaltado|edificio-relleno|nuevo-muro-interior)/.test(mesh.name)) || !mesh.visible || mesh.renderOrder !== 0) return;
    if (mesh.matrixWorld.determinant() < 0) return;
    const p = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
    const attrs = Object.keys(mesh.geometry.attributes).sort().join();
    const key = [
      materialKey(mat), attrs, !!mesh.geometry.index, mesh.castShadow, mesh.receiveShadow,
      Math.floor(p.x / 220), Math.floor(p.z / 220),
    ].join('#');
    const list = groups.get(key);
    if (list) list.push(mesh);
    else groups.set(key, [mesh]);
  });

  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geometries = list.map((m) => m.geometry.clone().applyMatrix4(m.matrixWorld));
    const merged = mergeGeometries(geometries, false);
    geometries.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, list[0].material);
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list[0].receiveShadow;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    list.forEach((m) => m.removeFromParent());
  }
}
