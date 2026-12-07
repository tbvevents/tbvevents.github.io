// Nhân vật cho "Turn Up The Colors": đồng nghiệp đi tiệc (có khung xương, đi lại, vẫy tay, nhảy…),
// robot Key Moment, cúp vinh danh. Mọi hàm trả về THREE.Group; userData.update(t, dt) tạo chuyển động.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, glow, mesh, addOutline, blobShadow, gradientMap, pick, rand } from './toon.js';
import { makeFingerprint, makeBalloon } from './decor.js';
import { SKINS, HAIRS, INK, PARTY, RAINBOW } from './palette.js';

let OUTLINE = true;
let LOD = 'auto';
let NEAR = 30;
/**
 * Vị trí camera (scene.js chép vào mỗi khung): người ở gần dùng bản chi tiết (mặt, tóc lọn, ngón tay),
 * ở xa dùng bản đơn giản.
 */
export const CHAR_CAM = new THREE.Vector3(0, 1e5, 0);
/**
 * Gọi trước khi dựng cảnh. outline = false: bỏ viền (đỡ một nửa draw call);
 * lod: 'auto' (gần chi tiết, xa đơn giản) | 'lo' (luôn đơn giản, cho máy yếu); near: khoảng cách đổi bản.
 */
export function setCharacterDetail({ outline = true, lod = 'auto', near = 30 } = {}) {
  OUTLINE = outline;
  LOD = lod;
  NEAR = near;
}

const SPH = new THREE.SphereGeometry(1, 14, 10);
const SPH_S = new THREE.SphereGeometry(1, 7, 5); // khối nhỏ (mắt, tai, khớp, bàn tay): ít mặt hơn
const SPH_M = new THREE.SphereGeometry(1, 10, 8);
const CAP = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const tube = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const lathe = (prof, seg = 12) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg, Math.PI);
const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t) => t * t * (3 - 2 * t);

/* ─────────────── Người: khung xương ───────────────
 * Cả người là MỘT SkinnedMesh + một lớp viền, nên mỗi người chỉ tốn 2 draw call.
 * Màu không nằm trong geometry mà theo "ô màu" (slot): geometry dùng chung giữa những người cùng dáng,
 * mỗi người một bảng màu uPal riêng. Ở khớp (khuỷu, gối, eo, cổ) đỉnh chia trọng số cho hai xương nên gập mềm.
 */
const S = { skin: 0, top: 1, bottom: 2, hair: 3, shoe: 4, white: 5, ink: 6, blush: 7, accent: 8, mouth: 9, iris: 10, lip: 11, shade: 12, hairHi: 13, sole: 14 };
const NPAL = 15;
const B = {
  hips: 1, spine: 2, chest: 3, neck: 4, head: 5, sh: [6, 9], el: [7, 10], hd: [8, 11], th: [12, 15], kn: [13, 16], ft: [14, 17],
  jaw: 18, mouth: 19, lids: 20, gaze: 21, tail: 22,
};
const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 3, 9, 10, 1, 12, 13, 1, 15, 16, 5, 5, 5, 5, 5];
const STRIDE = 1.9; // quãng đường của một chu kỳ bước (2 bước), để chân không trượt

// đầu: tâm + bán trục; mặt nằm ở +z
const HC = [0, 2.3, 0.005];
const HS = [0.15, 0.185, 0.165];
const EYE = { x: 0.056, y: 0.012 };
const MOUTH_Y = -0.09;

/** Vị trí các khớp ở tư thế đứng thẳng (toạ độ của cả người), cao ≈ 2,5. Nữ vai hẹp, hông rộng hơn. */
function rest(gender, hair) {
  const sw = gender === 'f' ? 0.9 : 1.04;
  const hw = gender === 'f' ? 1.08 : 0.96;
  const ax = 0.29 * sw;
  const lx = 0.11 * hw;
  const tail = hair === 'ponytail' ? [0, HC[1] + 0.07, -0.165] : hair === 'long' ? [0, HC[1], -0.15] : [0, HC[1], -0.1];
  return {
    sw,
    hw,
    pos: [
      [0, 0, 0], [0, 1.22, 0], [0, 1.34, 0], [0, 1.68, 0], [0, 2.0, 0], [0, 2.1, 0],
      [-ax, 1.94, 0], [-ax, 1.6, 0], [-ax, 1.31, 0], [ax, 1.94, 0], [ax, 1.6, 0], [ax, 1.31, 0],
      [-lx, 1.18, 0], [-lx, 0.64, 0], [-lx, 0.1, 0], [lx, 1.18, 0], [lx, 0.64, 0], [lx, 0.1, 0],
      [0, HC[1] + MOUTH_Y - 0.012, 0.14], [0, HC[1] + MOUTH_Y + 0.006, 0.145], [0, HC[1] + EYE.y + 0.037, 0.15], [0, HC[1] + EYE.y, 0.16], tail,
    ],
  };
}

/** Trọng số theo chiều cao (tư thế đứng thẳng): list = [[xương, y], …] tăng dần, giữa hai mốc thì hoà dần. */
function chainW(list) {
  return (x, y) => {
    if (y <= list[0][1]) return [[list[0][0], 1]];
    for (let i = 0; i < list.length - 1; i++) {
      const [b0, y0] = list[i];
      const [b1, y1] = list[i + 1];
      if (y <= y1) {
        const t = smooth(clamp01((y - y0) / (y1 - y0)));
        return [[b0, 1 - t], [b1, t]];
      }
    }
    return [[list[list.length - 1][0], 1]];
  };
}

/** Pháp tuyến mượt, kể cả ở đường nối (các đỉnh trùng vị trí dùng chung pháp tuyến). */
function smoothNormals(g) {
  g.computeVertexNormals();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const map = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    const a = map.get(k);
    if (a) a.push(i);
    else map.set(k, [i]);
  }
  const v = new THREE.Vector3();
  for (const ids of map.values()) {
    if (ids.length < 2) continue;
    v.set(0, 0, 0);
    for (const i of ids) v.x += n.getX(i), v.y += n.getY(i), v.z += n.getZ(i);
    v.normalize();
    for (const i of ids) n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
/**
 * Thêm một khối vào danh sách: biến đổi, gắn ô màu + xương. bone: số (gắn cứng) hoặc hàm (x, y, z) → [[xương, trọng số], …].
 * Geometry có sẵn thuộc tính slot (tóc có vệt sáng) thì giữ. line = false: không vẽ viền (chi tiết mặt…).
 */
function part(list, bone, slot, geo, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}, line = true) {
  if (geo === SPH && (typeof s === 'number' ? s : Math.max(...s)) < 0.08) geo = SPH_S;
  const g = geo.clone();
  if (g.attributes.uv) g.deleteAttribute('uv');
  g.applyMatrix4(_m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s)));
  const n = g.attributes.position.count;
  const pos = g.attributes.position;
  const idx = new Uint8Array(n * 4);
  const wt = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    if (typeof bone === 'number') {
      idx[i * 4] = bone;
      wt[i * 4] = 255;
    } else {
      const ws = bone(pos.getX(i), pos.getY(i), pos.getZ(i));
      let left = 255;
      ws.forEach(([b, w], k) => {
        const q = k === ws.length - 1 ? left : Math.round(w * 255);
        idx[i * 4 + k] = b;
        wt[i * 4 + k] = q;
        left -= q;
      });
    }
  }
  if (!g.attributes.slot) g.setAttribute('slot', new THREE.BufferAttribute(new Float32Array(n).fill(slot), 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4, true));
  list.push({ g, line });
}

/** Bản đơn giản (ở xa / máy yếu): khối cầu + ống, mặt chấm. */
function buildLo({ gender, outfit, hair, glasses }) {
  const { sw, hw, pos } = rest(gender, hair);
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

/* ─────────────── Bản chi tiết: đầu nắn, mặt hoạt hình 3D, tóc chia lọn ─────────────── */

/** Nắn một điểm trên cầu đơn vị thành đầu người: hàm dưới thon, cằm, gò má, mặt phẳng hơn, gáy tròn. */
function sculpt(ux, uy, uz, out) {
  const low = Math.max(0, -uy);
  let x = ux * (0.94 - 0.17 * low * low);
  let z = uz;
  if (z > 0) {
    z *= 1 - 0.05 * low;
    if (z > 0.55) z = 0.55 + (z - 0.55) * 0.8;
    if (uy < -0.55) z += 0.07 * (-uy - 0.55) * uz; // cằm
    x *= 1 + 0.06 * Math.exp(-((uy + 0.3) ** 2) / 0.04) * uz; // gò má
  } else z *= 1.05 - 0.15 * low;
  out[0] = x * HS[0];
  out[1] = uy * HS[1];
  out[2] = z * HS[2];
}
function headGeo(seg) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  g.rotateY(-Math.PI / 2); // đường nối ra sau gáy
  const p = g.attributes.position;
  const o = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    sculpt(p.getX(i), p.getY(i), p.getZ(i), o);
    p.setXYZ(i, o[0], o[1], o[2]);
  }
  return smoothNormals(g);
}
/** z của mặt trước đầu tại (x, y) (so với tâm đầu): để đặt mắt, mũi, miệng sát da. */
function fz(x, y) {
  const ny = y / HS[1];
  const nx = x / (HS[0] * 0.94);
  const o = [0, 0, 0];
  sculpt(nx, ny, Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), o);
  return o[2];
}

/** Một lọn tóc / nét cong: ống dẹt chạy theo đường cong bậc 2 (toạ độ so với tâm đầu), thon dần về ngọn. */
function lockGeo(pts, w, th, { seg = 6, rad = 5, taper = 0.85 } = {}) {
  const curve = new THREE.QuadraticBezierCurve3(...pts.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  const p = g.attributes.position;
  const c = new THREE.Vector3();
  const o = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / (rad + 1)) / seg;
    curve.getPoint(t, c);
    o.set(p.getX(i), p.getY(i), p.getZ(i)).sub(c);
    out.copy(c).normalize();
    o.multiplyScalar(w * (1 - taper * t ** 1.4));
    o.addScaledVector(out, -o.dot(out) * (1 - th / w)); // dẹt theo hướng áp vào đầu
    p.setXYZ(i, c.x + o.x, c.y + o.y, c.z + o.z);
  }
  return smoothNormals(g);
}

// chân tóc theo hướng quanh đầu: [a, y] với a = 0 trước mặt … 1 sau gáy, y = độ cao (cầu đơn vị)
const HAIRLINE = {
  short: [[0, 0.6], [0.3, 0.45], [0.42, 0.12], [0.55, 0.0], [0.75, -0.4], [1, -0.64]],
  ponytail: [[0, 0.58], [0.3, 0.42], [0.42, 0.12], [0.55, 0.05], [0.8, -0.42], [1, -0.6]],
  bob: [[0, 0.58], [0.2, 0.4], [0.32, -0.55], [0.5, -0.72], [1, -0.7]],
  long: [[0, 0.58], [0.2, 0.4], [0.3, -0.7], [0.5, -0.8], [1, -0.8]],
};
HAIRLINE.side = HAIRLINE.short;
HAIRLINE.bun = HAIRLINE.ponytail;
function lineAt(tab, a) {
  for (let i = 0; i < tab.length - 1; i++) {
    const [a0, y0] = tab[i];
    const [a1, y1] = tab[i + 1];
    if (a <= a1) return y0 + (y1 - y0) * smooth(clamp01((a - a0) / (a1 - a0)));
  }
  return tab[tab.length - 1][1];
}

/** Lớp tóc ôm đầu: gờ lọn chạy từ đỉnh xuống (đỉnh gờ sáng hơn), cắt theo chân tóc của từng kiểu. */
function hairShell(style) {
  const g = new THREE.SphereGeometry(1, 42, 20, 0, TAU, 0, Math.PI * 0.82);
  g.rotateY(-Math.PI / 2);
  const p = g.attributes.position;
  const n = p.count;
  const keep = new Uint8Array(n);
  const slot = new Float32Array(n);
  const tab = HAIRLINE[style] || HAIRLINE.short;
  const flare = style === 'bob' ? 0.16 : style === 'long' ? 0.1 : 0;
  const N = style === 'short' || style === 'side' ? 12 : 14;
  for (let i = 0; i < n; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const az = Math.atan2(x, z);
    keep[i] = y >= lineAt(tab, Math.abs(az) / Math.PI) - 0.02 ? 1 : 0;
    const ridge = 0.5 + 0.5 * Math.cos(az * N + (style === 'side' ? y * 1.6 : 0));
    const fade = clamp01((0.97 - y) * 4);
    let r = 1 + 0.028 * ridge * fade;
    r *= 1 + flare * Math.max(0, -y) ** 1.5;
    if (style === 'short') r *= 1 + 0.07 * Math.max(0, y) * Math.max(0, z);
    if (style === 'side') r *= 1 + 0.05 * Math.max(0, y) * Math.max(0, z);
    p.setXYZ(i, x * r * 0.163, y * r * 0.2, z * r * 0.18);
    const sheen = y > 0.42 && y < 0.62 && z > 0.15;
    slot[i] = ridge * fade > 0.62 || (sheen && ridge > 0.3) ? S.hairHi : S.hair;
  }
  const src = g.index.array;
  const idx = [];
  for (let i = 0; i < src.length; i += 3) if (keep[src[i]] && keep[src[i + 1]] && keep[src[i + 2]]) idx.push(src[i], src[i + 1], src[i + 2]);
  g.setIndex(idx);
  g.setAttribute('slot', new THREE.BufferAttribute(slot, 1));
  return smoothNormals(g);
}

const profR = (prof, y) => {
  for (let i = 0; i < prof.length - 1; i++) {
    const [r0, y0] = prof[i];
    const [r1, y1] = prof[i + 1];
    if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1)) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1);
  }
  return prof[prof.length - 1][0];
};
const scaleR = (prof, k, add = 0) => prof.map(([r, y]) => [r ? r * k + add : 0, y]);

// thân trên (bán kính theo độ cao), nam / nữ
const TORSO_M = [[0.2, 1.28], [0.2, 1.42], [0.215, 1.56], [0.245, 1.72], [0.258, 1.84], [0.245, 1.93], [0.17, 1.99], [0.07, 2.02], [0, 2.025]];
const TORSO_F = [[0.19, 1.28], [0.163, 1.44], [0.178, 1.58], [0.215, 1.74], [0.225, 1.84], [0.212, 1.93], [0.15, 1.99], [0.065, 2.02], [0, 2.025]];
const HIPS = [[0, 1.04], [0.13, 1.06], [0.195, 1.13], [0.212, 1.22], [0.205, 1.33]];
const LEG_SKIN = [[0, 1.22], [0.085, 1.2], [0.092, 1.1], [0.085, 0.95], [0.068, 0.74], [0.06, 0.64], [0.066, 0.52], [0.058, 0.38], [0.04, 0.2], [0.036, 0.12], [0, 0.1]];
const LEG_PANTS = [[0, 1.22], [0.1, 1.2], [0.104, 1.1], [0.095, 0.92], [0.082, 0.7], [0.078, 0.6], [0.076, 0.45], [0.073, 0.25], [0.074, 0.13], [0.06, 0.11], [0, 0.1]];
const LEG_WIDE = [[0, 1.22], [0.11, 1.2], [0.112, 1.0], [0.104, 0.7], [0.1, 0.4], [0.102, 0.15], [0.08, 0.12], [0, 0.11]];
const ARM = [[0, 1.99], [0.045, 1.985], [0.064, 1.95], [0.063, 1.86], [0.057, 1.72], [0.049, 1.6], [0.05, 1.52], [0.045, 1.42], [0.035, 1.32], [0.03, 1.29], [0, 1.28]];
const SLEEVE_S = [[0.03, 2.0], [0.066, 1.985], [0.078, 1.95], [0.075, 1.85], [0.071, 1.7]];
const SLEEVE_L = [[0.03, 2.0], [0.066, 1.985], [0.079, 1.95], [0.075, 1.85], [0.068, 1.72], [0.061, 1.6], [0.059, 1.5], [0.054, 1.4], [0.05, 1.335]];
const SKIRT = [[0.17, 1.42], [0.205, 1.3], [0.27, 1.1], [0.35, 0.9], [0.41, 0.76], [0.415, 0.74]];
const NECK = [[0, 1.95], [0.058, 1.96], [0.055, 2.06], [0.058, 2.16], [0, 2.2]];

function buildHi({ gender, outfit, hair, glasses }) {
  const { hw, pos } = rest(gender, hair);
  const P = [];
  const add = (bone, slot, geo, tr, line) => part(P, bone, slot, geo, tr, line);
  const f = gender === 'f';
  const dress = outfit === 'dress';
  const aodai = outfit === 'aodai';
  const blazer = outfit === 'blazer';
  const leg = dress ? S.skin : aodai ? S.white : S.bottom;
  const H = B.head;
  const hc = (x, y, z) => [HC[0] + x, HC[1] + y, HC[2] + z];

  // ── chân + giày
  for (const k of [0, 1]) {
    const x = pos[B.th[k]][0];
    const w = chainW([[B.ft[k], 0.1], [B.kn[k], 0.18], [B.kn[k], 0.56], [B.th[k], 0.72]]);
    const prof = dress ? LEG_SKIN : aodai ? LEG_WIDE : f ? scaleR(LEG_PANTS, 0.92) : LEG_PANTS;
    add(w, leg, lathe(prof, 12), { p: [x, 0, 0] });
    add(B.ft[k], S.sole, SPH_M, { p: [x, 0.022, 0.04], s: [0.056, 0.022, 0.14] });
    add(B.ft[k], S.shoe, SPH_M, { p: [x, 0.062, 0.055], s: [0.054, 0.05, 0.125] });
    add(B.ft[k], S.shoe, tube(0.048, 0.054, 0.09), { p: [x, 0.08, -0.02] });
  }

  // ── hông, thân, cổ
  const torso = f ? TORSO_F : TORSO_M;
  const torsoW = chainW([[B.hips, 1.28], [B.spine, 1.44], [B.spine, 1.58], [B.chest, 1.72]]);
  if (!dress) add(chainW([[B.hips, 1.28], [B.spine, 1.42]]), leg, lathe(scaleR(HIPS, hw), 16), { s: [1, 1, 0.72] });
  const jacket = blazer ? [[0.228, 1.12], [0.224, 1.22], ...scaleR(torso, 1, 0.014).filter(([, y]) => y > 1.3)] : torso;
  add(torsoW, S.top, lathe(jacket, 16), { s: [1, 1, 0.7] });
  const front = (x, y) => {
    const r = profR(jacket, y);
    return 0.7 * Math.sqrt(Math.max(0, r * r - x * x));
  };
  add(chainW([[B.chest, 2.0], [H, 2.13]]), S.skin, lathe(NECK, 10), { s: [1, 1, 0.9] });

  if (dress) {
    const sk = (x, y) => {
      const s = 0.45 * clamp01((1.15 - y) / 0.4) * Math.min(1, Math.abs(x) / 0.3);
      return [[B.hips, 1 - s], [x < 0 ? B.th[0] : B.th[1], s]];
    };
    add(sk, S.top, lathe(SKIRT, 18), { s: [1, 1, 0.85] });
    add(sk, S.white, new THREE.TorusGeometry(0.413, 0.016, 5, 36), { p: [0, 0.745, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.85, 1] });
    add(B.spine, S.accent, new THREE.TorusGeometry(0.172, 0.016, 5, 28), { p: [0, 1.41, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.7, 1] });
  } else if (aodai) {
    // hai tà áo dài trước / sau, đung đưa theo chân
    const flap = (x, y) => {
      const s = 0.5 * clamp01((1.1 - y) / 0.5);
      return [[B.hips, 1 - s], [B.th[0], s / 2], [B.th[1], s / 2]];
    };
    for (const z of [1, -1]) add(flap, S.top, BOX, { p: [0, 0.92, z * 0.166], r: [z * 0.06, 0, 0], s: [0.27 * hw, 0.84, 0.018] });
    add(B.neck, S.top, tube(0.066, 0.07, 0.085), { p: [0, 2.03, 0] });
    add(B.chest, S.accent, BOX, { p: [0.07, 1.93, front(0.07, 1.93) + 0.004], r: [-0.2, 0, -0.9], s: [0.15, 0.012, 0.006] }, false);
  } else if (!blazer) {
    // thắt lưng + khoá
    add(B.hips, S.shoe, new THREE.TorusGeometry(0.205 * hw, 0.02, 4, 28), { p: [0, 1.3, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.72, 1] });
    add(B.hips, S.accent, BOX, { p: [0, 1.3, 0.205 * hw * 0.72 + 0.012], s: [0.04, 0.03, 0.01] }, false);
  }

  if (blazer) {
    const z = front(0, 1.86);
    add(B.chest, S.white, BOX, { p: [0, 1.87, z - 0.004], r: [-0.12, 0, 0], s: [0.1, 0.22, 0.012] }, false);
    add(B.chest, S.accent, BOX, { p: [0, 1.85, z + 0.004], r: [-0.12, 0, 0], s: [0.03, 0.2, 0.008] }, false);
    for (const sx of [-1, 1]) {
      add(B.chest, S.top, BOX, { p: [sx * 0.062, 1.85, z + 0.006], r: [-0.12, 0, sx * 0.32], s: [0.045, 0.27, 0.014] }, false);
      add(B.chest, S.white, BOX, { p: [sx * 0.042, 1.985, 0.105], r: [-0.45, 0, sx * 0.9], s: [0.06, 0.04, 0.012] }, false);
    }
    for (const y of [1.52, 1.43]) add(B.spine, S.ink, SPH_S, { p: [0, y, front(0, y) + 0.003], s: [0.011, 0.011, 0.005] }, false);
    add(B.chest, S.accent, BOX, { p: [0.125, 1.8, front(0.125, 1.8) + 0.004], r: [0, 0.4, 0], s: [0.045, 0.02, 0.008] }, false);
  } else if (!aodai && !dress) {
    // sơ mi: cổ hai vạt + hàng cúc
    add(B.chest, S.top, new THREE.TorusGeometry(0.066, 0.014, 4, 14), { p: [0, 1.995, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.9, 1] });
    for (const sx of [-1, 1]) add(B.chest, S.top, BOX, { p: [sx * 0.045, 1.985, 0.105], r: [-0.45, 0, sx * 0.9], s: [0.075, 0.045, 0.014] });
    for (const y of [1.88, 1.76, 1.64, 1.52]) add(y > 1.62 ? B.chest : B.spine, S.white, SPH_S, { p: [0, y, front(0, y) + 0.003], s: [0.01, 0.01, 0.005] }, false);
    if (f) for (const sx of [-1, 1]) add(B.chest, S.accent, SPH_S, { p: [sx * 0.024, 1.965, 0.15], r: [0, 0, sx * 0.4], s: [0.028, 0.018, 0.01] }, false);
  }

  // ── tay: một ống liền vai → cổ tay, gập mềm ở khuỷu; tay áo phủ ngoài
  const sleeve = blazer || aodai ? SLEEVE_L : dress ? null : SLEEVE_S;
  for (const k of [0, 1]) {
    const sx = k ? 1 : -1;
    const x = pos[B.sh[k]][0];
    const w = chainW([[B.hd[k], 1.3], [B.el[k], 1.36], [B.el[k], 1.54], [B.sh[k], 1.66]]);
    add(w, S.skin, lathe(scaleR(ARM, f ? 0.94 : 1.06), 10), { p: [x, 0, 0] });
    add(B.sh[k], dress ? S.skin : S.top, SPH_M, { p: [x, 1.91, 0], s: 0.064 });
    if (sleeve) add(w, S.top, lathe(sleeve, 10), { p: [x, 0, 0] });
    if (blazer) add(B.el[k], S.white, tube(0.049, 0.049, 0.025), { p: [x, 1.33, 0] });
    // bàn tay (lòng bàn tay hướng vào thân): lòng + 4 ngón khép + ngón cái
    const hd = B.hd[k];
    add(hd, S.skin, SPH_M, { p: [x, 1.245, 0.004], s: [0.024, 0.048, 0.042] });
    for (let i = 0; i < 4; i++) add(hd, S.skin, SPH_S, { p: [x - sx * 0.006, 1.19 + Math.abs(i - 1.5) * 0.006, -0.024 + i * 0.016], r: [0, 0, -sx * 0.15], s: [0.0105, 0.03, 0.0095] }, false);
    add(hd, S.skin, SPH_S, { p: [x - sx * 0.012, 1.235, 0.038], r: [-0.5, 0, -sx * 0.3], s: [0.012, 0.026, 0.012] }, false);
  }

  // ── đầu
  add(H, S.skin, headGeo(22), { p: HC });
  for (const sx of [-1, 1]) {
    add(H, S.skin, SPH_M, { p: hc(sx * 0.147, -0.01, -0.005), r: [0, sx * 0.3, 0], s: [0.022, 0.042, 0.03] });
    add(H, S.shade, SPH_S, { p: hc(sx * 0.158, -0.012, 0.006), r: [0, sx * 0.3, 0], s: [0.01, 0.025, 0.012] }, false);
  }

  // mắt: lòng trắng + tròng + đồng tử + 2 chấm sáng (theo xương gaze), mí (xương lids, để chớp), viền mi
  for (const sx of [-1, 1]) {
    const ex = sx * EYE.x;
    const ey = EYE.y;
    const zf = fz(ex, ey);
    add(H, S.white, SPH_M, { p: hc(ex, ey, zf - 0.004), r: [0, sx * 0.3, 0], s: [0.028, 0.032, 0.015] }, false);
    add(B.gaze, S.iris, SPH_M, { p: hc(ex, ey - 0.002, zf + 0.006), s: [0.018, 0.021, 0.007] }, false);
    add(B.gaze, S.ink, SPH_S, { p: hc(ex, ey - 0.002, zf + 0.0105), s: [0.009, 0.011, 0.004] }, false);
    add(B.gaze, S.white, SPH_S, { p: hc(ex + 0.007, ey + 0.008, zf + 0.0135), s: 0.0055 }, false);
    add(B.gaze, S.white, SPH_S, { p: hc(ex - 0.006, ey - 0.009, zf + 0.0125), s: 0.003 }, false);
    add(B.lids, S.skin, SPH_M, { p: hc(ex, ey, zf - 0.003), r: [0, sx * 0.3, 0], s: [0.031, 0.035, 0.019] }, false);
    const z0 = zf + 0.004;
    add(H, S.ink, lockGeo([[ex - sx * 0.031, ey + 0.006, z0 - 0.004], [ex, ey + 0.058, z0 + 0.004], [ex + sx * 0.034, ey + 0.012, z0 - 0.006]], f ? 0.009 : 0.007, 0.004, { taper: 0.3 }), { p: HC }, false);
    if (f) add(H, S.ink, BOX, { p: hc(ex + sx * 0.034, ey + 0.02, z0 - 0.006), r: [0, 0, sx * 0.7], s: [0.016, 0.0045, 0.003] }, false);
    // lông mày cong
    const by = f ? 0.084 : 0.078;
    const bz = (x, y) => fz(x, y) + 0.004;
    add(H, S.hair, lockGeo([[sx * 0.022, 0.064, bz(sx * 0.022, 0.064)], [sx * 0.055, by, bz(sx * 0.055, by) + 0.004], [sx * 0.09, 0.064, bz(sx * 0.09, 0.064)]], f ? 0.0095 : 0.0135, 0.005, { taper: 0.55 }), { p: HC }, false);
    // má hồng
    add(H, S.blush, SPH_S, { p: hc(sx * 0.088, -0.045, fz(sx * 0.088, -0.045) - 0.002), s: [0.03, 0.016, 0.008] }, false);
  }

  // mũi: sống mũi + đầu mũi + cánh mũi + lỗ mũi
  add(H, S.skin, SPH_M, { p: hc(0, -0.012, fz(0, -0.012) - 0.002), r: [-0.2, 0, 0], s: [0.012, 0.034, 0.014] }, false);
  add(H, S.skin, SPH_M, { p: hc(0, -0.04, fz(0, -0.04) + 0.004), s: [0.018, 0.015, 0.016] }, false);
  for (const sx of [-1, 1]) {
    add(H, S.skin, SPH_S, { p: hc(sx * 0.016, -0.044, fz(sx * 0.016, -0.044) + 0.001), s: [0.011, 0.01, 0.01] }, false);
    add(H, S.shade, SPH_S, { p: hc(sx * 0.008, -0.053, fz(0, -0.053) + 0.009), s: [0.0065, 0.003, 0.004] }, false);
  }

  // miệng: lòng miệng hình chữ D (xương mouth co giãn để mở), lưỡi, môi trên, môi dưới (xương jaw)
  const mz = fz(0, MOUTH_Y) + 0.001;
  const top = MOUTH_Y + 0.006;
  add(B.mouth, S.mouth, new THREE.SphereGeometry(1, 12, 5, 0, TAU, Math.PI / 2, Math.PI / 2), { p: hc(0, top, mz), r: [0.15, 0, 0], s: [0.03, 0.024, 0.008] }, false);
  add(B.mouth, S.lip, SPH_S, { p: hc(0, top - 0.017, mz + 0.004), s: [0.014, 0.007, 0.005] }, false);
  add(H, S.lip, SPH_M, { p: hc(0, top + 0.003, mz + 0.002), s: [0.027, 0.005, 0.006] }, false);
  add(B.jaw, S.lip, SPH_M, { p: hc(0, MOUTH_Y - 0.007, mz + 0.001), s: [0.02, 0.007, 0.007] }, false);

  if (glasses) {
    for (const sx of [-1, 1]) {
      const zf = fz(sx * EYE.x, EYE.y);
      add(H, S.ink, new THREE.TorusGeometry(0.041, 0.005, 4, 18), { p: hc(sx * EYE.x, EYE.y, zf + 0.02) }, false);
      add(H, S.ink, BOX, { p: hc(sx * 0.145, EYE.y + 0.01, -0.03), r: [0, sx * 0.25, 0], s: [0.006, 0.006, 0.15] }, false);
    }
    add(H, S.ink, BOX, { p: hc(0, EYE.y + 0.008, fz(0, EYE.y) + 0.018), s: [0.03, 0.006, 0.006] }, false);
  }

  // ── tóc
  add(H, S.hair, hairShell(hair), { p: hc(0, 0.008, -0.008) });
  const lock = (bone, pts, w, th, o = {}, slot = S.hair, line = false) => add(bone, slot, lockGeo(pts, w, th, o), { p: HC }, line);
  const alt = (i) => (i % 2 ? S.hairHi : S.hair);
  if (hair === 'bob' || hair === 'long') {
    // mái thưa che trán (tóc dài: mái rẽ hai bên)
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.032;
      if (hair === 'long' && i === 3) continue;
      const tx = x * 1.05 + (hair === 'long' ? Math.sign(x) * 0.022 : 0);
      const ty = hair === 'long' ? 0.07 - Math.abs(x) * 0.25 : 0.088;
      lock(H, [[x * 0.5, 0.175, 0.07], [x, 0.16, 0.165], [tx, ty, fz(tx, ty) + 0.014]], 0.036, 0.012, {}, alt(i));
    }
  }
  if (hair === 'bob') {
    // đuôi tóc uốn vào ôm cằm
    for (let i = 0; i < 10; i++) {
      const az = (i < 5 ? -1 : 1) * (1.15 + (i % 5) * 0.45);
      const R = 0.95;
      const [sx, cz] = [Math.sin(az), Math.cos(az)];
      lock(H, [[sx * 0.163 * R, -0.07, cz * 0.18 * R], [sx * 0.175 * R, -0.12, cz * 0.19 * R], [sx * 0.15 * R, -0.155, cz * 0.165 * R]], 0.05, 0.016, { taper: 0.6 }, alt(i));
    }
  }
  if (hair === 'long') {
    const back = chainW([[B.tail, HC[1] - 0.12], [H, HC[1] - 0.02]]);
    for (let i = 0; i < 7; i++) {
      const az = Math.PI + (i - 3) * 0.3;
      const [sx, cz] = [Math.sin(az), Math.cos(az)];
      lock(back, [[sx * 0.15, -0.06, cz * 0.165], [sx * 0.18, -0.26, cz * 0.2], [sx * 0.15, -0.46 - Math.abs(i - 3) * 0.02, cz * 0.19]], 0.065, 0.022, { seg: 8, taper: 0.6 }, alt(i), true);
    }
    const side = chainW([[B.chest, HC[1] - 0.2], [H, HC[1] - 0.05]]);
    for (const sx of [-1, 1]) {
      lock(side, [[sx * 0.14, -0.02, 0.05], [sx * 0.165, -0.2, 0.08], [sx * 0.15, -0.36, 0.13]], 0.04, 0.016, { seg: 7, taper: 0.7 }, S.hair, true);
    }
  }
  if (hair === 'side') {
    // rẽ ngôi lệch, mái hất sang một bên
    for (let i = 0; i < 5; i++) {
      lock(H, [[-0.06 + i * 0.015, 0.19, 0.03], [0.0 + i * 0.03, 0.205, 0.145], [0.065 + i * 0.024, 0.15, 0.15 - i * 0.012]], 0.042, 0.016, {}, alt(i));
    }
  }
  if (hair === 'short') {
    // mái vuốt dựng phía trước
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 0.03;
      lock(H, [[x, 0.13, 0.125], [x * 1.05, 0.222, 0.115], [x * 0.9, 0.205, -0.01]], 0.04, 0.012, { taper: 0.7 }, alt(i));
    }
  }
  if (hair === 'ponytail' || hair === 'bun') {
    // vài sợi mai rủ hai bên thái dương
    for (const sx of [-1, 1]) lock(H, [[sx * 0.11, 0.13, 0.11], [sx * 0.15, 0.05, 0.125], [sx * 0.142, -0.05, 0.112]], 0.02, 0.008, { taper: 0.7 });
  }
  if (hair === 'ponytail') {
    add(B.tail, S.accent, new THREE.TorusGeometry(0.03, 0.012, 5, 12), { p: hc(0, 0.07, -0.168), r: [0.5, 0, 0] });
    lock(B.tail, [[0, 0.07, -0.17], [0, 0.0, -0.29], [0, -0.25, -0.22]], 0.062, 0.045, { seg: 8, rad: 6, taper: 0.8 }, S.hair, true);
    lock(B.tail, [[0.01, 0.06, -0.175], [0.03, -0.02, -0.27], [0.02, -0.2, -0.24]], 0.03, 0.02, { seg: 6, taper: 0.8 }, S.hairHi);
  }
  if (hair === 'bun') {
    add(H, S.hair, hairBun(), { p: hc(0, 0.17, -0.12) });
    add(H, S.accent, new THREE.TorusGeometry(0.06, 0.011, 5, 16), { p: hc(0, 0.145, -0.1), r: [-0.9, 0, 0] });
  }

  return { geo: mergeGeometries(P.map((q) => q.g)), lineParts: P.filter((q) => q.line).map((q) => q.g), hull: null };
}

/** Búi tóc: cầu có gờ xoắn. */
function hairBun() {
  const g = new THREE.SphereGeometry(0.075, 18, 10);
  const p = g.attributes.position;
  const slot = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ridge = 0.5 + 0.5 * Math.cos(Math.atan2(x, z) * 6 + y * 60);
    const r = 1 + 0.06 * ridge;
    p.setXYZ(i, x * r, y * r * 0.85, z * r);
    slot[i] = ridge > 0.65 ? S.hairHi : S.hair;
  }
  g.setAttribute('slot', new THREE.BufferAttribute(slot, 1));
  return smoothNormals(g);
}

/** Lớp viền: cùng các khối, phình ra theo pháp tuyến, vẽ mặt sau màu mực. */
function hullOf(shape, k) {
  if (!shape.hull) {
    const g = mergeGeometries(shape.lineParts);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k);
    g.deleteAttribute('slot');
    shape.hull = g;
    shape.lineParts = null;
  }
  return shape.hull;
}

const shapes = new Map();
function shapeFor(o, level) {
  const key = `${level}|${o.gender}|${o.outfit}|${o.hair}|${o.glasses ? 1 : 0}`;
  let sh = shapes.get(key);
  if (!sh) shapes.set(key, (sh = level === 'hi' ? buildHi(o) : buildLo(o)));
  return sh;
}

const hullMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
/** Mỗi người một material (chung một chương trình shader): màu lấy từ uPal[slot]. */
function onPersonCompile(sh) {
  sh.uniforms.uPal = { value: this.userData.pal };
  sh.vertexShader = `attribute float slot;\nuniform vec3 uPal[${NPAL}];\n` + sh.vertexShader.replace('#include <color_vertex>', 'vColor = uPal[int(slot + 0.5)];');
}
const WARM = new THREE.Color('#ffe2c4');
function personMat(o) {
  const m = new THREE.MeshToonMaterial({ gradientMap, vertexColors: true, side: THREE.DoubleSide });
  const c = (v) => new THREE.Color(v);
  const skin = c(o.skin);
  const hair = c(o.hairColor);
  m.userData.pal = [
    skin, c(o.color), c(o.pants), hair, c(o.shoes), c('#ffffff'), c(INK), c('#ff9db0'), c(o.accent), c('#8e2a40'),
    c(o.iris), c(o.lip), skin.clone().multiplyScalar(0.8), hair.clone().lerp(WARM, 0.12), c(o.shoes === '#ffffff' ? '#d6d2ca' : '#17131b'),
  ];
  m.onBeforeCompile = onPersonCompile;
  m.customProgramCacheKey = () => 'person-v2';
  return m;
}

/** Ngoại hình ngẫu nhiên; `color` là sắc chủ đạo của trang phục. */
export function randomLook(color = pick(PARTY)) {
  const gender = Math.random() < 0.5 ? 'f' : 'm';
  const outfit = gender === 'f' ? pick(['dress', 'dress', 'shirt', 'blazer', 'aodai']) : pick(['shirt', 'shirt', 'blazer']);
  const skin = pick(SKINS);
  return {
    gender,
    outfit,
    hair: gender === 'f' ? pick(['bob', 'ponytail', 'bun', 'long']) : pick(['short', 'side', 'short']),
    color,
    skin,
    hairColor: pick(HAIRS),
    iris: pick(['#3b2414', '#4a2e1a', '#2a1a12', '#5a3a22']),
    lip: gender === 'f' ? pick(['#d9485f', '#c43b5c', '#e0607a', '#b8475a']) : '#' + new THREE.Color(skin).lerp(new THREE.Color('#a8524a'), 0.4).getHexString(),
    pants: outfit === 'aodai' ? '#ffffff' : pick(['#26324f', '#3b3f4a', '#f4f1ea', '#1f2a44']),
    shoes: pick(['#2a2230', '#5a3a2a', '#ffffff', '#1d1d24']),
    accent: pick(PARTY),
    glasses: Math.random() < 0.2,
  };
}

/* ─────────────── Người: hoạt cảnh ───────────────
 * Mỗi tư thế ghi góc khớp vào một mảng kênh; mỗi kênh là một lò xo giảm chấn nên chuyển động không giật.
 * Dáng đi hoà vào theo tốc độ (userData.speed), nên bắt đầu / dừng bước đều mượt.
 */
const NC = 24;
const [BOB, HRY, HRZ, SRX, SRY, CRZ, HDX, HDY, HDZ, A0X, A0Z, A0E, A1X, A1Z, A1E, L0X, L0Z, L0K, L1X, L1Z, L1K, F0, F1, MO] = [...Array(NC).keys()];
// tần số lò xo từng kênh (rad/s): thân chậm, tay nhanh, đầu thong thả, miệng nhanh
const WF = new Float32Array(NC).fill(9);
for (const i of [A0X, A0Z, A0E, A1X, A1Z, A1E]) WF[i] = 12;
for (const i of [HDX, HDY, HDZ]) WF[i] = 7;
WF[MO] = 18;
const ARM1 = [A1X, A1Z, A1E];

const POSES = {
  // đứng: thở, dồn trọng tâm qua lại (chân kia chùng gối), nhìn quanh
  idle(o, t) {
    const shift = Math.sin(t * 0.27) * 0.6 + Math.sin(t * 0.71 + 1) * 0.4;
    o[HRZ] = shift * 0.045;
    o[CRZ] = -o[HRZ] * 0.9;
    o[HDZ] = -o[HRZ] * 0.3;
    o[L0K] = Math.max(0, shift) * 0.2;
    o[L1K] = Math.max(0, -shift) * 0.2;
    o[L0X] = -o[L0K] * 0.4;
    o[L1X] = -o[L1K] * 0.4;
    o[F0] = -(o[L0X] + o[L0K]);
    o[F1] = -(o[L1X] + o[L1K]);
    o[BOB] = Math.sin(t * 1.6) * 0.004 - Math.abs(shift) * 0.01;
    o[SRX] = 0.02 + Math.sin(t * 1.6) * 0.01;
    o[HDY] = Math.sin(t * 0.37) * 0.3;
    o[HDX] = Math.sin(t * 0.61) * 0.05;
    o[A0Z] = o[A1Z] = 0.1;
    o[A0X] = Math.sin(t * 1.6) * 0.025;
    o[A1X] = -o[A0X];
    o[A0E] = o[A1E] = 0.22;
  },
  wave(o, t) {
    POSES.idle(o, t);
    o[A1Z] = 2.45 + Math.sin(t * 8) * 0.28;
    o[A1X] = -0.25;
    o[A1E] = 0.45 + Math.sin(t * 8 + 0.8) * 0.15;
    o[HDZ] = 0.1;
    o[HDY] = 0;
    o[CRZ] = -0.06;
    o[MO] = 0.3;
  },
  wave0(o, t) {
    POSES.idle(o, t);
    o[A0Z] = 2.45 + Math.sin(t * 8) * 0.28;
    o[A0X] = -0.25;
    o[A0E] = 0.45 + Math.sin(t * 8 + 0.8) * 0.15;
    o[HDZ] = -0.1;
    o[HDY] = 0;
    o[CRZ] = 0.06;
    o[MO] = 0.3;
  },
  cheer(o, t) {
    const b = t * 5.2;
    const j = Math.abs(Math.sin(b * 0.5));
    o[BOB] = j * 0.09;
    o[L0K] = o[L1K] = (1 - j) * 0.25;
    o[L0X] = o[L1X] = -(1 - j) * 0.12;
    o[F0] = o[F1] = -(o[L0X] + o[L0K]);
    o[A0Z] = 2.7 + Math.sin(b) * 0.15;
    o[A1Z] = 2.7 + Math.sin(b + 1) * 0.15;
    o[A0X] = o[A1X] = -0.1;
    o[A0E] = o[A1E] = 0.25;
    o[HDX] = -0.14;
    o[SRX] = -0.05;
    o[MO] = 0.75 + j * 0.2;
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
    o[MO] = 0.45;
  },
  dance(o, t) {
    const b = t * 4.2;
    const s = Math.sin(b);
    const d = Math.abs(s);
    o[BOB] = d * 0.06 - 0.03;
    o[HRZ] = s * 0.1;
    o[CRZ] = -s * 0.14;
    o[HDZ] = s * 0.12;
    o[A0Z] = 1.0 + s * 0.6;
    o[A1Z] = 1.0 - s * 0.6;
    o[A0E] = o[A1E] = 1.4;
    o[A0X] = o[A1X] = -0.35;
    o[SRY] = Math.sin(b * 0.5) * 0.3;
    o[L0K] = 0.15 + Math.max(0, s) * 0.25;
    o[L1K] = 0.15 + Math.max(0, -s) * 0.25;
    o[L0X] = -o[L0K] * 0.45;
    o[L1X] = -o[L1K] * 0.45;
    o[F0] = -(o[L0X] + o[L0K]);
    o[F1] = -(o[L1X] + o[L1K]);
    o[MO] = 0.4;
  },
  dance2(o, t) {
    const b = t * 3;
    const s = Math.sin(b);
    o[BOB] = Math.abs(Math.cos(b)) * 0.04 - 0.02;
    o[HRZ] = s * 0.08;
    o[CRZ] = -s * 0.05;
    o[A1Z] = 1.6 + s * 1.0;
    o[A1X] = -0.3;
    o[A1E] = 0.2;
    o[A0Z] = 0.35;
    o[A0X] = 0.25;
    o[A0E] = 1.7;
    o[HDY] = s * 0.25;
    o[HDZ] = -s * 0.08;
    o[L0K] = o[L1K] = 0.12;
    o[F0] = o[F1] = -0.12;
    o[MO] = 0.35;
  },
  holdHands(o, t) {
    const b = t * 2.6;
    const j = Math.abs(Math.sin(b));
    o[BOB] = j * 0.06;
    o[L0K] = o[L1K] = (1 - j) * 0.15;
    o[F0] = o[F1] = -o[L0K];
    o[A0Z] = o[A1Z] = 1.2 + Math.sin(b * 2) * 0.06;
    o[A0X] = o[A1X] = -0.2;
    o[A0E] = o[A1E] = 0.15;
    o[HDX] = -0.05;
    o[HRZ] = Math.sin(b * 0.5) * 0.05;
    o[MO] = 0.3;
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
    o[MO] = 0.15 + 0.6 * Math.abs(Math.sin(t * 9) * Math.sin(t * 2.3));
  },
  flag(o, t) {
    POSES.idle(o, t);
    o[A1Z] = 2.35 + Math.sin(t * 5) * 0.35;
    o[A1E] = 0.15;
    o[BOB] = Math.abs(Math.sin(t * 2.5)) * 0.04;
    o[HDX] = -0.08;
    o[HDY] = 0;
    o[MO] = 0.4;
  },
  // cử chỉ vặt khi đứng một mình
  watch(o) {
    o[A0X] = -0.95;
    o[A0Z] = -0.2;
    o[A0E] = 1.9;
    o[HDX] = 0.32;
    o[HDY] = -0.3;
  },
  hair(o) {
    o[A1X] = -0.5;
    o[A1Z] = 2.0;
    o[A1E] = 2.3;
    o[HDZ] = 0.12;
    o[HDY] = 0.15;
  },
  look(o, t) {
    o[HDY] = Math.sin(t * 1.4) * 0.75;
    o[HDX] = -0.05;
  },
};
// người cầm bóng bay: tay phải giữ dây, nên đổi các động tác cần tay phải
const BALLOON_ACT = { wave: 'wave0', clap: 'wave0', cheer: 'wave0', dance2: 'dance', flag: 'wave0', talk: 'idle', holdHands: 'idle' };
const HAPPY = { cheer: 0.45, dance: 0.25, dance2: 0.25, holdHands: 0.2, clap: 0.2 };

/** Một chân trong chu kỳ bước (pha p): gót chạm đất → lăn bàn chân → đẩy mũi → co gối vung lên. */
function legCycle(o, X, K, F, p) {
  const ph = ((p % TAU) + TAU) % TAU;
  const th = -0.42 * Math.cos(ph);
  let knee;
  let foot;
  if (ph < Math.PI) {
    const u = ph / Math.PI;
    knee = 0.05 + 0.15 * Math.sin(Math.PI * Math.min(1, u * 2)) + 0.25 * smooth(clamp01((u - 0.75) / 0.25));
    foot = -0.25 * (1 - smooth(clamp01(u / 0.15))) + 0.5 * smooth(clamp01((u - 0.65) / 0.35));
  } else {
    const u = (ph - Math.PI) / Math.PI;
    knee = 0.3 * (1 - u) + 0.05 * u + 0.8 * Math.sin(Math.PI * u ** 0.8);
    foot = 0.5 * (1 - smooth(clamp01(u / 0.35))) - 0.25 * smooth(clamp01((u - 0.6) / 0.4));
  }
  o[X] = th;
  o[K] = knee;
  o[F] = foot - th - knee;
}
function walkPose(o, p) {
  const c = Math.cos(p);
  const s = Math.sin(p);
  legCycle(o, L0X, L0K, F0, p);
  legCycle(o, L1X, L1K, F1, p + Math.PI);
  o[L0Z] = o[L1Z] = 0;
  o[HRY] = 0.11 * c;
  o[SRY] = -0.2 * c;
  o[HRZ] = -0.045 * s;
  o[CRZ] = -o[HRZ] * 0.7;
  o[BOB] = 0.035 * (0.5 - 0.5 * Math.cos(2 * p)) - 0.03;
  o[SRX] = 0.07;
  const pa = p - 0.25;
  o[A0X] = 0.38 * Math.cos(pa);
  o[A1X] = -0.38 * Math.cos(pa);
  o[A0E] = 0.28 + 0.3 * Math.max(0, -Math.cos(pa - 0.3));
  o[A1E] = 0.28 + 0.3 * Math.max(0, Math.cos(pa - 0.3));
  o[A0Z] = o[A1Z] = 0.07;
  o[HDY] = -(o[HRY] + o[SRY]) * 0.9;
  o[HDX] = -0.04 + 0.02 * Math.cos(2 * p);
  o[HDZ] = -(o[HRZ] + o[CRZ]);
  o[MO] = 0;
}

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
 * color (sắc áo), gender, outfit, hair, hairColor, skin, iris, lip, pants, shoes, accent, glasses,
 * prop: 'bracelet' (vòng tay phát sáng) | 'flag' | 'balloon' | 'mic' | null,
 * act: động tác ban đầu (idle, walk, wave, cheer, clap, dance, dance2, holdHands, talk, flag),
 * phase: lệch thời gian (cùng phase = cùng nhịp), scale.
 * userData.act đổi động tác; userData.step(d) tiến chu kỳ bước khi di chuyển quãng d;
 * userData.speed (đv/giây) và userData.turnRate (rad/giây) do người điều khiển ghi vào để hoà dáng đi, nghiêng khi rẽ.
 */
export function makePerson(opts = {}) {
  const o = randomLook(opts.color);
  for (const k in opts) if (opts[k] !== undefined) o[k] = opts[k];

  const { pos } = rest(o.gender, o.hair);
  const bones = pos.map(() => new THREE.Bone());
  bones.forEach((b, i) => {
    const pi = PARENT[i];
    const pp = pi < 0 ? [0, 0, 0] : pos[pi];
    b.position.set(pos[i][0] - pp[0], pos[i][1] - pp[1], pos[i][2] - pp[2]);
    if (pi >= 0) bones[pi].add(b);
  });

  const g = new THREE.Group();
  g.add(bones[0]);
  const mat = personMat(o);
  const levels = {};
  for (const level of LOD === 'lo' ? ['lo'] : ['lo', 'hi']) {
    const shape = shapeFor(o, level);
    const body = new THREE.SkinnedMesh(shape.geo, mat);
    const list = [body];
    if (OUTLINE) list.push(new THREE.SkinnedMesh(hullOf(shape, level === 'hi' ? 0.014 : 0.02), hullMat));
    list.forEach((m) => g.add(m));
    levels[level] = list;
  }
  g.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  for (const k in levels) levels[k].forEach((m) => m.bind(skeleton));
  let hi = false;
  const setHi = (v) => {
    hi = v;
    levels.lo.forEach((m) => (m.visible = !v));
    if (levels.hi) levels.hi.forEach((m) => (m.visible = v));
  };
  setHi(false);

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
    root: bones[0],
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
  const jaw = bones[B.jaw];
  const jawY = jaw.position.y;
  const mouth = bones[B.mouth];
  const lids = bones[B.lids];
  const gaze = bones[B.gaze];
  const gazeRest = gaze.position.clone();
  const tail = o.hair === 'ponytail' || o.hair === 'long' ? bones[B.tail] : null;

  const cur = new Float32Array(NC);
  const vel = new Float32Array(NC);
  const tgt = new Float32Array(NC);
  const out = new Float32Array(NC);
  const wk = new Float32Array(NC);
  const phase = o.phase ?? rand(0, 20);
  const v = new THREE.Vector3();
  let first = true;
  let walkW = 0;
  let lean = 0;
  let look = 0;
  let lookP = 0;
  let prevBob = 0;
  const tl = { x: 0, z: 0, vx: 0, vz: 0 };
  const fid = { kind: null, t: 0, timer: rand(3, 12) };
  const blink = { t: rand(0.5, 5), k: 1 };
  const sac = { t: 0, x: 0, y: 0 };
  const ud = g.userData;
  ud.look = o;
  ud.act = o.act ?? (o.prop === 'flag' ? 'flag' : o.prop === 'mic' ? 'talk' : 'idle');
  ud.walkPhase = rand(0, 6);
  ud.step = (d) => (ud.walkPhase += (d / STRIDE) * Math.PI * 2);
  ud.update = (t, dt = 1 / 60) => {
    dt = Math.min(dt, 0.05);
    const tt = t + phase;

    // bản chi tiết khi ở gần camera (có khoảng trễ để không nhấp nháy)
    if (levels.hi) {
      const e = g.matrixWorld.elements;
      const d2 = (e[12] - CHAR_CAM.x) ** 2 + (e[13] - CHAR_CAM.y) ** 2 + (e[14] - CHAR_CAM.z) ** 2;
      const want = d2 < (hi ? NEAR + 3 : NEAR) ** 2;
      if (want !== hi) setHi(want);
    }

    let act = ud.act;
    const walking = act === 'walk';
    if (walking) act = 'idle';
    if (float) act = BALLOON_ACT[act] || act;
    const wT = ud.speed != null ? clamp01(ud.speed / 0.9) : walking ? 1 : 0;
    walkW += (wT - walkW) * (1 - Math.exp(-dt * 7));

    // cử chỉ vặt khi đứng yên một mình
    if (act === 'idle' && walkW < 0.05 && !float) {
      if (fid.kind) {
        fid.t -= dt;
        if (fid.t <= 0) {
          fid.kind = null;
          fid.timer = rand(6, 14);
        }
      } else if ((fid.timer -= dt) <= 0) {
        fid.kind = pick(['watch', 'hair', 'look', 'look']);
        fid.t = rand(2, 3.2);
      }
    } else fid.kind = null;

    tgt.fill(0);
    (POSES[act] || POSES.idle)(tgt, tt);
    if (fid.kind) POSES[fid.kind](tgt, tt);
    if (float) {
      tgt[A1X] = -0.55;
      tgt[A1Z] = 0.15;
      tgt[A1E] = 1.2;
    }

    // lò xo giảm chấn tới hạn cho từng kênh
    if (first) {
      cur.set(tgt);
      first = false;
    } else {
      for (let i = 0; i < NC; i++) {
        const w = WF[i];
        vel[i] += (w * w * (tgt[i] - cur[i]) - 2 * w * vel[i]) * dt;
        cur[i] += vel[i] * dt;
      }
    }
    out.set(cur);
    if (walkW > 0.002) {
      walkPose(wk, ud.walkPhase);
      for (let i = 0; i < NC; i++) {
        if (float && ARM1.includes(i)) continue;
        out[i] += (wk[i] - out[i]) * walkW;
      }
    }
    // hai chân giữ thẳng đứng khi hông nghiêng
    out[L0Z] += out[HRZ];
    out[L1Z] -= out[HRZ];

    // quay đầu nhìn camera khi đứng gần
    let lookT = 0;
    let lookPT = 0;
    if (hi && walkW < 0.3 && act !== 'holdHands' && !fid.kind) {
      v.copy(CHAR_CAM);
      g.worldToLocal(v);
      const yaw = Math.atan2(v.x, v.z);
      if (Math.abs(yaw) < 1.4) {
        lookT = THREE.MathUtils.clamp(yaw - out[HDY], -0.6, 0.6);
        lookPT = -THREE.MathUtils.clamp(Math.atan2(v.y - 2.3, Math.hypot(v.x, v.z)) * 0.5, -0.1, 0.25);
      }
    }
    const kl = 1 - Math.exp(-dt * 2.5);
    look += (lookT - look) * kl;
    lookP += (lookPT - lookP) * kl;
    out[HDY] += look;
    out[HDX] += lookP;

    applyPose(rig, out);

    // nghiêng người vào khúc cua
    const leanT = THREE.MathUtils.clamp(-(ud.turnRate || 0) * (ud.speed || 0) * 0.06, -0.12, 0.12);
    lean += (leanT - lean) * (1 - Math.exp(-dt * 5));
    rig.root.rotation.z = lean;

    if (hi) {
      // chớp mắt (thỉnh thoảng chớp đôi), nheo mắt khi vui
      blink.t -= dt;
      if (blink.t <= 0) {
        blink.k = 0;
        blink.t = Math.random() < 0.2 ? 0.25 : rand(2, 6);
      }
      let lid = HAPPY[act] || 0;
      if (blink.k < 1) {
        blink.k = Math.min(1, blink.k + dt / 0.16);
        lid = Math.max(lid, Math.sin(Math.PI * blink.k));
      }
      lids.scale.y = 0.03 + 0.97 * lid;
      // miệng
      const mo = clamp01(out[MO]);
      mouth.scale.y = 0.28 + mo;
      jaw.position.y = jawY - mo * 0.02;
      // mắt liếc: đi trước cái quay đầu + giật nhẹ ngẫu nhiên
      sac.t -= dt;
      if (sac.t <= 0) {
        sac.t = rand(0.8, 2.6);
        sac.x = rand(-0.003, 0.003);
        sac.y = rand(-0.002, 0.002);
      }
      gaze.position.set(gazeRest.x + THREE.MathUtils.clamp((lookT - look) * 0.02 + sac.x, -0.007, 0.007), gazeRest.y + sac.y, gazeRest.z);
      // đuôi tóc lắc theo quán tính
      if (tail) {
        const bobV = (out[BOB] - prevBob) / Math.max(dt, 1e-3);
        const txT = 0.15 * walkW - out[HDX] * 0.7 + bobV * 1.5;
        const tzT = -(out[HRZ] + out[CRZ] + out[HDZ]) * 1.4 + Math.sin(ud.walkPhase) * 0.08 * walkW;
        const w = 9;
        const z = 0.25;
        tl.vx += (w * w * (txT - tl.x) - 2 * z * w * tl.vx) * dt;
        tl.vz += (w * w * (tzT - tl.z) - 2 * z * w * tl.vz) * dt;
        tl.x += tl.vx * dt;
        tl.z += tl.vz * dt;
        tail.rotation.set(tl.x, 0, tl.z);
      }
    }
    prevBob = out[BOB];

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
