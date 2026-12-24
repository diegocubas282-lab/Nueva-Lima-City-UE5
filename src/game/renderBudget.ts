import * as THREE from 'three';

/**
 * Presupuesto de dibujado: reduce llamadas de dibujo y luces sin cambiar lo que se ve de cerca.
 *  - LightPool: en vez de ~30 PointLight activas a la vez, solo las N más relevantes iluminan
 *    (el número de luces del shader es constante, así que no hay recompilaciones).
 *  - applyDetailLod: lejos de la cámara se ocultan las piezas diminutas de autos y personas.
 */

interface Source { light: THREE.PointLight; host: THREE.Object3D; }

export class LightPool {
  private pool: THREE.PointLight[] = [];
  private sources = new Map<THREE.PointLight, Source>();
  private scanTimer = 0;
  private assignTimer = 0;
  private readonly poolSet = new Set<THREE.Object3D>();
  private readonly tmp = new THREE.Vector3();

  constructor(private scene: THREE.Scene, size: number) {
    for (let i = 0; i < size; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 30, 2);
      l.position.set(0, -500, 0);
      scene.add(l);
      this.pool.push(l);
      this.poolSet.add(l);
    }
  }

  private scan() {
    const found: THREE.PointLight[] = [];
    this.scene.traverse((o) => {
      if ((o as THREE.PointLight).isPointLight && !this.poolSet.has(o) && !this.sources.has(o as THREE.PointLight)) found.push(o as THREE.PointLight);
    });
    for (const light of found) {
      const host = light.parent;
      if (!host) continue;
      host.remove(light);
      this.sources.set(light, { light, host });
    }
  }

  update(dt: number, px: number, py: number, pz: number) {
    this.scanTimer -= dt;
    if (this.scanTimer <= 0) { this.scanTimer = 1.2; this.scan(); }
    this.assignTimer -= dt;
    if (this.assignTimer > 0) return;
    this.assignTimer = 0.2;
    const ranked: Array<{ s: Source; score: number; x: number; y: number; z: number }> = [];
    for (const s of this.sources.values()) {
      const l = s.light;
      if (l.intensity < 0.02) continue;
      this.tmp.copy(l.position);
      s.host.localToWorld(this.tmp);
      const range = l.distance > 0 ? l.distance : 60;
      const d = Math.hypot(this.tmp.x - px, this.tmp.y - py, this.tmp.z - pz);
      if (d > range + 50) continue;
      ranked.push({ s, score: d - range * 0.6, x: this.tmp.x, y: this.tmp.y, z: this.tmp.z });
    }
    ranked.sort((a, b) => a.score - b.score);
    this.pool.forEach((p, i) => {
      const r = ranked[i];
      if (!r) { p.intensity = 0; return; }
      const l = r.s.light;
      p.color.copy(l.color); p.intensity = l.intensity; p.distance = l.distance; p.decay = l.decay;
      p.position.set(r.x, r.y, r.z);
    });
  }
}

const detailCache = new WeakMap<THREE.Object3D, { parts: THREE.Mesh[]; hidden: boolean }>();

/** Oculta/restaura las piezas con radio < minRadius (m) de un modelo (auto, NPC) según la distancia. */
export function applyDetailLod(root: THREE.Object3D, far: boolean, minRadius: number, keep?: Array<THREE.Object3D | undefined>) {
  let entry = detailCache.get(root);
  if (!entry) {
    if (!far) return; // no hace falta calcular nada mientras esté cerca
    root.updateWorldMatrix(true, true);
    const parts: THREE.Mesh[] = [];
    const scale = new THREE.Vector3();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
      if (keep && keep.includes(m)) return;
      const mat = m.material as THREE.Material;
      if (Array.isArray(mat) || (mat as THREE.Material).type === 'MeshBasicMaterial') return; // luces y letreros se conservan
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      m.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);
      const r = (m.geometry.boundingSphere?.radius ?? 1) * Math.max(scale.x, scale.y, scale.z);
      if (r < minRadius) parts.push(m);
    });
    entry = { parts, hidden: false };
    detailCache.set(root, entry);
  }
  if (far === entry.hidden) return;
  entry.hidden = far;
  for (const m of entry.parts) m.visible = !far;
}

const FAR_LAYER = 7;
const DYNAMIC_NAME = /tren|train|ferry|plane|avion|avión|heli|bus|metro-.*(l1|l2|l3).*tren/i;

/**
 * Descarta del dibujado los objetos del mundo que están más allá de la distancia de dibujo.
 * Usa una capa de la cámara (no toca `visible`), así no interfiere con puertas, pickups ni
 * ninguna lógica que muestre/oculte objetos por su cuenta.
 */
export class DistanceCuller {
  private entries: Array<{ obj: THREE.Object3D; cx: number; cz: number; r: number; lx: number; lz: number; dynamic: boolean; far: boolean }> = [];
  private timer = 0;
  private readonly box = new THREE.Box3();
  private readonly sphere = new THREE.Sphere();
  private readonly v = new THREE.Vector3();

  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    camera.layers.enable(0);
    scene.updateMatrixWorld(true);
    for (const obj of scene.children) {
      const o = obj as THREE.Object3D & { isLight?: boolean; isCamera?: boolean; isInstancedMesh?: boolean; isLOD?: boolean };
      if (o.isLight || o.isCamera || o.isInstancedMesh || o.isLOD) continue;
      if (obj.userData?.noCull || /sky|cielo|sea|ocean|water|ground|terrain|hill|cerro|mountain/i.test(obj.name)) continue;
      this.box.setFromObject(obj);
      if (this.box.isEmpty()) continue;
      this.box.getBoundingSphere(this.sphere);
      if (this.sphere.radius > 260) continue; // terreno, océano y otras mallas enormes
      this.entries.push({ obj, cx: this.sphere.center.x, cz: this.sphere.center.z, r: this.sphere.radius, lx: obj.position.x, lz: obj.position.z, dynamic: DYNAMIC_NAME.test(obj.name), far: false });
    }
  }

  get count() { return this.entries.length; }

  update(dt: number, px: number, pz: number, drawDistance: number) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.4;
    for (const e of this.entries) {
      let cx = e.cx, cz = e.cz, r = e.r;
      // Si un objeto se movió respecto a su posición inicial (trenes, aviones, nubes...), se sigue su posición real.
      const moved = Math.abs(e.obj.position.x - e.lx) > 0.5 || Math.abs(e.obj.position.z - e.lz) > 0.5;
      if (moved) e.dynamic = true;
      if (e.dynamic) { cx = e.cx + (e.obj.position.x - e.lx); cz = e.cz + (e.obj.position.z - e.lz); r = e.r + 60; }
      const far = Math.hypot(cx - px, cz - pz) - r > drawDistance;
      if (far === e.far) continue;
      e.far = far;
      const layer = far ? FAR_LAYER : 0;
      e.obj.traverse((c) => { c.layers.set(layer); });
    }
  }
}

/**
 * Congela la actualización de matrices de los objetos que llevan varios segundos quietos.
 * three.js recompone la matriz de cada objeto en cada fotograma (~17 000 objetos ≈ 5-6 ms de CPU);
 * el mundo estático no la necesita. Un barrido escalonado compara posición/rotación/escala:
 * si algo congelado cambia, se descongela en pocos fotogramas, así que puertas, props o cualquier
 * cosa que se mueva "de vez en cuando" sigue funcionando sin que la lógica del juego lo sepa.
 */
export class StaticFreezer {
  private list: THREE.Object3D[] = [];
  private state = new WeakMap<THREE.Object3D, { s: Float32Array; still: number; frozen: boolean }>();
  private cursor = 0;
  private frame = 0;
  private readonly SLICES = 6;
  private readonly FREEZE_AFTER = 18; // barridos consecutivos sin cambio (~108 fotogramas ≈ 2 s a 60 fps)
  frozenCount = 0;
  enabled = true;

  /** Devuelve todo a actualización normal (reinicio de partida, teletransportes grandes). */
  unfreezeAll() {
    for (const o of this.list) {
      const st = this.state.get(o);
      if (st?.frozen) { o.matrixAutoUpdate = true; st.frozen = false; st.still = 0; }
    }
    this.frozenCount = 0;
  }

  private rebuild(scene: THREE.Scene) {
    const list: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (o === scene) return;
      const x = o as THREE.Object3D & { isLight?: boolean; isCamera?: boolean; isSkinnedMesh?: boolean; isBone?: boolean };
      if (x.isLight || x.isCamera || x.isSkinnedMesh || x.isBone) return;
      list.push(o);
    });
    this.list = list;
    if (this.cursor >= list.length) this.cursor = 0;
  }

  update(scene: THREE.Scene) {
    if (!this.enabled) return;
    if (this.frame++ % 300 === 0) this.rebuild(scene);
    const n = this.list.length;
    if (!n) return;
    const per = Math.ceil(n / this.SLICES);
    const end = Math.min(n, this.cursor + per);
    for (let i = this.cursor; i < end; i++) {
      const o = this.list[i];
      let st = this.state.get(o);
      if (!st) {
        // Si alguien ya controla la matriz a mano, no se toca.
        if (!o.matrixAutoUpdate) continue;
        st = { s: new Float32Array(10), still: 0, frozen: false };
        this.state.set(o, st);
        this.write(st.s, o);
        continue;
      }
      const s = st.s, p = o.position, q = o.quaternion, sc = o.scale;
      const same = s[0] === p.x && s[1] === p.y && s[2] === p.z &&
        s[3] === q.x && s[4] === q.y && s[5] === q.z && s[6] === q.w &&
        s[7] === sc.x && s[8] === sc.y && s[9] === sc.z;
      if (st.frozen) {
        if (!same) {
          o.matrixAutoUpdate = true;
          st.frozen = false; st.still = 0; this.frozenCount--;
          this.write(s, o);
        }
      } else if (!o.matrixAutoUpdate) {
        // otro sistema lo congeló/controla: olvidar
        this.state.delete(o);
      } else if (same) {
        if (++st.still >= this.FREEZE_AFTER) {
          o.updateMatrix();
          o.matrixWorldNeedsUpdate = true;
          o.matrixAutoUpdate = false;
          st.frozen = true; this.frozenCount++;
        }
      } else {
        st.still = 0;
        this.write(s, o);
      }
    }
    this.cursor = end >= n ? 0 : end;
  }

  private write(s: Float32Array, o: THREE.Object3D) {
    const p = o.position, q = o.quaternion, sc = o.scale;
    s[0] = p.x; s[1] = p.y; s[2] = p.z;
    s[3] = q.x; s[4] = q.y; s[5] = q.z; s[6] = q.w;
    s[7] = sc.x; s[8] = sc.y; s[9] = sc.z;
  }
}
