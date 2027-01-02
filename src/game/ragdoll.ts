import * as THREE from 'three';

/**
 * Ragdoll procedural con fase "activa" al estilo Euphoria (GTA IV):
 *  1. Fase activa (~1 s): el cuerpo intenta mantener el equilibrio — los pies se agarran al suelo,
 *     el pie trasero da un paso para recuperarse, la cadera y el torso se resisten a caer, las manos
 *     se llevan a la herida o se estiran hacia el suelo para amortiguar, y todo va perdiendo fuerza.
 *  2. Fase pasiva: muñeco de trapo (verlet) con cadera, hombros, cabeza, codos, manos, rodillas y pies.
 * Los huesos del rig existente se orientan cada frame hacia las partículas, sin tocar su geometría.
 */

export interface RagdollRig {
  root: THREE.Object3D;
  leftArm: THREE.Object3D; rightArm: THREE.Object3D;
  leftElbow: THREE.Object3D; rightElbow: THREE.Object3D;
  leftWrist?: THREE.Object3D; rightWrist?: THREE.Object3D;
  leftLeg: THREE.Object3D; rightLeg: THREE.Object3D;
  leftKnee: THREE.Object3D; rightKnee: THREE.Object3D;
  leftAnkle: THREE.Object3D; rightAnkle: THREE.Object3D;
  head: THREE.Object3D;
}

export interface RagdollHit {
  /** Velocidad inicial transmitida (m/s) en el plano. */
  vx: number; vz: number;
  /** Altura aproximada del impacto (m): >1.45 cabeza, resto torso. */
  height: number;
  /** Impulso vertical extra (explosiones / atropellos). */
  lift?: number;
  /** Velocidad previa del cuerpo (por ejemplo caminando). */
  bodyVx?: number; bodyVz?: number;
}

const HL = 0, HR = 1, SL = 2, SR = 3, HD = 4, EL = 5, ER = 6, WL = 7, WR = 8, KL = 9, KR = 10, AL = 11, AR = 12;
const N = 13;
const RADIUS = [0.13, 0.13, 0.11, 0.11, 0.14, 0.06, 0.06, 0.05, 0.05, 0.08, 0.08, 0.09, 0.09];
const STEP = 1 / 60;
const GRAVITY = 21;

interface Constraint { a: number; b: number; len: number; k: number; min?: boolean }

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();

export class Ragdoll {
  readonly rig: RagdollRig;
  time = 0;
  settled = false;
  private restTimer = 0;
  private acc = 0;
  private pos: THREE.Vector3[] = [];
  private prev: THREE.Vector3[] = [];
  private cons: Constraint[] = [];
  private groundAt: (x: number, z: number) => number;
  private handLocalL = new THREE.Vector3(0, -0.28, 0);
  private handLocalR = new THREE.Vector3(0, -0.28, 0);
  private rootScale = new THREE.Vector3();
  private qRel = new THREE.Quaternion();
  private localRef = new THREE.Vector3();
  private sign = 1;
  private activeTime: number;
  private legLen = 0.9;
  private torsoLen = 0.55;
  private hitSide: number;
  private hitHigh: boolean;
  private fallDir = new THREE.Vector3();
  private stepFoot: number;
  private flailPhase = Math.random() * 6.28;
  /** Se llama al golpear el suelo con fuerza (0..1). */
  onImpact?: (intensity: number) => void;
  private impactCooldown = 0;

  constructor(rig: RagdollRig, hit: RagdollHit, groundAt: (x: number, z: number) => number) {
    this.rig = rig;
    this.groundAt = groundAt;
    const root = rig.root;
    root.updateMatrixWorld(true);
    root.getWorldQuaternion(q1);
    this.rootScale.copy(root.scale);
    if (rig.leftWrist) this.handLocalL.copy(rig.leftWrist.position);
    if (rig.rightWrist) this.handLocalR.copy(rig.rightWrist.position);

    const w = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const initial = [
      w(rig.leftLeg), w(rig.rightLeg), w(rig.leftArm), w(rig.rightArm), w(rig.head),
      w(rig.leftElbow), w(rig.rightElbow),
      rig.leftElbow.localToWorld(this.handLocalL.clone()), rig.rightElbow.localToWorld(this.handLocalR.clone()),
      w(rig.leftKnee), w(rig.rightKnee), w(rig.leftAnkle), w(rig.rightAnkle),
    ];
    // La cabeza del rig está en su centro; la partícula se coloca ahí.
    for (const p of initial) { this.pos.push(p.clone()); this.prev.push(p.clone()); }

    const link = (a: number, b: number, k = 1, min = false) => {
      this.cons.push({ a, b, len: this.pos[a].distanceTo(this.pos[b]), k, min });
    };
    // Extremidades
    link(SL, EL); link(EL, WL); link(SR, ER); link(ER, WR);
    link(HL, KL); link(KL, AL); link(HR, KR); link(KR, AR);
    // Torso rígido (hombros/cadera) con algo de flexión en la columna
    link(HL, HR); link(SL, SR);
    link(SL, HL, 0.85); link(SR, HR, 0.85); link(SL, HR, 0.7); link(SR, HL, 0.7);
    // Cabeza: cuello flexible
    link(HD, SL, 0.9); link(HD, SR, 0.9);
    link(HD, HL, 0.2); link(HD, HR, 0.2);
    // Límites de articulaciones: rodilla/codo no se hiperextienden más allá de lo natural
    link(HL, AL, 0.3, true); link(HR, AR, 0.3, true);
    // Piernas y brazos no se cruzan
    this.cons.push({ a: KL, b: KR, len: 0.16, k: 0.6, min: true });
    this.cons.push({ a: AL, b: AR, len: 0.14, k: 0.6, min: true });
    // El mínimo para cadera-tobillo/hombro-mano es el 25% de la extensión: evita colapsos
    for (const c of this.cons) {
      if (c.min && (c.a === HL || c.a === HR)) c.len *= 0.3;
    }

    this.legLen = (this.pos[HL].distanceTo(this.pos[KL]) + this.pos[KL].distanceTo(this.pos[AL]));
    const hipMid = this.pos[HL].clone().add(this.pos[HR]).multiplyScalar(0.5);
    const shMid = this.pos[SL].clone().add(this.pos[SR]).multiplyScalar(0.5);
    this.torsoLen = hipMid.distanceTo(shMid);

    // Marco del cuerpo y offset constante con el quaternion real del root
    const lat0 = this.pos[SR].clone().sub(this.pos[SL]);
    const up0 = shMid.clone().sub(hipMid);
    const fwd0 = new THREE.Vector3(0, 0, 1).applyQuaternion(q1);
    this.sign = new THREE.Vector3().crossVectors(lat0, up0).dot(fwd0) >= 0 ? 1 : -1;
    const qf0 = this.frame(new THREE.Quaternion());
    this.qRel.copy(qf0).invert().multiply(q1);
    // Punto de referencia (cadera) en coordenadas locales del root
    const rootPos = root.getWorldPosition(new THREE.Vector3());
    this.localRef.copy(hipMid).sub(rootPos).applyQuaternion(q1.clone().invert());
    this.localRef.divide(this.rootScale);

    // Velocidades iniciales: la del cuerpo + el impulso del golpe (más fuerte donde impacta)
    const bvx = hit.bodyVx ?? 0, bvz = hit.bodyVz ?? 0;
    const hitLen = Math.hypot(hit.vx, hit.vz);
    this.fallDir.set(hit.vx + bvx * 0.5, 0, hit.vz + bvz * 0.5);
    if (this.fallDir.lengthSq() < 0.01) this.fallDir.copy(fwd0).multiplyScalar(-1);
    this.fallDir.normalize();
    this.hitHigh = hit.height > 1.45;
    this.hitSide = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < N; i++) {
      const height = this.pos[i].y - groundAt(this.pos[i].x, this.pos[i].z);
      const near = Math.max(0.35, 1 - Math.abs(height - hit.height) * 0.7);
      const vx = bvx + hit.vx * near;
      const vz = bvz + hit.vz * near;
      const vy = (hit.lift ?? 0) * (0.6 + Math.random() * 0.5) + (hitLen > 6 ? 1.2 : 0.2) * near;
      this.prev[i].x -= vx * STEP;
      this.prev[i].z -= vz * STEP;
      this.prev[i].y -= vy * STEP;
    }
    // Pie de apoyo = el más adelantado hacia la dirección de caída; el otro da el paso
    const dA = this.pos[AL].clone().sub(hipMid).dot(this.fallDir);
    const dB = this.pos[AR].clone().sub(hipMid).dot(this.fallDir);
    this.stepFoot = dA < dB ? AL : AR;
    this.activeTime = hit.lift && hit.lift > 3 ? 0.18 : 0.75 + Math.random() * 0.35;
  }

  /** Marco del cuerpo (arriba = cadera→hombros; adelante = según el signo inicial). */
  private frame(out: THREE.Quaternion): THREE.Quaternion {
    const hipMid = v1.copy(this.pos[HL]).add(this.pos[HR]).multiplyScalar(0.5);
    const shMid = v2.copy(this.pos[SL]).add(this.pos[SR]).multiplyScalar(0.5);
    const up = shMid.clone().sub(hipMid).normalize();
    const lat = this.pos[SR].clone().sub(this.pos[SL]);
    const fwd = new THREE.Vector3().crossVectors(lat, up).multiplyScalar(this.sign).normalize();
    const x = new THREE.Vector3().crossVectors(up, fwd).normalize();
    m1.makeBasis(x, up, fwd);
    return out.setFromRotationMatrix(m1);
  }

  private bodyUp(): THREE.Vector3 {
    const hipMid = this.pos[HL].clone().add(this.pos[HR]).multiplyScalar(0.5);
    const shMid = this.pos[SL].clone().add(this.pos[SR]).multiplyScalar(0.5);
    return shMid.sub(hipMid).normalize();
  }

  update(dt: number) {
    if (this.settled) return;
    this.acc = Math.min(this.acc + dt, STEP * 3);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.step(STEP);
      this.time += STEP;
    }
    this.apply();
    // ¿ya quedó quieto?
    let move = 0;
    for (let i = 0; i < N; i++) move += this.pos[i].distanceToSquared(this.prev[i]);
    if (this.time > this.activeTime + 0.4 && move < 0.00004) this.restTimer += dt; else this.restTimer = 0;
    if (this.restTimer > 0.8) this.settled = true;
  }

  private step(h: number) {
    const t = this.time;
    if (this.impactCooldown > 0) this.impactCooldown -= h;
    const active = Math.max(0, 1 - t / this.activeTime);
    const act = active * active * (3 - 2 * active); // fuerza que decae suave
    const pos = this.pos, prev = this.prev;

    // --- Fuerzas activas (equilibrio, paso, brazos) ---
    if (act > 0.001) {
      const hipMid = v1.copy(pos[HL]).add(pos[HR]).multiplyScalar(0.5);
      const shMid = v2.copy(pos[SL]).add(pos[SR]).multiplyScalar(0.5);
      const gy = this.groundAt(hipMid.x, hipMid.z);
      const feetMidX = (pos[AL].x + pos[AR].x) * 0.5, feetMidZ = (pos[AL].z + pos[AR].z) * 0.5;
      const up = this.bodyUp();
      const tilt = 1 - Math.max(0, up.y); // 0 = recto, 1 = horizontal
      // Altura objetivo de la cadera: baja conforme pierde fuerza (flexiona las rodillas)
      const targetY = gy + this.legLen * (0.55 + 0.4 * act) ;
      const pull = (i: number, tx: number, ty: number, tz: number, k: number) => {
        const f = Math.min(1, k * h);
        pos[i].x += (tx - pos[i].x) * f;
        pos[i].y += (ty - pos[i].y) * f;
        pos[i].z += (tz - pos[i].z) * f;
      };
      // Caderas sostenidas por las piernas: resistencia vertical fuerte, horizontal débil
      for (const i of [HL, HR]) pull(i, pos[i].x * 0.9 + feetMidX * 0.1, targetY, pos[i].z * 0.9 + feetMidZ * 0.1, 9 * act);
      // Torso intenta enderezarse sobre la cadera
      for (const i of [SL, SR]) pull(i, pos[i].x * 0.85 + hipMid.x * 0.15, hipMid.y + this.torsoLen * (0.8 + 0.2 * act), pos[i].z * 0.85 + hipMid.z * 0.15, 5 * act);
      // La cabeza se estabiliza (mantiene nivel) mientras hay fuerza
      pull(HD, shMid.x, shMid.y + 0.24, shMid.z, 6 * act * (1 - tilt));
      // Pies: fricción alta, excepto el que da el paso de recuperación
      for (const i of [AL, AR]) {
        if (i === this.stepFoot) {
          const tx = hipMid.x + this.fallDir.x * 0.42, tz = hipMid.z + this.fallDir.z * 0.42;
          const lift = Math.sin(Math.min(1, t / 0.35) * Math.PI) * 0.16;
          pull(i, tx, this.groundAt(tx, tz) + RADIUS[i] + lift, tz, 7 * act);
        } else if (pos[i].y < this.groundAt(pos[i].x, pos[i].z) + RADIUS[i] + 0.04) {
          prev[i].x += (pos[i].x - prev[i].x) * 0.7 * act;
          prev[i].z += (pos[i].z - prev[i].z) * 0.7 * act;
        }
      }
      // Apoyo secundario: cuando el torso ya pierde verticalidad, las rodillas buscan el suelo
      // para repartir el impacto junto con las manos (sin forzar esta pose durante una caída leve).
      const brace = THREE.MathUtils.smoothstep(tilt, 0.18, 0.62);
      if (brace > 0.001) {
        for (const i of [KL, KR]) {
          const tx = pos[i].x + this.fallDir.x * 0.16;
          const tz = pos[i].z + this.fallDir.z * 0.16;
          const ty = this.groundAt(tx, tz) + RADIUS[i] + 0.025;
          pull(i, tx, ty, tz, 8 * act * brace);
        }
      }
      // Brazos
      const lat = v3.copy(pos[SR]).sub(pos[SL]).normalize();
      const fl = Math.sin(t * 14 + this.flailPhase);
      const falling = tilt > 0.22;
      const side = this.hitSide;
      for (const [sh, el, ha, s] of [[SL, EL, WL, -1], [SR, ER, WR, 1]] as const) {
        let tx: number, ty: number, tz: number;
        const clutch = t < 0.55 && s === side;
        if (falling && t > 0.12) {
          // Amortiguar la caída: plantar cada mano delante del hombro y separada hacia su lado.
          // Así los brazos forman una base más ancha y no persiguen su propia posición anterior.
          tx = pos[sh].x + this.fallDir.x * 0.42 + lat.x * s * 0.18;
          tz = pos[sh].z + this.fallDir.z * 0.42 + lat.z * s * 0.18;
          ty = this.groundAt(tx, tz) + RADIUS[ha] + 0.015;
        } else if (clutch) {
          // Llevarse la mano a la herida (cabeza o torso)
          const target = this.hitHigh ? pos[HD] : shMid.clone().lerp(hipMid, 0.3);
          tx = target.x + lat.x * s * 0.05; ty = target.y; tz = target.z + lat.z * s * 0.05;
        } else {
          // Brazos que manotean buscando equilibrio
          tx = pos[sh].x + lat.x * s * 0.55 + this.fallDir.x * 0.1;
          ty = pos[sh].y + 0.25 + fl * 0.22 * s;
          tz = pos[sh].z + lat.z * s * 0.55 + this.fallDir.z * 0.1;
        }
        pull(ha, tx, ty, tz, 11 * act);
        // El codo sigue (flexión natural: hacia fuera/abajo)
        pull(el, (pos[sh].x + pos[ha].x) * 0.5 + lat.x * s * 0.08, (pos[sh].y + pos[ha].y) * 0.5 - 0.06, (pos[sh].z + pos[ha].z) * 0.5 + lat.z * s * 0.08, 6 * act);
      }
    }

    // --- Integración verlet ---
    const damp = act > 0.001 ? 0.985 : 0.992;
    for (let i = 0; i < N; i++) {
      const p = pos[i], q = prev[i];
      const vx = (p.x - q.x) * damp, vy = (p.y - q.y) * damp, vz = (p.z - q.z) * damp;
      q.copy(p);
      p.x += vx; p.y += vy - GRAVITY * h * h; p.z += vz;
    }

    // --- Restricciones + suelo ---
    for (let it = 0; it < 7; it++) {
      for (const c of this.cons) {
        const a = pos[c.a], b = pos[c.b];
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const d = Math.hypot(dx, dy, dz) || 1e-6;
        if (c.min && d >= c.len) continue;
        const diff = ((d - c.len) / d) * 0.5 * c.k;
        a.x += dx * diff; a.y += dy * diff; a.z += dz * diff;
        b.x -= dx * diff; b.y -= dy * diff; b.z -= dz * diff;
      }
      // Rodillas y codos no se doblan hacia atrás (rodilla adelante / codo atrás)
      if (it === 4) this.limitJoints(act);
      for (let i = 0; i < N; i++) {
        const gy = this.groundAt(pos[i].x, pos[i].z) + RADIUS[i];
        if (pos[i].y < gy) {
          const vyIn = (pos[i].y - prev[i].y) / h;
          if (this.onImpact && vyIn < -3.5 && this.impactCooldown <= 0 && (i <= HD)) {
            this.impactCooldown = 0.3;
            this.onImpact(Math.min(1, -vyIn / 12));
          }
          pos[i].y = gy;
          // fricción: frena la velocidad horizontal
          const f = 0.55;
          prev[i].x += (pos[i].x - prev[i].x) * f;
          prev[i].z += (pos[i].z - prev[i].z) * f;
          if (prev[i].y < pos[i].y) prev[i].y = pos[i].y; // sin rebote
        }
      }
    }
  }

  private limitJoints(act: number) {
    const q = this.frame(q3);
    const fwd = v3.set(0, 0, 1).applyQuaternion(q).clone();
    // Con el cuerpo plano en el suelo el "adelante" ya no sirve de referencia
    if (this.bodyUp().y < 0.3 && act < 0.05) return;
    for (const [h, k, a] of [[HL, KL, AL], [HR, KR, AR]] as const) {
      const mid = v1.copy(this.pos[h]).add(this.pos[a]).multiplyScalar(0.5);
      const off = this.pos[k].clone().sub(mid);
      const f = off.dot(fwd);
      if (f < 0.01) {
        // Empuja la rodilla hacia adelante (se dobla como una rodilla real)
        this.pos[k].addScaledVector(fwd, (0.01 - f) * 0.6);
      }
    }
    for (const [s, e, w] of [[SL, EL, WL], [SR, ER, WR]] as const) {
      const mid = v1.copy(this.pos[s]).add(this.pos[w]).multiplyScalar(0.5);
      const f = this.pos[e].clone().sub(mid).dot(fwd);
      if (f > 0.03) this.pos[e].addScaledVector(fwd, -(f - 0.03) * 0.4);
    }
  }

  /** Aplica las partículas al rig: raíz y orientación de cada hueso. */
  private apply() {
    const rig = this.rig;
    const root = rig.root;
    const q = this.frame(q2).multiply(this.qRel);
    const hipMid = v1.copy(this.pos[HL]).add(this.pos[HR]).multiplyScalar(0.5);
    const off = v2.copy(this.localRef).multiply(this.rootScale).applyQuaternion(q);
    root.quaternion.copy(q);
    root.position.copy(hipMid).sub(off);
    root.updateMatrixWorld(true);

    const aim = (obj: THREE.Object3D, from: THREE.Vector3, curTo: THREE.Vector3, to: THREE.Vector3) => {
      const cur = v3.copy(curTo).sub(from);
      const dir = new THREE.Vector3().copy(to).sub(from);
      if (cur.lengthSq() < 1e-8 || dir.lengthSq() < 1e-8) return;
      cur.normalize(); dir.normalize();
      obj.getWorldQuaternion(q1);
      q3.setFromUnitVectors(cur, dir);
      q3.multiply(q1);
      const parentQ = obj.parent ? obj.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
      obj.quaternion.copy(parentQ.invert().multiply(q3));
      obj.updateMatrixWorld(true);
    };
    const wp = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const chain = (
      top: THREE.Object3D, mid: THREE.Object3D, end: THREE.Vector3 | THREE.Object3D, local: THREE.Vector3 | null,
      pTop: number, pMid: number, pEnd: number,
    ) => {
      aim(top, wp(top), wp(mid), this.pos[pMid]);
      aim(mid, wp(mid), local ? mid.localToWorld(local.clone()) : wp(end as THREE.Object3D), this.pos[pEnd]);
      void pTop;
    };
    chain(rig.leftArm, rig.leftElbow, rig.leftElbow, this.handLocalL, SL, EL, WL);
    chain(rig.rightArm, rig.rightElbow, rig.rightElbow, this.handLocalR, SR, ER, WR);
    chain(rig.leftLeg, rig.leftKnee, rig.leftAnkle, null, HL, KL, AL);
    chain(rig.rightLeg, rig.rightKnee, rig.rightAnkle, null, HR, KR, AR);
    // Cabeza: inclinación hacia la partícula, conservando el giro
    const shMid = v1.copy(this.pos[SL]).add(this.pos[SR]).multiplyScalar(0.5).clone();
    const head = rig.head;
    head.getWorldQuaternion(q1);
    const upNow = new THREE.Vector3(0, 1, 0).applyQuaternion(q1);
    const dir = this.pos[HD].clone().sub(shMid).normalize();
    q3.setFromUnitVectors(upNow, dir).multiply(q1);
    const pq = head.parent ? head.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
    head.quaternion.copy(pq.invert().multiply(q3));
    head.updateMatrixWorld(true);
  }

  /** Posición de la cadera (para que la cámara y el jugador sigan al cuerpo). */
  hip(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pos[HL]).add(this.pos[HR]).multiplyScalar(0.5);
  }

  /** Cuerpo en reposo: velocidad aproximada. */
  speed(): number {
    let s = 0;
    for (let i = 0; i < N; i++) s += this.pos[i].distanceTo(this.prev[i]);
    return s / N / STEP;
  }
}

/** Devuelve los huesos del rig a su pose neutra (al reutilizar el modelo del jugador). */
export function resetRigPose(rig: RagdollRig) {
  rig.root.quaternion.identity();
  for (const o of [rig.leftArm, rig.rightArm, rig.leftElbow, rig.rightElbow, rig.leftLeg, rig.rightLeg, rig.leftKnee, rig.rightKnee, rig.head]) {
    o.quaternion.identity();
  }
}
