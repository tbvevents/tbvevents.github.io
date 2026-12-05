// Môi trường & trang trí "Turn Up The Colors": trời ban ngày, đảo sân khấu, cây hoa đa sắc,
// confetti, bóng bay, con đường cầu vồng, vân tay đa sắc.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, glow, mesh, rand, pick } from './toon.js';
import { RAINBOW, PARTY, SKY, FOG, GROUND } from './palette.js';

export const FOG_COLOR = FOG;

export function createSky() {
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(SKY.top) },
      mid: { value: new THREE.Color(SKY.mid) },
      horizon: { value: new THREE.Color(SKY.horizon) },
      ground: { value: new THREE.Color(FOG_COLOR) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 ground;
      varying vec3 vPos;
      void main() {
        float h = clamp(vPos.y, -0.2, 1.0);
        // từ màu sương ở đường chân trời lên, để nền đất không lộ mép
        vec3 c = mix(ground, horizon, smoothstep(-0.01, 0.05, h));
        c = mix(c, mid, smoothstep(0.02, 0.14, h));
        c = mix(c, top, smoothstep(0.12, 0.5, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.add(createSkyRays());
  return sky;
}

/** Các tia sáng cầu vồng quét chéo trên trời (như KV), vẽ bằng dải mờ cộng sáng. */
function createSkyRays() {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1);
  RAINBOW.forEach((col, i) => {
    const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.14, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const ray = new THREE.Mesh(geo, m);
      ray.scale.set(1400, 18 + i * 3, 1);
      ray.position.set(side * (260 + i * 22), 120 + i * 26, -700);
      ray.rotation.z = side * (0.55 + i * 0.05);
      g.add(ray);
    }
  });
  return g;
}

/**
 * Vòng sương đi theo camera, mờ dần lên trên, để mép xa của mặt đất hoà vào bầu trời.
 * Đi qua cùng đường fog với mặt đất nên chân vòng khớp màu mặt đất.
 */
export function createHorizonHaze() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, '#000');
  grd.addColorStop(0.62, '#000');
  grd.addColorStop(0.9, '#fff');
  grd.addColorStop(1, '#fff');
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 128);
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(520, 520, 110, 64, 1, true),
    new THREE.MeshBasicMaterial({ color: FOG_COLOR, alphaMap: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, side: THREE.BackSide }),
  );
  ring.position.y = 50;
  ring.renderOrder = -1;
  return ring;
}

export function createGround() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.PlaneGeometry(1400, 1400), toon(GROUND, { emissive: GROUND, emissiveIntensity: 0.45 }), { r: [-Math.PI / 2, 0, 0], p: [0, -0.02, -120] }));
  return g;
}

/** Đảo tròn dưới mỗi chương, viền là vòng 6 sắc phát sáng. */
export function islandBase(radius, color = '#ffffff') {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(radius, radius + 1.2, 0.6, 48), toon(color), { p: [0, -0.28, 0] }));
  const arc = (Math.PI * 2) / RAINBOW.length;
  RAINBOW.forEach((col, i) => {
    g.add(mesh(new THREE.TorusGeometry(radius + 0.25, 0.16, 6, 24, arc * 0.96), glow(col, 1.4), { p: [0, 0.02, 0], r: [Math.PI / 2, 0, i * arc] }));
  });
  return g;
}

/**
 * Vân tay đa sắc (biểu tượng của KV): các cung tròn đồng tâm, mỗi vòng một màu, có khe hở ngẫu nhiên.
 * Dựng đứng trong mặt phẳng XY. userData.update cho các vòng xoay nhẹ ngược chiều nhau.
 */
export function makeFingerprint(radius = 6, rings = 14, intensity = 1.5) {
  const g = new THREE.Group();
  const loops = [];
  for (let i = 0; i < rings; i++) {
    const r = radius * (0.12 + (0.88 * i) / (rings - 1));
    const loop = new THREE.Group();
    // mỗi vòng gồm 1–3 cung, chừa khe hở như đường vân thật
    const pieces = i < 3 ? 1 : 2 + (i % 2);
    let start = rand(0, Math.PI * 2);
    for (let k = 0; k < pieces; k++) {
      const len = ((Math.PI * 2) / pieces) * rand(0.62, 0.86);
      const col = RAINBOW[(i + k) % RAINBOW.length];
      loop.add(mesh(new THREE.TorusGeometry(r, radius * 0.028, 6, Math.max(12, Math.round(len * r * 3)), len), glow(col, intensity), { r: [0, 0, start] }));
      start += (Math.PI * 2) / pieces;
    }
    loop.scale.y = 1.18; // vân tay hơi thuôn dài
    g.add(loop);
    loops.push(loop);
  }
  g.userData.update = (t) => loops.forEach((l, i) => (l.rotation.z = Math.sin(t * 0.25 + i * 0.4) * 0.12 * (i % 2 ? 1 : -1)));
  return g;
}

/** Cầu vồng nửa vòng (6 dải). */
export function makeRainbowArch(radius = 8, thickness = 0.45) {
  const g = new THREE.Group();
  RAINBOW.forEach((col, i) => {
    g.add(mesh(new THREE.TorusGeometry(radius - i * thickness, thickness / 2, 8, 48, Math.PI), glow(col, 1.25)));
  });
  return g;
}

/**
 * Cây hoa nhiều sắc. `palette` là mảng màu hoa; mặc định là cầu vồng.
 * Cành sinh đệ quy; hoa là một InstancedMesh mỗi cây.
 */
export function makeBlossomTree(palette = RAINBOW, size = 1) {
  const g = new THREE.Group();
  const tips = [];
  const parts = [];
  const up = new THREE.Vector3(0, 1, 0);
  const q0 = new THREE.Quaternion();
  const m0 = new THREE.Matrix4();

  function branch(start, dir, len, radius, depth) {
    const end = start.clone().addScaledVector(dir, len);
    const geo = new THREE.CylinderGeometry(radius * 0.65, radius, len, 6);
    q0.setFromUnitVectors(up, dir);
    geo.applyMatrix4(m0.compose(start.clone().add(end).multiplyScalar(0.5), q0, new THREE.Vector3(1, 1, 1)));
    parts.push(geo);
    if (depth === 0) return tips.push(end);
    const n = depth > 2 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const d = dir.clone().add(new THREE.Vector3(rand(-0.8, 0.8), rand(0.1, 0.6), rand(-0.8, 0.8))).normalize();
      branch(end, d, len * rand(0.62, 0.78), radius * 0.62, depth - 1);
    }
    tips.push(end);
  }
  branch(new THREE.Vector3(), new THREE.Vector3(rand(-0.1, 0.1), 1, rand(-0.1, 0.1)).normalize(), 1.6, 0.22, 4);
  g.add(new THREE.Mesh(mergeGeometries(parts), toon('#7a5236')));

  const perTip = 7;
  const blossom = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshToonMaterial({ color: '#ffffff', emissive: '#3a3a5a', emissiveIntensity: 0.35 }), tips.length * perTip);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  let i = 0;
  for (const tip of tips) {
    for (let k = 0; k < perTip; k++) {
      const p = tip.clone().add(new THREE.Vector3(rand(-0.4, 0.4), rand(-0.25, 0.35), rand(-0.4, 0.4)));
      q.setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), 0));
      m4.compose(p, q, new THREE.Vector3().setScalar(rand(0.7, 1.4)));
      blossom.setMatrixAt(i, m4);
      blossom.setColorAt(i, c.set(pick(palette)));
      i++;
    }
  }
  g.add(blossom);

  // vài quả cầu sáng treo trên cành
  for (let k = 0; k < 5; k++) {
    const tip = pick(tips);
    g.add(mesh(new THREE.SphereGeometry(0.12, 10, 8), glow(pick(PARTY), 1.4), { p: [tip.x, tip.y - 0.25, tip.z] }));
  }
  g.scale.setScalar(size);
  return g;
}

/** Bóng bay: quả cầu thuôn + dây. */
export function makeBalloon(color, scale = 1) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.5, 16, 12), toon(color, { emissive: color, emissiveIntensity: 0.25 }), { s: [1, 1.18, 1], p: [0, 1.6, 0] }));
  g.add(mesh(new THREE.ConeGeometry(0.08, 0.12, 8), toon(color), { p: [0, 1.0, 0], r: [Math.PI, 0, 0] }));
  g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 4), toon('#ffffff'), { p: [0, 0.48, 0] }));
  g.scale.setScalar(scale);
  return g;
}

/** Confetti nhiều màu rơi quanh camera. */
export class Petals {
  constructor(count = 450) {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    this.speed = new Float32Array(count);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      pos.set([rand(-30, 30), rand(0, 30), rand(-30, 30)], i * 3);
      c.set(pick(PARTY));
      col.set([c.r, c.g, c.b], i * 3);
      this.speed[i] = rand(0.6, 1.6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

    // mảnh confetti hình chữ nhật hơi xoay
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    g.translate(32, 32);
    g.rotate(0.5);
    g.fillStyle = '#fff';
    g.fillRect(-10, -24, 20, 48);
    const tex = new THREE.CanvasTexture(cv);

    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.34, map: tex, vertexColors: true, transparent: true, alphaTest: 0.3, depthWrite: false }));
    this.points.frustumCulled = false;
    this.count = count;
  }
  update(dt, t, center) {
    const a = this.points.geometry.attributes.position;
    const p = a.array;
    for (let i = 0; i < this.count; i++) {
      const j = i * 3;
      p[j] += Math.sin(t * 0.8 + i) * 0.6 * dt + 0.4 * dt;
      p[j + 1] -= this.speed[i] * dt;
      p[j + 2] += Math.cos(t * 0.6 + i * 1.3) * 0.4 * dt;
      // quấn quanh camera để lúc nào cũng thấy confetti
      if (p[j + 1] < 0) p[j + 1] += 30;
      for (const k of [0, 2]) {
        const d = p[j + k] - center.getComponent(k);
        if (d > 30) p[j + k] -= 60;
        else if (d < -30) p[j + k] += 60;
      }
    }
    a.needsUpdate = true;
  }
}

/** Hàng trăm bóng bay nhiều màu (instanced) bay lên chậm trên cả hành trình. */
export class SkyLanterns {
  constructor(count, zMin, zMax) {
    const geo = new THREE.SphereGeometry(0.4, 10, 8).scale(1, 1.2, 1);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshToonMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.15 }), count);
    const c = new THREE.Color();
    this.items = Array.from({ length: count }, (_, i) => {
      this.mesh.setColorAt(i, c.set(pick(PARTY)));
      return {
        p: new THREE.Vector3(rand(-60, 60), rand(4, 70), rand(zMin, zMax)),
        v: rand(0.5, 1.4),
        s: rand(0.7, 1.5),
        w: rand(0, 6),
      };
    });
    this.m4 = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.sv = new THREE.Vector3();
    this.mesh.frustumCulled = false;
  }
  update(dt, t) {
    this.items.forEach((it, i) => {
      it.p.y += it.v * dt;
      it.p.x += Math.sin(t * 0.3 + it.w) * 0.3 * dt;
      if (it.p.y > 80) it.p.y = 3;
      this.mesh.setMatrixAt(i, this.m4.compose(it.p, this.q, this.sv.setScalar(it.s)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Con đường cầu vồng 6 làn nối các chương, hai bên là đèn chấm nhiều màu. */
export function createJourneyPath(curve) {
  const n = 420;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), n * 2);
  const m4 = new THREE.Matrix4();
  const c = new THREE.Color();
  const side = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    side.set(-tan.z, 0, tan.x).normalize();
    [-1, 1].forEach((s, k) => {
      m4.makeTranslation(p.x + side.x * s * 2, 0.12, p.z + side.z * s * 2);
      dots.setMatrixAt(i * 2 + k, m4);
      dots.setColorAt(i * 2 + k, c.set(RAINBOW[i % RAINBOW.length]).multiplyScalar(1.6));
    });
  }
  const g = new THREE.Group();
  g.add(dots);

  // 6 làn màu song song
  const pts = curve.getSpacedPoints(400);
  const lane = 1.6 / RAINBOW.length;
  RAINBOW.forEach((col, k) => {
    const off = -0.8 + lane * (k + 0.5);
    const lanePts = pts.map((p, i) => {
      const tan = curve.getTangentAt(i / 400);
      return new THREE.Vector3(p.x - tan.z * off, 0.04, p.z + tan.x * off);
    });
    const ribbon = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lanePts), 400, lane * 0.5, 3, false), glow(col, 1.05));
    ribbon.scale.y = 0.04;
    g.add(ribbon);
  });
  return g;
}
