// Nhân vật cho "Turn Up The Colors": đồng nghiệp đi tiệc (có khung xương, đi lại, vẫy tay, nhảy…),
// robot Key Moment, cúp vinh danh. Mọi hàm trả về THREE.Group; userData.update(t, dt) tạo chuyển động.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, glow, mesh, addOutline, blobShadow, gradientMap, pick, rand } from './toon.js';
import { makeFingerprint, makeBalloon } from './decor.js';
import { SKINS, HAIRS, INK, PARTY, RAINBOW } from './palette.js';

let OUTLINE = true;
/** Máy yếu: bỏ viền nhân vật (đỡ một nửa số draw call). Gọi trước khi dựng cảnh. */
export function setCharacterDetail({ outline = true } = {}) {
  OUTLINE = outline;
}

const SPH = new THREE.SphereGeometry(1, 14, 10);
const SPH_S = new THREE.SphereGeometry(1, 7, 5); // khối nhỏ (mắt, tai, khớp, bàn tay): ít mặt hơn
const CAP = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const tube = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);

/* ─────────────── Người: khung xương ───────────────
 * Cả người là MỘT SkinnedMesh (mỗi khối gắn cứng vào một xương) + một lớp viền, nên mỗi người chỉ tốn 2 draw call.
 * Màu không nằm trong geometry mà theo "ô màu" (slot): geometry dùng chung giữa những người cùng dáng,
 * mỗi người một bảng màu uPal riêng.
 */
const S = { skin: 0, top: 1, bottom: 2, hair: 3, shoe: 4, white: 5, ink: 6, blush: 7, accent: 8, mouth: 9 };
const B = { hips: 1, spine: 2, chest: 3, neck: 4, head: 5, sh: [6, 9], el: [7, 10], hd: [8, 11], th: [12, 15], kn: [13, 16], ft: [14, 17] };
const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 3, 9, 10, 1, 12, 13, 1, 15, 16];
const STRIDE = 1.9; // quãng đường của một chu kỳ bước (2 bước), để chân không trượt

/** Vị trí các khớp ở tư thế đứng thẳng (toạ độ của cả người), cao ≈ 2,5. Nữ vai hẹp, hông rộng hơn. */
function rest(gender) {
  const sw = gender === 'f' ? 0.9 : 1.04;
  const hw = gender === 'f' ? 1.08 : 0.96;
  const ax = 0.29 * sw;
  const lx = 0.11 * hw;
  return {
    sw,
    hw,
    pos: [
      [0, 0, 0], [0, 1.22, 0], [0, 1.34, 0], [0, 1.68, 0], [0, 2.0, 0], [0, 2.1, 0],
      [-ax, 1.94, 0], [-ax, 1.6, 0], [-ax, 1.31, 0], [ax, 1.94, 0], [ax, 1.6, 0], [ax, 1.31, 0],
      [-lx, 1.18, 0], [-lx, 0.64, 0], [-lx, 0.1, 0], [lx, 1.18, 0], [lx, 0.64, 0], [lx, 0.1, 0],
    ],
  };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
/** Thêm một khối vào danh sách: biến đổi, gắn ô màu + xương. line = false: không vẽ viền (chi tiết mặt…). */
function part(list, bone, slot, geo, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}, line = true) {
  if (geo === SPH && (typeof s === 'number' ? s : Math.max(...s)) < 0.08) geo = SPH_S;
  const g = geo.clone();
  g.deleteAttribute('uv');
  g.applyMatrix4(_m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s)));
  const n = g.attributes.position.count;
  const idx = new Uint8Array(n * 4);
  const wt = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    idx[i * 4] = bone;
    wt[i * 4] = 255;
  }
  g.setAttribute('slot', new THREE.BufferAttribute(new Float32Array(n).fill(slot), 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4, true));
  list.push({ g, line });
}

/** Dựng geometry cho một dáng người: gender 'f' | 'm'; outfit 'shirt' | 'blazer' | 'dress' | 'aodai'; hair; glasses. */
function buildShape({ gender, outfit, hair, glasses }) {
  const { sw, hw, pos } = rest(gender);
  const P = [];
  const add = (bone, slot, geo, tr, line) => part(P, bone, slot, geo, tr, line);
  const dress = outfit === 'dress';
  const aodai = outfit === 'aodai';
  const blazer = outfit === 'blazer';
  const leg = dress ? S.skin : aodai ? S.white : S.bottom;
  const lw = aodai ? 1.15 : gender === 'f' ? 0.92 : 1;

  // chân + giày
  for (const k of [0, 1]) {
    const x = pos[B.th[k]][0];
    add(B.th[k], leg, SPH, { p: [x, 1.17, 0], s: 0.098 * lw });
    add(B.th[k], leg, tube(0.098 * lw, 0.076 * lw, 0.54), { p: [x, 0.91, 0] });
    add(B.kn[k], leg, SPH, { p: [x, 0.64, 0], s: 0.076 * lw });
    add(B.kn[k], leg, tube(0.075 * lw, 0.058 * lw, 0.5), { p: [x, 0.39, 0] });
    add(B.ft[k], S.shoe, tube(0.058, 0.062, 0.08), { p: [x, 0.12, 0] });
    add(B.ft[k], S.shoe, SPH, { p: [x, 0.065, 0.05], s: [0.072, 0.062, 0.145] });
  }

  // hông
  add(B.hips, dress ? S.top : leg, SPH, { p: [0, 1.21, 0], s: [0.215 * hw, 0.15, 0.155] });
  if (dress) {
    add(B.hips, S.top, tube(0.2 * hw, 0.42, 0.62, 18), { p: [0, 1.04, 0], s: [1, 1, 0.85] });
    add(B.hips, S.white, new THREE.TorusGeometry(0.42, 0.022, 6, 28), { p: [0, 0.735, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.85, 1] });
  } else if (aodai) {
    // hai tà áo dài trước / sau
    for (const z of [1, -1]) add(B.hips, S.top, BOX, { p: [0, 0.95, z * 0.125], s: [0.3 * hw, 0.8, 0.025] });
  } else {
    add(B.hips, S.shoe, tube(0.207 * hw, 0.207 * hw, 0.05), { p: [0, 1.33, 0], s: [1, 1, 0.75] }); // thắt lưng
  }

  // thân
  add(B.spine, S.top, tube(0.215 * sw, 0.2 * hw, 0.38), { p: [0, 1.52, 0], s: [1, 1, 0.74] });
  add(B.chest, S.top, tube(0.255 * sw, 0.218 * sw, 0.3), { p: [0, 1.83, 0], s: [1, 1, 0.72] });
  add(B.chest, S.top, SPH, { p: [0, 1.965, 0], s: [0.285 * sw, 0.085, 0.185] });
  if (gender === 'f' && !blazer) add(B.chest, S.top, SPH, { p: [0, 1.81, 0.085], s: [0.19 * sw, 0.085, 0.1] });
  if (blazer) {
    add(B.chest, S.white, BOX, { p: [0, 1.86, 0.168], r: [-0.1, 0, 0], s: [0.11, 0.26, 0.02] }, false);
    add(B.chest, S.accent, BOX, { p: [0, 1.83, 0.181], r: [-0.1, 0, 0], s: [0.04, 0.22, 0.012] }, false);
    for (const sx of [-1, 1]) add(B.chest, S.top, BOX, { p: [sx * 0.07, 1.86, 0.174], r: [-0.1, 0, sx * 0.35], s: [0.035, 0.3, 0.02] }, false);
  } else if (outfit === 'shirt') {
    add(B.chest, S.white, BOX, { p: [0, 1.82, 0.168], s: [0.03, 0.3, 0.012] }, false);
  }

  // cổ + cổ áo
  add(B.neck, S.skin, tube(0.056, 0.062, 0.16), { p: [0, 2.07, 0] });
  if (aodai) add(B.neck, S.top, tube(0.07, 0.072, 0.09), { p: [0, 2.03, 0] });
  else if (!dress) add(B.neck, S.white, tube(0.072, 0.09, 0.06), { p: [0, 2.0, 0] });

  // đầu + mặt
  const H = B.head;
  add(H, S.skin, SPH, { p: [0, 2.3, 0], s: [0.158, 0.19, 0.172] });
  add(H, S.skin, SPH, { p: [0, 2.21, 0.035], s: [0.12, 0.1, 0.12] });
  for (const sx of [-1, 1]) {
    add(H, S.skin, SPH, { p: [sx * 0.158, 2.29, -0.005], s: [0.028, 0.045, 0.022] });
    add(H, S.ink, SPH, { p: [sx * 0.058, 2.315, 0.152], s: [0.021, 0.029, 0.012] }, false);
    add(H, S.white, SPH, { p: [sx * 0.058 + 0.007, 2.326, 0.163], s: 0.007 }, false);
    add(H, S.hair, BOX, { p: [sx * 0.06, 2.372, 0.158], r: [0, 0, -sx * 0.12], s: [0.055, 0.012, 0.01] }, false);
    add(H, S.blush, SPH, { p: [sx * 0.095, 2.25, 0.135], s: [0.03, 0.017, 0.01] }, false);
  }
  add(H, S.skin, SPH, { p: [0, 2.27, 0.172], s: [0.022, 0.03, 0.022] }, false);
  add(H, S.mouth, new THREE.TorusGeometry(0.028, 0.007, 4, 10, Math.PI), { p: [0, 2.222, 0.158], r: [0, 0, Math.PI] }, false);
  if (glasses) {
    for (const sx of [-1, 1]) add(H, S.ink, new THREE.TorusGeometry(0.036, 0.0065, 4, 14), { p: [sx * 0.058, 2.315, 0.17] }, false);
    add(H, S.ink, BOX, { p: [0, 2.322, 0.175], s: [0.045, 0.008, 0.008] }, false);
  }

  // tóc: lớp chỏm chung + kiểu riêng
  add(H, S.hair, CAP, { p: [0, 2.32, -0.012], r: [-0.45, 0, 0], s: [0.172, 0.2, 0.188] });
  if (hair === 'short' || hair === 'side' || hair === 'ponytail' || hair === 'bun') add(H, S.hair, SPH, { p: [0, 2.27, -0.06], s: [0.155, 0.15, 0.13] });
  if (hair === 'side') add(H, S.hair, SPH, { p: [0.05, 2.41, 0.12], r: [0, 0, 0.25], s: [0.12, 0.04, 0.06] });
  if (hair === 'bob' || hair === 'long') add(H, S.hair, SPH, { p: [0, 2.27, -0.04], s: [0.188, 0.17, 0.17] });
  if (hair === 'long') add(H, S.hair, SPH, { p: [0, 2.1, -0.1], s: [0.17, 0.26, 0.08] });
  if (hair === 'ponytail') {
    add(H, S.accent, SPH, { p: [0, 2.36, -0.19], s: 0.035 });
    add(H, S.hair, new THREE.CapsuleGeometry(0.05, 0.22, 4, 8), { p: [0, 2.2, -0.23], r: [0.3, 0, 0] });
  }
  if (hair === 'bun') add(H, S.hair, SPH, { p: [0, 2.5, -0.1], s: 0.085 });

  // tay: vai → khuỷu → bàn tay
  const sleeve = blazer || aodai;
  for (const k of [0, 1]) {
    const sx = k ? 1 : -1;
    const x = pos[B.sh[k]][0];
    const up = dress ? S.skin : S.top;
    const lo = sleeve ? S.top : S.skin;
    add(B.sh[k], S.top, SPH, { p: [x, 1.94, 0], s: 0.078 });
    add(B.sh[k], up, tube(0.066, 0.058, 0.34), { p: [x, 1.77, 0] });
    if (!sleeve && !dress) add(B.sh[k], S.top, tube(0.072, 0.068, 0.12), { p: [x, 1.66, 0] }); // tay áo xắn
    add(B.el[k], lo, SPH, { p: [x, 1.6, 0], s: 0.058 });
    add(B.el[k], lo, tube(0.056, 0.045, 0.28), { p: [x, 1.45, 0] });
    if (blazer) add(B.el[k], S.white, tube(0.05, 0.05, 0.03), { p: [x, 1.315, 0] });
    add(B.hd[k], S.skin, SPH, { p: [x, 1.245, 0.005], s: [0.04, 0.068, 0.055] });
    add(B.hd[k], S.skin, SPH, { p: [x - sx * 0.005, 1.275, 0.045], s: [0.017, 0.034, 0.017] });
  }

  return { geo: mergeGeometries(P.map((q) => q.g)), lineParts: P.filter((q) => q.line).map((q) => q.g), hull: null };
}

/** Lớp viền: cùng các khối, phình ra theo pháp tuyến, vẽ mặt sau màu mực. */
function hullOf(shape) {
  if (!shape.hull) {
    const g = mergeGeometries(shape.lineParts);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.02, p.getY(i) + n.getY(i) * 0.02, p.getZ(i) + n.getZ(i) * 0.02);
    g.deleteAttribute('slot');
    shape.hull = g;
    shape.lineParts = null;
  }
  return shape.hull;
}

const shapes = new Map();
function shapeFor(o) {
  const key = `${o.gender}|${o.outfit}|${o.hair}|${o.glasses ? 1 : 0}`;
  let sh = shapes.get(key);
  if (!sh) shapes.set(key, (sh = buildShape(o)));
  return sh;
}

const hullMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
/** Mỗi người một material (chung một chương trình shader): màu lấy từ uPal[slot]. */
function onPersonCompile(sh) {
  sh.uniforms.uPal = { value: this.userData.pal };
  sh.vertexShader = 'attribute float slot;\nuniform vec3 uPal[10];\n' + sh.vertexShader.replace('#include <color_vertex>', 'vColor = uPal[int(slot + 0.5)];');
}
function personMat(o) {
  const m = new THREE.MeshToonMaterial({ gradientMap, vertexColors: true });
  m.userData.pal = [o.skin, o.color, o.pants, o.hairColor, o.shoes, '#ffffff', INK, '#ff9db0', o.accent, '#c43b5c'].map((c) => new THREE.Color(c));
  m.onBeforeCompile = onPersonCompile;
  m.customProgramCacheKey = () => 'person-v1';
  return m;
}

/** Ngoại hình ngẫu nhiên; `color` là sắc chủ đạo của trang phục. */
export function randomLook(color = pick(PARTY)) {
  const gender = Math.random() < 0.5 ? 'f' : 'm';
  const outfit = gender === 'f' ? pick(['dress', 'dress', 'shirt', 'blazer', 'aodai']) : pick(['shirt', 'shirt', 'blazer']);
  return {
    gender,
    outfit,
    hair: gender === 'f' ? pick(['bob', 'ponytail', 'bun', 'long']) : pick(['short', 'side', 'short']),
    color,
    skin: pick(SKINS),
    hairColor: pick(HAIRS),
    pants: outfit === 'aodai' ? '#ffffff' : pick(['#26324f', '#3b3f4a', '#f4f1ea', '#1f2a44']),
    shoes: pick(['#2a2230', '#5a3a2a', '#ffffff', '#1d1d24']),
    accent: pick(PARTY),
    glasses: Math.random() < 0.2,
  };
}

/* ─────────────── Người: hoạt cảnh ───────────────
 * Mỗi tư thế ghi góc khớp vào một mảng kênh; animator chuyển mượt giữa các tư thế.
 */
const NC = 23;
const [BOB, HRY, HRZ, SRX, SRY, CRZ, HDX, HDY, HDZ, A0X, A0Z, A0E, A1X, A1Z, A1E, L0X, L0Z, L0K, L1X, L1Z, L1K, F0, F1] = [...Array(NC).keys()];

const POSES = {
  idle(o, t) {
    o[BOB] = Math.sin(t * 1.8) * 0.006;
    o[HRZ] = Math.sin(t * 0.45) * 0.03;
    o[CRZ] = -o[HRZ] * 0.8;
    o[SRX] = 0.03;
    o[HDY] = Math.sin(t * 0.37) * 0.35;
    o[HDX] = Math.sin(t * 0.61) * 0.05;
    o[A0Z] = o[A1Z] = 0.1;
    o[A0X] = Math.sin(t * 1.8) * 0.03;
    o[A1X] = -o[A0X];
    o[A0E] = o[A1E] = 0.2;
  },
  // p: pha bước chân (do người đi cập nhật theo quãng đường)
  walk(o, t, p) {
    const s = Math.sin(p);
    const c = Math.cos(p);
    o[L0X] = s * 0.45;
    o[L1X] = -s * 0.45;
    o[L0K] = 0.1 + Math.max(0, -c) * 0.8;
    o[L1K] = 0.1 + Math.max(0, c) * 0.8;
    o[F0] = -(o[L0X] + o[L0K]) * 0.7;
    o[F1] = -(o[L1X] + o[L1K]) * 0.7;
    o[A0X] = -o[L0X] * 0.9;
    o[A1X] = -o[L1X] * 0.9;
    o[A0Z] = o[A1Z] = 0.08;
    o[A0E] = o[A1E] = 0.35;
    o[BOB] = (Math.abs(c) - 1) * 0.1;
    o[HRY] = s * 0.12;
    o[SRY] = -s * 0.18;
    o[SRX] = 0.06;
    o[HRZ] = c * 0.03;
  },
  wave(o, t) {
    POSES.idle(o, t);
    o[A1Z] = 2.5 + Math.sin(t * 8) * 0.3;
    o[A1X] = -0.2;
    o[A1E] = 0.5;
    o[HDZ] = 0.1;
    o[HDY] = 0;
    o[CRZ] = -0.06;
  },
  wave0(o, t) {
    POSES.idle(o, t);
    o[A0Z] = 2.5 + Math.sin(t * 8) * 0.3;
    o[A0X] = -0.2;
    o[A0E] = 0.5;
    o[HDZ] = -0.1;
    o[HDY] = 0;
    o[CRZ] = 0.06;
  },
  cheer(o, t) {
    const b = t * 5.2;
    o[BOB] = Math.abs(Math.sin(b * 0.5)) * 0.09;
    o[A0Z] = 2.7 + Math.sin(b) * 0.15;
    o[A1Z] = 2.7 + Math.sin(b + 1) * 0.15;
    o[A0X] = o[A1X] = -0.1;
    o[A0E] = o[A1E] = 0.25;
    o[HDX] = -0.12;
    o[SRX] = -0.04;
  },
  clap(o, t) {
    POSES.idle(o, t);
    const k = 0.5 + 0.5 * Math.sin(t * 11);
    o[A0X] = o[A1X] = -1.0;
    o[A0E] = o[A1E] = 1.2;
    o[A0Z] = o[A1Z] = -0.42 + k * 0.3;
    o[BOB] = Math.abs(Math.sin(t * 5.5)) * 0.02;
    o[HDY] = 0;
    o[HDX] = Math.sin(t * 5.5) * 0.05;
  },
  dance(o, t) {
    const b = t * 4.2;
    const s = Math.sin(b);
    o[BOB] = Math.abs(s) * 0.06;
    o[HRZ] = s * 0.1;
    o[CRZ] = -s * 0.14;
    o[HDZ] = s * 0.12;
    o[A0Z] = 1.0 + s * 0.6;
    o[A1Z] = 1.0 - s * 0.6;
    o[A0E] = o[A1E] = 1.4;
    o[A0X] = o[A1X] = -0.35;
    o[SRY] = Math.sin(b * 0.5) * 0.3;
    o[L0K] = o[L1K] = 0.15;
    o[L0X] = o[L1X] = -0.08;
    o[F0] = o[F1] = -0.07;
  },
  dance2(o, t) {
    const b = t * 3;
    const s = Math.sin(b);
    o[BOB] = Math.abs(Math.cos(b)) * 0.04;
    o[HRZ] = s * 0.08;
    o[A1Z] = 1.6 + s * 1.0;
    o[A1X] = -0.3;
    o[A1E] = 0.2;
    o[A0Z] = 0.35;
    o[A0X] = 0.25;
    o[A0E] = 1.7;
    o[HDY] = s * 0.25;
    o[HDZ] = -s * 0.08;
  },
  holdHands(o, t) {
    const b = t * 2.6;
    o[BOB] = Math.abs(Math.sin(b)) * 0.06;
    o[A0Z] = o[A1Z] = 1.2 + Math.sin(b * 2) * 0.06;
    o[A0X] = o[A1X] = -0.2;
    o[A0E] = o[A1E] = 0.15;
    o[HDX] = -0.05;
    o[HRZ] = Math.sin(b * 0.5) * 0.05;
  },
  talk(o, t) {
    POSES.idle(o, t);
    o[A1X] = -0.85;
    o[A1Z] = -0.3;
    o[A1E] = 2.1;
    o[A0X] = -0.5 + Math.sin(t * 2.1) * 0.3;
    o[A0Z] = 0.3;
    o[A0E] = 0.9 + Math.sin(t * 1.3) * 0.3;
    o[HDY] = Math.sin(t * 0.8) * 0.4;
  },
  flag(o, t) {
    POSES.idle(o, t);
    o[A1Z] = 2.35 + Math.sin(t * 5) * 0.35;
    o[A1E] = 0.15;
    o[BOB] = Math.abs(Math.sin(t * 2.5)) * 0.04;
    o[HDX] = -0.08;
    o[HDY] = 0;
  },
};
// người cầm bóng bay: tay phải giữ dây, nên đổi các động tác cần tay phải
const BALLOON_ACT = { wave: 'wave0', clap: 'wave0', cheer: 'wave0', dance2: 'dance', flag: 'wave0', talk: 'idle', holdHands: 'idle' };

function applyPose(r, c) {
  r.hips.position.y = r.hipsY + c[BOB];
  r.hips.rotation.set(0, c[HRY], c[HRZ]);
  r.spine.rotation.set(c[SRX], c[SRY], 0);
  r.chest.rotation.set(0, 0, c[CRZ]);
  r.head.rotation.set(c[HDX], c[HDY], c[HDZ]);
  r.sh[0].rotation.set(c[A0X], 0, -c[A0Z]);
  r.el[0].rotation.x = -c[A0E];
  r.sh[1].rotation.set(c[A1X], 0, c[A1Z]);
  r.el[1].rotation.x = -c[A1E];
  r.th[0].rotation.set(c[L0X], 0, -c[L0Z]);
  r.kn[0].rotation.x = c[L0K];
  r.ft[0].rotation.x = c[F0];
  r.th[1].rotation.set(c[L1X], 0, c[L1Z]);
  r.kn[1].rotation.x = c[L1K];
  r.ft[1].rotation.x = c[F1];
}

const BRACELET = new THREE.TorusGeometry(0.062, 0.02, 8, 18);
const POLE = new THREE.CylinderGeometry(0.016, 0.016, 1.4, 6);
const FLAG = new THREE.PlaneGeometry(0.55, 0.36);
const MIC = new THREE.CylinderGeometry(0.024, 0.018, 0.2, 8);
const flagMats = new Map();
const flagMat = (c) => flagMats.get(c) || flagMats.set(c, toon(c, { side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.3 })).get(c);

/**
 * Một đồng nghiệp đi tiệc. Mọi tham số đều tuỳ chọn (thiếu thì chọn ngẫu nhiên):
 * color (sắc áo), gender, outfit, hair, hairColor, skin, pants, shoes, accent, glasses,
 * prop: 'bracelet' (vòng tay phát sáng) | 'flag' | 'balloon' | 'mic' | null,
 * act: động tác ban đầu (idle, walk, wave, cheer, clap, dance, dance2, holdHands, talk, flag),
 * phase: lệch thời gian (cùng phase = cùng nhịp), scale.
 * userData.act đổi động tác; userData.step(d) tiến chu kỳ bước khi di chuyển quãng d.
 */
export function makePerson(opts = {}) {
  const o = randomLook(opts.color);
  for (const k in opts) if (opts[k] !== undefined) o[k] = opts[k];
  const shape = shapeFor(o);

  const { pos } = rest(o.gender);
  const bones = pos.map(() => new THREE.Bone());
  bones.forEach((b, i) => {
    const pi = PARENT[i];
    const pp = pi < 0 ? [0, 0, 0] : pos[pi];
    b.position.set(pos[i][0] - pp[0], pos[i][1] - pp[1], pos[i][2] - pp[2]);
    if (pi >= 0) bones[pi].add(b);
  });

  const g = new THREE.Group();
  const body = new THREE.SkinnedMesh(shape.geo, personMat(o));
  body.add(bones[0]);
  g.add(body);
  const skinned = [body];
  if (OUTLINE) {
    const hull = new THREE.SkinnedMesh(hullOf(shape), hullMat);
    g.add(hull);
    skinned.push(hull);
  }
  g.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skinned.forEach((m) => m.bind(skeleton));

  const hand = bones[B.hd[1]];
  let float = null;
  if (o.prop === 'bracelet') {
    hand.add(mesh(BRACELET, glow(o.color, 2.2), { p: [0, 0.01, 0], r: [Math.PI / 2, 0, 0] }));
  } else if (o.prop === 'flag') {
    hand.add(mesh(POLE, toon('#7a4a1a'), { p: [0, -0.5, 0.03] }));
    hand.add(mesh(FLAG, flagMat(o.color), { p: [0.28, -1.0, 0.03] }));
  } else if (o.prop === 'mic') {
    hand.add(mesh(MIC, toon('#333344'), { p: [0, -0.1, 0.03] }));
    hand.add(mesh(SPH, toon('#c8ccd6'), { p: [0, -0.22, 0.03], s: 0.045 }));
  } else if (o.prop === 'balloon') {
    float = makeBalloon(o.accent, 0.8);
    g.add(float);
  }

  g.add(blobShadow(1.1));
  g.scale.setScalar(o.scale ?? 1);

  const rig = {
    hips: bones[B.hips],
    hipsY: bones[B.hips].position.y,
    spine: bones[B.spine],
    chest: bones[B.chest],
    head: bones[B.head],
    sh: B.sh.map((i) => bones[i]),
    el: B.el.map((i) => bones[i]),
    th: B.th.map((i) => bones[i]),
    kn: B.kn.map((i) => bones[i]),
    ft: B.ft.map((i) => bones[i]),
  };
  const cur = new Float32Array(NC);
  const tgt = new Float32Array(NC);
  const phase = o.phase ?? rand(0, 20);
  const v = new THREE.Vector3();
  let first = true;
  const ud = g.userData;
  ud.look = o;
  ud.act = o.act ?? (o.prop === 'flag' ? 'flag' : o.prop === 'mic' ? 'talk' : 'idle');
  ud.walkPhase = rand(0, 6);
  ud.step = (d) => (ud.walkPhase += (d / STRIDE) * Math.PI * 2);
  ud.update = (t, dt = 1 / 60) => {
    const tt = t + phase;
    let act = ud.act;
    if (float) act = BALLOON_ACT[act] || act;
    tgt.fill(0);
    (POSES[act] || POSES.idle)(tgt, tt, ud.walkPhase);
    if (float) {
      tgt[A1X] = -0.55;
      tgt[A1Z] = 0.15;
      tgt[A1E] = 1.2;
    }
    // hai chân giữ thẳng đứng khi hông nghiêng
    tgt[L0Z] += tgt[HRZ];
    tgt[L1Z] -= tgt[HRZ];
    const k = first ? 1 : 1 - Math.exp(-dt * 8);
    first = false;
    for (let i = 0; i < NC; i++) cur[i] += (tgt[i] - cur[i]) * k;
    applyPose(rig, cur);
    if (float) {
      hand.getWorldPosition(v);
      g.worldToLocal(v);
      float.position.copy(v);
      float.rotation.z = Math.sin(tt * 1.3) * 0.12;
    }
  };
  return g;
}

/* ─────────────── Robot Key Moment ─────────────── */

/** Mắt robot vẽ trên canvas: 'open' | 'blink' | 'happy'. Chỉ vẽ lại khi đổi trạng thái. */
function robotEyes() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  let last = '';
  const draw = (mode) => {
    if (mode === last) return;
    last = mode;
    g.shadowBlur = 0;
    g.fillStyle = '#0f1830';
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = g.strokeStyle = '#7ff4ff';
    g.shadowColor = '#22d3ee';
    g.shadowBlur = 16;
    for (const x of [80, 176]) {
      g.beginPath();
      if (mode === 'happy') {
        g.lineWidth = 11;
        g.lineCap = 'round';
        g.arc(x, 62, 22, Math.PI * 1.12, Math.PI * 1.88);
        g.stroke();
      } else if (mode === 'blink') {
        g.roundRect(x - 22, 44, 44, 8, 4);
        g.fill();
      } else {
        g.roundRect(x - 17, 22, 34, 50, 17);
        g.fill();
      }
    }
    tex.needsUpdate = true;
  };
  draw('open');
  return { tex, draw };
}

/**
 * Robot Key Moment: thân trắng bo tròn trên đế 3 bánh, màn hình ngực có vân tay đa sắc,
 * tay 2 khớp, mắt LED biết chớp và cười. userData.moving / present do walkers.patrol điều khiển;
 * userData.drive(d) quay bánh xe theo quãng đường.
 */
export function makeRobot() {
  const g = new THREE.Group();
  const shell = toon('#f4f7ff');
  const dark = toon('#26324f');
  const metal = toon('#9aa6c2');
  const noLine = (m) => {
    m.traverse((o) => (o.userData.noOutline = true));
    return m;
  };

  // bánh xe (ngoài nhóm body để không nhún theo thân)
  const wheels = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 3;
    const w = new THREE.Group();
    w.position.set(Math.sin(a) * 0.62, 0.26, Math.cos(a) * 0.62);
    w.add(mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.2, 18), dark, { r: [0, 0, Math.PI / 2] }));
    for (const sx of [-1, 1]) {
      w.add(mesh(BOX, metal, { p: [sx * 0.105, 0, 0], s: [0.02, 0.36, 0.07] }));
      w.add(mesh(BOX, metal, { p: [sx * 0.105, 0, 0], s: [0.02, 0.07, 0.36] }));
    }
    g.add(w);
    wheels.push(w);
  }

  const body = new THREE.Group();
  g.add(body);
  body.add(mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.5, 32), dark, { p: [0, 0.68, 0] }));
  body.add(noLine(mesh(new THREE.TorusGeometry(1.0, 0.06, 8, 48), glow('#22d3ee', 1.8), { p: [0, 0.6, 0], r: [Math.PI / 2, 0, 0] })));

  const torso = new THREE.Group();
  torso.position.y = 0.95;
  body.add(torso);
  torso.add(mesh(new THREE.CapsuleGeometry(1.05, 1.0, 10, 28), shell, { p: [0, 1.3, 0] }));
  // đai 6 sắc quanh eo
  const arc = (Math.PI * 2) / RAINBOW.length;
  RAINBOW.forEach((col, i) => torso.add(noLine(mesh(new THREE.TorusGeometry(1.06, 0.06, 6, 20, arc * 0.94), glow(col, 1.6), { p: [0, 0.62, 0], r: [Math.PI / 2, 0, i * arc] }))));
  // màn hình ngực cong + vân tay
  torso.add(noLine(mesh(new THREE.CylinderGeometry(1.065, 1.065, 1.25, 24, 1, true, -0.62, 1.24), toon('#0f1830', { side: THREE.DoubleSide }), { p: [0, 1.38, 0] })));
  const print = makeFingerprint(0.55, 8, 2);
  print.position.set(0, 1.38, 1.1);
  torso.add(noLine(print));

  // tay
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(sx * 1.12, 2.05, 0);
    torso.add(sh);
    sh.add(mesh(SPH, dark, { s: 0.26 }));
    sh.add(mesh(new THREE.CapsuleGeometry(0.16, 0.5, 6, 14), shell, { p: [0, -0.42, 0] }));
    const el = new THREE.Group();
    el.position.y = -0.8;
    sh.add(el);
    el.add(mesh(SPH, dark, { s: 0.15 }));
    el.add(mesh(new THREE.CapsuleGeometry(0.14, 0.42, 6, 14), shell, { p: [0, -0.36, 0] }));
    for (const k of [-1, 1]) el.add(mesh(BOX, dark, { p: [k * 0.07, -0.78, 0], r: [0, 0, k * 0.2], s: [0.06, 0.2, 0.16] }));
    sh.rotation.z = sx * 0.22;
    arms.push({ sh, el, sx });
  }

  // cổ + đầu
  torso.add(mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.35, 16), dark, { p: [0, 2.95, 0] }));
  const head = new THREE.Group();
  head.position.y = 3.35;
  torso.add(head);
  head.add(mesh(SPH, shell, { s: [0.85, 0.68, 0.75] }));
  const eyes = robotEyes();
  head.add(noLine(mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.46, 24, 1, true, -0.7, 1.4), new THREE.MeshBasicMaterial({ map: eyes.tex, toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) }))));
  for (const sx of [-1, 1]) head.add(noLine(mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 16), glow('#ff3d9a', 1.8), { p: [sx * 0.84, 0, 0], r: [0, 0, Math.PI / 2] })));
  head.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.4, 8), dark, { p: [0, 0.82, 0] }));
  const tip = noLine(mesh(new THREE.SphereGeometry(0.1, 12, 8), glow('#ff3d9a', 2.4), { p: [0, 1.05, 0] }));
  head.add(tip);

  if (OUTLINE) addOutline(g, 0.03);
  g.add(blobShadow(2.6));

  const ud = g.userData;
  ud.moving = false;
  ud.present = false;
  ud.drive = (d) => wheels.forEach((w) => (w.rotation.x += d / 0.26));
  let lean = 0;
  let wave = 0;
  ud.update = (t, dt = 1 / 60) => {
    const k = 1 - Math.exp(-dt * 5);
    body.position.y = Math.sin(t * 2.2) * 0.03;
    lean += ((ud.moving ? 0.07 : 0) - lean) * k;
    wave += ((ud.present ? 1 : 0) - wave) * k;
    torso.rotation.x = lean;
    head.rotation.y = (1 - wave) * Math.sin(t * 0.7) * 0.45;
    head.rotation.z = wave * Math.sin(t * 2) * 0.08;
    for (const a of arms) {
      const swing = ud.moving ? Math.sin(t * 3 + (a.sx > 0 ? Math.PI : 0)) * 0.25 : Math.sin(t * 1.2) * 0.05;
      a.sh.rotation.x = swing * (1 - wave);
      a.sh.rotation.z = a.sx * 0.22;
      a.el.rotation.x = -0.25;
    }
    // chào: tay phải vẫy, tay trái đưa về phía màn hình ngực
    arms[1].sh.rotation.z += wave * (2.3 + Math.sin(t * 7) * 0.3);
    arms[1].el.rotation.x -= wave * 0.3;
    arms[0].sh.rotation.x -= wave * 0.7;
    arms[0].el.rotation.x -= wave * 0.9;
    eyes.draw(ud.present ? 'happy' : t % 3.4 < 0.13 ? 'blink' : 'open');
    print.scale.setScalar(1 + wave * (0.08 + Math.sin(t * 6) * 0.04));
    tip.material.color.setHSL((t * 0.15) % 1, 1, 0.6).multiplyScalar(2.2);
  };
  return g;
}

/** Cúp vinh danh "Sắc Màu Tỏa Sáng". */
export function makeTrophy(scale = 1) {
  const g = new THREE.Group();
  const gold = toon('#ffc93c', { emissive: '#a86b00', emissiveIntensity: 0.45 });
  g.add(mesh(BOX, toon('#26324f'), { p: [0, 0.3, 0], s: [1, 0.6, 1] }));
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 16);
  g.add(mesh(cyl, gold, { p: [0, 0.85, 0], s: [0.12, 0.5, 0.12] }));
  g.add(mesh(new THREE.CylinderGeometry(0.7, 0.25, 1, 24), gold, { p: [0, 1.6, 0] }));
  for (const sx of [-1, 1]) g.add(mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 20, Math.PI), gold, { p: [sx * 0.72, 1.65, 0], r: [0, 0, sx * -Math.PI / 2] }));
  const star = mesh(new THREE.OctahedronGeometry(0.28), glow('#fff2a8', 2.2), { p: [0, 2.5, 0] });
  g.add(star);
  if (OUTLINE) addOutline(g, 0.03);
  g.scale.setScalar(scale);
  g.userData.update = (t) => {
    star.rotation.y = t * 2;
    star.position.y = 2.5 + Math.sin(t * 2) * 0.1;
  };
  return g;
}
