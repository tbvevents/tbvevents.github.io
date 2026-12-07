// Môi trường & trang trí "Turn Up The Colors": trời ban ngày, bệ sân khấu, confetti, bóng bay,
// con đường cầu vồng, vân tay đa sắc. Cây cỏ nằm ở plants.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, glow, mesh, rand, pick } from './toon.js';
import { RAINBOW, PARTY, SKY, FOG, GROUND } from './palette.js';
import { makeGrass, makeShrubs, makeFlowers } from './plants.js';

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

/** Chiều cao mặt sàn đảo sân khấu: mọi thứ trên đảo đặt cao hơn mặt đất bằng này. */
export const PLATFORM_H = 0.35;

let floorTex = null;
/** Hoa văn mặt sàn: các vòng màu nhạt đồng tâm, vạch chia ô, vân tay mờ ở giữa. */
function floorTexture() {
  if (floorTex) return floorTex;
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  g.lineWidth = 3;
  g.strokeStyle = '#00000012';
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * 150, Math.sin(a) * 150);
    g.lineTo(Math.cos(a) * 512, Math.sin(a) * 512);
    g.stroke();
  }
  for (let i = 1; i <= 13; i++) {
    g.beginPath();
    g.lineWidth = i % 3 ? 3 : 10;
    g.strokeStyle = (i % 3 ? '#00000010' : RAINBOW[(i / 3) % RAINBOW.length] + '38');
    g.arc(0, 0, 112 + i * 30, 0, Math.PI * 2);
    g.stroke();
  }
  // vân tay ở tâm
  g.lineWidth = 8;
  for (let i = 0; i < 7; i++) {
    const r = 16 + i * 13;
    for (let k = 0; k < 2; k++) {
      g.strokeStyle = RAINBOW[(i + k) % RAINBOW.length] + '55';
      g.beginPath();
      const s = rand(0, Math.PI * 2);
      g.ellipse(0, 0, r, r * 1.18, 0, s + k * Math.PI, s + k * Math.PI + Math.PI * 0.75);
      g.stroke();
    }
  }
  floorTex = new THREE.CanvasTexture(c);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.anisotropy = 4;
  return floorTex;
}

/**
 * Bệ sân khấu tròn dưới mỗi chương: thân xanh đậm có đèn chấm, mặt sàn hoa văn, viền LED 6 sắc,
 * bậc lên ở phía camera (+z). Mặt sàn cao PLATFORM_H.
 */
export function islandBase(radius, color = '#ffffff') {
  const H = PLATFORM_H;
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(radius + 0.15, radius + 0.55, H + 0.3, 72, 1, true), toon('#26324f'), { p: [0, (H - 0.3) / 2, 0] }));
  g.add(mesh(new THREE.CircleGeometry(radius + 0.15, 72), toon(color, { map: floorTexture() }), { p: [0, H, 0], r: [-Math.PI / 2, 0, 0] }));
  const arc = (Math.PI * 2) / RAINBOW.length;
  RAINBOW.forEach((col, i) => {
    g.add(mesh(new THREE.TorusGeometry(radius + 0.12, 0.13, 6, 24, arc * 0.96), glow(col, 1.4), { p: [0, H + 0.02, 0], r: [Math.PI / 2, 0, i * arc] }));
  });
  // đèn chấm quanh thân bệ
  const n = Math.round((Math.PI * 2 * radius) / 1.1);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), n);
  const m4 = new THREE.Matrix4();
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    dots.setMatrixAt(i, m4.makeTranslation(Math.sin(a) * (radius + 0.42), H * 0.4, Math.cos(a) * (radius + 0.42)));
    dots.setColorAt(i, c.set(RAINBOW[i % RAINBOW.length]).multiplyScalar(1.6));
  }
  g.add(dots);
  // bậc lên phía trước
  const step = toon('#f4f7ff');
  g.add(mesh(new THREE.BoxGeometry(6, H * 0.66, 0.9), step, { p: [0, H * 0.33, radius + 0.45] }));
  g.add(mesh(new THREE.BoxGeometry(6, H * 0.33, 0.8), step, { p: [0, H * 0.165, radius + 1.2] }));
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

// Cây hoa đã chuyển sang plants.js; giữ export cũ cho các chỗ còn import từ đây.
export { makeBlossomTree } from './plants.js';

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

/** Gạch lát mặt đường (lặp theo chiều dài). */
function paveTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f2ea';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#e2dace';
  g.lineWidth = 4;
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
    for (let x = row % 2 ? 32 : 0; x < 256; x += 64) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y + 32);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** 6 làn cầu vồng + mũi tên trắng mờ; texture trượt dọc đường thành "dòng sắc màu". */
function laneTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const w = 256 / RAINBOW.length;
  RAINBOW.forEach((col, i) => {
    g.fillStyle = col;
    g.fillRect(i * w, 0, w, 256);
  });
  g.fillStyle = '#ffffff99';
  for (let i = 1; i < RAINBOW.length; i++) g.fillRect(i * w - 1.5, 0, 3, 256);
  g.strokeStyle = '#ffffff80';
  g.lineWidth = 20;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(24, 170);
  g.lineTo(128, 100);
  g.lineTo(232, 170);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Con đường nối các chương: mặt lát gạch rộng 5, 6 làn cầu vồng chạy ở giữa, bó vỉa có đèn chấm,
 * dải cỏ hai bên (cỏ, bụi, hoa), cột đèn treo cờ đuôi nheo.
 * `avoid`: [{ x, z, r }] các đảo, để không mọc cỏ / dựng cột đèn đè lên đảo.
 * userData.update(t) cho làn màu chạy.
 */
export function createJourneyPath(curve, { low = false, avoid = [] } = {}) {
  const g = new THREE.Group();
  const HALF = 2.5;
  const CURB = 0.35;
  const VERGE = 3.2;
  const len = curve.getLength();
  const N = Math.round(len / 0.5);
  const P = curve.getSpacedPoints(N);
  const SD = P.map((_, i) => {
    const t = curve.getTangentAt(i / N);
    return new THREE.Vector3(-t.z, 0, t.x).normalize();
  });

  /** Dải chạy dọc đường từ lề a (cao ya) sang lề b (cao yb); toạ độ v của UV = quãng đường / vLen. */
  const strip = (a, ya, b, yb, vLen = 1) => {
    const pos = new Float32Array((N + 1) * 6);
    const uv = new Float32Array((N + 1) * 4);
    const idx = [];
    for (let i = 0; i <= N; i++) {
      const p = P[i];
      const s = SD[i];
      const v = (i / N) * len / vLen;
      pos.set([p.x + s.x * a, ya, p.z + s.z * a, p.x + s.x * b, yb, p.z + s.z * b], i * 6);
      uv.set([0, v, 1, v], i * 4);
      if (i < N) {
        const k = i * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  g.add(new THREE.Mesh(strip(-HALF, 0.05, HALF, 0.05, 5), toon('#ffffff', { map: paveTexture() })));
  const lanes = laneTexture();
  g.add(new THREE.Mesh(strip(-1.4, 0.07, 1.4, 0.07, 4), new THREE.MeshBasicMaterial({ map: lanes, toneMapped: false, color: new THREE.Color(1.08, 1.08, 1.08) })));

  // bó vỉa + dải cỏ
  const curb = [];
  const verge = [];
  for (const s of [-1, 1]) {
    const a = s * HALF;
    const b = s * (HALF + CURB);
    curb.push(strip(a, 0, a, 0.22), strip(Math.min(a, b), 0.22, Math.max(a, b), 0.22), strip(b, 0.22, b, 0));
    const v0 = s * (HALF + CURB);
    const v1 = s * (HALF + CURB + VERGE);
    verge.push(strip(Math.min(v0, v1), 0.02, Math.max(v0, v1), 0.02));
  }
  g.add(new THREE.Mesh(mergeGeometries(curb), toon('#f4f7ff', { side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(mergeGeometries(verge), toon('#9fdc84', { emissive: '#9fdc84', emissiveIntensity: 0.25 })));

  const onIsland = (x, z, m = 0.8) => avoid.some((is) => (x - is.x) ** 2 + (z - is.z) ** 2 < (is.r + m) ** 2);
  const at = (u, off) => {
    const i = Math.round(u * N);
    return { x: P[i].x + SD[i].x * off, z: P[i].z + SD[i].z * off, i };
  };

  // đèn chấm trên bó vỉa
  const nDots = Math.round(len / 1.1);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), nDots * 2);
  const m4 = new THREE.Matrix4();
  const c = new THREE.Color();
  for (let i = 0; i < nDots; i++) {
    [-1, 1].forEach((s, k) => {
      const q = at(i / (nDots - 1), s * (HALF + CURB / 2));
      dots.setMatrixAt(i * 2 + k, m4.makeTranslation(q.x, 0.27, q.z));
      dots.setColorAt(i * 2 + k, c.set(RAINBOW[i % RAINBOW.length]).multiplyScalar(1.6));
    });
  }
  g.add(dots);

  // cột đèn + cờ đuôi nheo, xen kẽ hai bên
  const lampGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.16, 0.2, 0.3, 10).translate(0, 0.15, 0),
    new THREE.CylinderGeometry(0.055, 0.065, 3.3, 8).translate(0, 1.65, 0),
    new THREE.TorusGeometry(0.35, 0.045, 6, 10, Math.PI / 2).rotateZ(Math.PI / 2).translate(0.35, 3.3, 0),
    new THREE.CylinderGeometry(0.045, 0.045, 0.35, 6).rotateZ(Math.PI / 2).translate(0.52, 3.65, 0),
    new THREE.ConeGeometry(0.22, 0.2, 12).translate(0.7, 3.55, 0),
  ]);
  const flagShape = new THREE.Shape([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.45, 0),
    new THREE.Vector2(0.45, -0.9),
    new THREE.Vector2(0.225, -0.68),
    new THREE.Vector2(0, -0.9),
  ]);
  const flagGeo = new THREE.ShapeGeometry(flagShape).translate(0.1, 3.0, 0);
  const spots = [];
  const gap = low ? 24 : 16;
  for (let d = gap / 2, k = 0; d < len; d += gap, k++) {
    const s = k % 2 ? 1 : -1;
    const q = at(d / len, s * (HALF + CURB + 0.6));
    if (onIsland(q.x, q.z, 1.2)) continue;
    const dir = SD[q.i].clone().multiplyScalar(-s); // tay đèn chìa ra phía lòng đường
    spots.push({ x: q.x, z: q.z, yaw: Math.atan2(-dir.z, dir.x), dir });
  }
  const lamps = new THREE.InstancedMesh(lampGeo, toon('#f4f7ff'), spots.length);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), spots.length);
  const flags = new THREE.InstancedMesh(flagGeo, toon('#ffffff', { side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.2 }), spots.length);
  const q4 = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  spots.forEach((s, i) => {
    q4.setFromAxisAngle(up, s.yaw);
    m4.compose(new THREE.Vector3(s.x, 0.02, s.z), q4, one);
    lamps.setMatrixAt(i, m4);
    flags.setMatrixAt(i, m4);
    flags.setColorAt(i, c.set(PARTY[i % PARTY.length]));
    bulbs.setMatrixAt(i, m4.makeTranslation(s.x + s.dir.x * 0.7, 3.42, s.z + s.dir.z * 0.7));
    bulbs.setColorAt(i, c.set(RAINBOW[i % RAINBOW.length]).multiplyScalar(2));
  });
  g.add(lamps, bulbs, flags);

  // cỏ, bụi cây, hoa trên dải cỏ
  const scatter = (count, o0, o1) => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const s = Math.random() < 0.5 ? -1 : 1;
      const q = at(Math.random(), s * (HALF + CURB + rand(o0, o1)));
      if (!onIsland(q.x, q.z)) out.push(q);
    }
    return out;
  };
  const k = len / 100;
  g.add(makeGrass(scatter(Math.round(k * (low ? 300 : 900)), 0.15, VERGE - 0.1), 0.02));
  g.add(makeShrubs(scatter(Math.round(k * (low ? 6 : 12)), 1.4, VERGE - 0.5), 0.02));
  g.add(makeFlowers(scatter(Math.round(k * (low ? 60 : 160)), 0.2, VERGE - 0.2), PARTY, 0.02));

  g.userData.update = (t) => (lanes.offset.y = -t * 0.12);
  return g;
}
