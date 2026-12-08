// Nhân vật cho "Turn Up The Colors": đồng nghiệp đi tiệc (có khung xương, đi lại, vẫy tay, nhảy…),
// mặc định là chibi GLB (chibi.js); người dựng bằng code bên dưới chỉ dùng khi tải GLB lỗi.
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

let personFactory = null;
/** chibi.js đăng ký khi đã tải xong model GLB: từ đó makePerson() trả về người chibi; chưa / lỗi thì dùng người dựng bằng code dưới đây. */
export function usePersonFactory(fn) {
  personFactory = fn;
}

const SPH = new THREE.SphereGeometry(1, 14, 10);
const SPH_S = new THREE.SphereGeometry(1, 7, 5); // khối nhỏ (mắt, tai, khớp, bàn tay): ít mặt hơn
const SPH_M = new THREE.SphereGeometry(1, 10, 8);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const tube = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const lathe = (prof, seg = 12) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg, Math.PI);
const ring = (r, t, seg = 24) => new THREE.TorusGeometry(r, t, 4, seg);
const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t) => t * t * (3 - 2 * t);
const FLAT = [Math.PI / 2, 0, 0]; // xoay vòng xuyến nằm ngang

/* ─────────────── Người: khung xương ───────────────
 * Cả người là MỘT SkinnedMesh + một lớp viền, nên mỗi người chỉ tốn 2 draw call.
 * Màu không nằm trong geometry mà theo "ô màu" (slot): geometry dùng chung giữa những người cùng dáng,
 * mỗi người một bảng màu uPal riêng. Chất liệu vải (denim, caro, thun) vẽ trong shader theo thuộc tính `pat`.
 * Ở khớp (khuỷu, gối, eo, cổ) đỉnh chia trọng số cho hai xương nên gập mềm.
 */
const S = { skin: 0, top: 1, bottom: 2, hair: 3, shoe: 4, white: 5, ink: 6, blush: 7, accent: 8, mouth: 9, iris: 10, lip: 11, shade: 12, hairHi: 13, sole: 14 };
const NPAL = 15;
// chất liệu: 0 trơn, 1 denim, 2 caro, 3 vải thun, 4 gấu jean xắn
const PAT = { plain: 0, denim: 1, plaid: 2, knit: 3, cuff: 4 };
const B = {
  hips: 1, spine: 2, chest: 3, neck: 4, head: 5, sh: [6, 9], el: [7, 10], hd: [8, 11], th: [12, 15], kn: [13, 16], ft: [14, 17],
  jaw: 18, mouth: 19, lids: 20, gaze: 21, tail: 22,
};
const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 3, 9, 10, 1, 12, 13, 1, 15, 16, 5, 5, 5, 5, 5];
const STRIDE = 1.9; // quãng đường của một chu kỳ bước (2 bước), để chân không trượt

// đầu: tâm + bán trục; mặt nằm ở +z. Đầu ≈ 1/7,5 chiều cao.
const HC = [0, 2.275, 0.004];
const HS = [0.132, 0.163, 0.145];
const EYE = { x: 0.046, y: 0.008 };
const MOUTH_Y = -0.072;

/** Vị trí các khớp ở tư thế đứng thẳng (toạ độ của cả người), cao ≈ 2,5. Nữ vai hẹp, hông rộng hơn. */
function rest(gender, hair) {
  const sw = gender === 'f' ? 0.9 : 1.08;
  const hw = gender === 'f' ? 1.08 : 0.96;
  const ax = 0.29 * sw;
  const lx = 0.11 * hw;
  const tail = hair === 'ponytail' ? [0, HC[1] + 0.02, -0.15] : hair === 'long' ? [0, HC[1], -0.135] : [0, HC[1], -0.1];
  return {
    sw,
    hw,
    pos: [
      [0, 0, 0], [0, 1.22, 0], [0, 1.34, 0], [0, 1.68, 0], [0, 2.0, 0], [0, 2.1, 0],
      [-ax, 1.94, 0], [-ax, 1.6, 0], [-ax, 1.31, 0], [ax, 1.94, 0], [ax, 1.6, 0], [ax, 1.31, 0],
      [-lx, 1.18, 0], [-lx, 0.64, 0], [-lx, 0.1, 0], [lx, 1.18, 0], [lx, 0.64, 0], [lx, 0.1, 0],
      [0, HC[1] + MOUTH_Y - 0.01, 0.125], [0, HC[1] + MOUTH_Y + 0.005, 0.13], [0, HC[1] + EYE.y + 0.014, 0.13], [0, HC[1] + EYE.y, 0.14], tail,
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
const PATTERN = 0.12; // cỡ ô caro (đv)
/**
 * Thêm một khối vào danh sách: biến đổi, gắn ô màu + xương + chất liệu.
 * bone: số (gắn cứng) hoặc hàm (x, y, z) → [[xương, trọng số], …]. Geometry có sẵn slot (tóc có vệt sáng) thì giữ.
 * line = false: không vẽ viền (chi tiết mặt…). pat: chất liệu vải (PAT).
 * puv = toạ độ trải vải: (chu vi quanh trục đứng của khối, độ cao), làm tròn để ô caro khớp ở đường nối sau lưng.
 */
function part(list, bone, slot, geo, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}, line = true, pat = 0) {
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
  const puv = new Float32Array(n * 2);
  if (pat) {
    let rr = 0;
    for (let i = 0; i < n; i++) rr += Math.hypot(pos.getX(i) - p[0], pos.getZ(i) - p[2]);
    rr /= n;
    const k = Math.max(1, Math.round((TAU * rr) / PATTERN)) * PATTERN / TAU;
    for (let i = 0; i < n; i++) {
      puv[i * 2] = Math.atan2(pos.getX(i) - p[0], pos.getZ(i) - p[2]) * k;
      puv[i * 2 + 1] = pos.getY(i);
    }
  }
  if (!g.attributes.slot) g.setAttribute('slot', new THREE.BufferAttribute(new Float32Array(n).fill(slot), 1));
  g.setAttribute('pat', new THREE.BufferAttribute(new Float32Array(n).fill(pat), 1));
  g.setAttribute('puv', new THREE.BufferAttribute(puv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(wt, 4, true));
  list.push({ g, line });
}

/* ─────────────── Đầu, mặt, tóc ─────────────── */

/** Nắn một điểm trên cầu đơn vị thành đầu người: hàm (nam vuông hơn), cằm, gò má, trán phẳng, gáy tròn. */
function sculpt(ux, uy, uz, out, jaw = 0.15) {
  const low = Math.max(0, -uy);
  let x = ux * (0.94 - jaw * low * low);
  let z = uz;
  if (z > 0) {
    z *= 1 - 0.05 * low;
    if (z > 0.55) z = 0.55 + (z - 0.55) * 0.78;
    if (uy < -0.55) z += 0.06 * (-uy - 0.55) * uz; // cằm
    x *= 1 + 0.05 * Math.exp(-((uy + 0.2) ** 2) / 0.04) * uz; // gò má
  } else z *= 1.05 - 0.15 * low;
  out[0] = x * HS[0];
  out[1] = uy * HS[1];
  out[2] = z * HS[2];
}
const JAW = { m: 0.08, f: 0.16 };
function headGeo(seg, gender) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  g.rotateY(-Math.PI / 2); // đường nối ra sau gáy
  const p = g.attributes.position;
  const o = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    sculpt(p.getX(i), p.getY(i), p.getZ(i), o, JAW[gender]);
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
  short: [[0, 0.56], [0.28, 0.42], [0.4, 0.12], [0.5, -0.08], [0.58, 0.02], [0.75, -0.4], [1, -0.62]],
  ponytail: [[0, 0.62], [0.28, 0.44], [0.4, 0.1], [0.55, 0.0], [0.8, -0.42], [1, -0.6]],
  bob: [[0, 0.56], [0.2, 0.42], [0.32, -0.6], [0.5, -0.78], [1, -0.78]],
  long: [[0, 0.56], [0.2, 0.42], [0.3, -0.7], [0.5, -0.8], [1, -0.8]],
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

/**
 * Lớp tóc ôm đầu, cắt theo chân tóc của từng kiểu. Nam: hai bên tỉa sát, đỉnh dày; nữ: dày đều, đuôi xoè.
 * Bản chi tiết có gờ sợi mảnh, đỉnh gờ sáng hơn.
 */
function hairShell(style, hi, male) {
  const g = new THREE.SphereGeometry(1, hi ? 48 : 16, hi ? 22 : 9, 0, TAU, 0, Math.PI * 0.82);
  g.rotateY(-Math.PI / 2);
  const p = g.attributes.position;
  const n = p.count;
  const keep = new Uint8Array(n);
  const slot = new Float32Array(n);
  const tab = HAIRLINE[style] || HAIRLINE.short;
  const flare = style === 'bob' ? 0.14 : style === 'long' ? 0.08 : 0;
  const N = male ? 22 : 26;
  for (let i = 0; i < n; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const az = Math.atan2(x, z);
    const yl = lineAt(tab, Math.abs(az) / Math.PI);
    keep[i] = y >= yl - 0.02 ? 1 : 0;
    const edge = 0.25 + 0.75 * smooth(clamp01((y - yl) / 0.3)); // mỏng dần ở chân tóc, không thành gờ mũ
    const thick = edge * (male ? 0.03 + 0.07 * smooth(clamp01((y - 0.05) / 0.7)) + (style === 'short' ? 0.07 : 0.035) * Math.max(0, y) * Math.max(0, z) : 0.075);
    const ridge = hi ? 0.5 + 0.5 * Math.cos(az * N + (style === 'side' ? y * 1.6 : 0)) : 0;
    const fade = clamp01((0.97 - y) * 4);
    let r = 1 + thick + 0.06 * Math.max(0, -z) + 0.012 * ridge * fade; // gáy đầu nắn phình ra sau nên tóc dày hơn ở đó
    r *= 1 + flare * Math.max(0, -y) ** 1.5;
    p.setXYZ(i, x * r * HS[0], y * r * HS[1], z * r * HS[2]);
    slot[i] = ridge * fade > 0.75 && y > 0.25 ? S.hairHi : S.hair;
  }
  const src = g.index.array;
  const idx = [];
  for (let i = 0; i < src.length; i += 3) if (keep[src[i]] && keep[src[i + 1]] && keep[src[i + 2]]) idx.push(src[i], src[i + 1], src[i + 2]);
  g.setIndex(idx);
  g.setAttribute('slot', new THREE.BufferAttribute(slot, 1));
  return smoothNormals(g);
}

/** Búi tóc: cầu có gờ xoắn. */
function hairBun(hi) {
  const g = new THREE.SphereGeometry(0.06, hi ? 18 : 8, hi ? 10 : 6);
  const p = g.attributes.position;
  const slot = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ridge = hi ? 0.5 + 0.5 * Math.cos(Math.atan2(x, y) * 6 + z * 70) : 0;
    const r = 1 + 0.05 * ridge;
    p.setXYZ(i, x * r, y * r, z * r * 0.8);
    slot[i] = ridge > 0.7 ? S.hairHi : S.hair;
  }
  g.setAttribute('slot', new THREE.BufferAttribute(slot, 1));
  return smoothNormals(g);
}

/* ─────────────── Thân, trang phục ─────────────── */

const profR = (prof, y) => {
  for (let i = 0; i < prof.length - 1; i++) {
    const [r0, y0] = prof[i];
    const [r1, y1] = prof[i + 1];
    if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1)) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1);
  }
  return prof[prof.length - 1][0];
};
const scaleR = (prof, k, add = 0) => prof.map(([r, y]) => [r ? r * k + add : 0, y]);

// bán kính theo độ cao (dẹt trục z 0,7)
const TORSO_M = [[0.205, 1.28], [0.205, 1.42], [0.22, 1.56], [0.252, 1.72], [0.268, 1.84], [0.258, 1.93], [0.18, 1.99], [0.07, 2.02], [0, 2.025]];
const TORSO_F = [[0.19, 1.28], [0.163, 1.44], [0.178, 1.58], [0.215, 1.74], [0.225, 1.84], [0.212, 1.93], [0.15, 1.99], [0.065, 2.02], [0, 2.025]];
const HIPS = [[0, 1.04], [0.13, 1.06], [0.195, 1.13], [0.212, 1.22], [0.205, 1.33]];
const LEG_SKIN = [[0, 1.22], [0.085, 1.2], [0.092, 1.1], [0.085, 0.95], [0.068, 0.74], [0.06, 0.64], [0.066, 0.52], [0.058, 0.38], [0.04, 0.2], [0.036, 0.12], [0, 0.1]];
const LEG_PANTS = [[0, 1.22], [0.1, 1.2], [0.104, 1.1], [0.095, 0.92], [0.082, 0.7], [0.078, 0.6], [0.076, 0.45], [0.073, 0.25], [0.074, 0.13], [0.06, 0.11], [0, 0.1]];
const LEG_JEANS = [[0, 1.22], [0.103, 1.2], [0.107, 1.1], [0.098, 0.92], [0.085, 0.7], [0.081, 0.6], [0.08, 0.45], [0.079, 0.3], [0.082, 0.19], [0.072, 0.17], [0, 0.16]];
const LEG_WIDE = [[0, 1.22], [0.11, 1.2], [0.112, 1.0], [0.104, 0.7], [0.1, 0.4], [0.102, 0.15], [0.08, 0.12], [0, 0.11]];
const ARM = [[0, 1.965], [0.045, 1.958], [0.062, 1.93], [0.063, 1.86], [0.057, 1.72], [0.049, 1.6], [0.05, 1.52], [0.045, 1.42], [0.035, 1.32], [0.03, 1.29], [0, 1.28]];
const SLEEVE_TEE = [[0, 1.968], [0.06, 1.96], [0.078, 1.928], [0.08, 1.85], [0.078, 1.72]];
const SLEEVE_S = [[0, 1.968], [0.062, 1.96], [0.076, 1.93], [0.075, 1.85], [0.071, 1.72]];
const SLEEVE_ROLL = [[0, 1.968], [0.062, 1.96], [0.077, 1.93], [0.075, 1.85], [0.069, 1.72], [0.063, 1.6]];
const SLEEVE_L = [[0, 1.968], [0.062, 1.96], [0.077, 1.93], [0.075, 1.85], [0.068, 1.72], [0.061, 1.6], [0.059, 1.5], [0.054, 1.4], [0.05, 1.335]];
const SKIRT_PARTY = [[0.17, 1.42], [0.205, 1.3], [0.27, 1.1], [0.35, 0.9], [0.41, 0.76], [0.415, 0.74]];
const SKIRT_SUN = [[0.165, 1.42], [0.2, 1.3], [0.235, 1.1], [0.27, 0.85], [0.295, 0.62], [0.297, 0.6]];
const SKIRT_MIDI = [[0.19, 1.36], [0.214, 1.25], [0.24, 1.05], [0.262, 0.8], [0.272, 0.58], [0.274, 0.56]];
const NECK = [[0, 1.95], [0.054, 1.96], [0.05, 2.06], [0.052, 2.16], [0, 2.2]];

// trang phục → áo + phần dưới
const OUTFITS = {
  tee: { top: 'tee', bottom: 'jeans' },
  plaid: { top: 'plaid', bottom: 'jeans' },
  blouse: { top: 'blouse', bottom: 'jeans' },
  shirt: { top: 'shirt', bottom: 'trousers' },
  blazer: { top: 'blazer', bottom: 'trousers' },
  sundress: { top: 'sundress', bottom: 'legs' },
  skirt: { top: 'teeIn', bottom: 'skirt' },
  dress: { top: 'dress', bottom: 'legs' },
  aodai: { top: 'aodai', bottom: 'wide' },
};

/** Dựng geometry một dáng người. hi = bản chi tiết (ở gần); bản đơn giản cùng tỉ lệ, bỏ chi tiết nhỏ. */
function buildShape({ gender, outfit, hair, glasses, shoe }, hi) {
  const { hw, pos } = rest(gender, hair);
  const P = [];
  const add = (bone, slot, geo, tr, line = true, pat = 0) => part(P, bone, slot, geo, tr, line, pat);
  const f = gender === 'f';
  const { top, bottom } = OUTFITS[outfit] || OUTFITS.tee;
  const LS = hi ? 14 : 8;
  const RS = hi ? 10 : 6;
  const H = B.head;
  const hc = (x, y, z) => [HC[0] + x, HC[1] + y, HC[2] + z];
  const legSlot = bottom === 'legs' || bottom === 'skirt' ? S.skin : bottom === 'wide' ? S.white : S.bottom;
  const jeans = bottom === 'jeans';

  // ── chân + giày
  for (const k of [0, 1]) {
    const sx = k ? 1 : -1;
    const x = pos[B.th[k]][0];
    const w = chainW([[B.ft[k], 0.1], [B.kn[k], 0.18], [B.kn[k], 0.56], [B.th[k], 0.72]]);
    const prof = legSlot === S.skin ? LEG_SKIN : bottom === 'wide' ? LEG_WIDE : jeans ? (f ? scaleR(LEG_JEANS, 0.9) : LEG_JEANS) : f ? scaleR(LEG_PANTS, 0.92) : LEG_PANTS;
    add(w, legSlot, lathe(prof, RS + 2), { p: [x, 0, 0] }, true, jeans ? PAT.denim : 0);
    if (jeans) add(B.kn[k], S.bottom, ring(f ? 0.073 : 0.08, 0.014, RS + 4), { p: [x, 0.18, 0], r: FLAT }, true, PAT.cuff); // gấu xắn
    buildShoe(add, B.ft[k], x, sx, shoe, f, hi);
  }

  // ── hông
  const hipsW = chainW([[B.hips, 1.28], [B.spine, 1.42]]);
  if (bottom !== 'legs' && bottom !== 'skirt') add(hipsW, legSlot, lathe(scaleR(HIPS, hw), LS + 2), { s: [1, 1, 0.72] }, true, jeans ? PAT.denim : 0);
  if (jeans && hi) {
    // túi sau
    for (const sx of [-1, 1]) add(B.hips, S.bottom, BOX, { p: [sx * 0.085, 1.1, -0.2 * hw * 0.72 + 0.003], r: [0.1, sx * 0.25, 0], s: [0.085, 0.1, 0.01] }, false, PAT.denim);
  }
  const skirtW = (x, y) => {
    const s = 0.6 * clamp01((1.15 - y) / 0.4) * Math.min(1, Math.abs(x) / 0.2);
    return [[B.hips, 1 - s], [x < 0 ? B.th[0] : B.th[1], s]];
  };
  if (bottom === 'skirt') add(skirtW, S.bottom, lathe(SKIRT_MIDI, LS + 4), { s: [1, 1, 0.85] });

  // ── thân áo
  const torso = f ? TORSO_F : TORSO_M;
  const upper = torso.filter(([, y]) => y > 1.3);
  const untucked = top === 'tee' || top === 'plaid' || top === 'blouse';
  const flare = top === 'blouse' ? 0.02 : 0;
  const jacket =
    top === 'blazer' ? [[0.228, 1.12], [0.224, 1.22], ...scaleR(upper, 1, 0.014)]
      : untucked ? [[(0.232 + flare) * hw, 1.16], [0.228 * hw, 1.24], [0.222 * hw, 1.34], ...scaleR(upper.filter(([, y]) => y > 1.4), 1, 0.008)]
        : torso;
  const torsoW = chainW([[B.hips, 1.28], [B.spine, 1.44], [B.spine, 1.58], [B.chest, 1.72]]);
  const topPat = top === 'plaid' ? PAT.plaid : top === 'tee' || top === 'teeIn' ? PAT.knit : 0;
  add(torsoW, S.top, lathe(jacket, LS + 2), { s: [1, 1, 0.7] }, true, topPat);
  const front = (x, y) => {
    const r = profR(jacket, y);
    return 0.7 * Math.sqrt(Math.max(0, r * r - x * x));
  };
  if (untucked) add(hipsW, S.top, ring((0.232 + flare) * hw, 0.012, LS + 10), { p: [0, 1.165, 0], r: FLAT, s: [1, 0.7, 1] }, true, topPat);
  add(chainW([[B.chest, 2.0], [H, 2.13]]), S.skin, lathe(f ? NECK : scaleR(NECK, 1.15), RS), { s: [1, 1, 0.9] });

  if (top === 'dress' || top === 'sundress') {
    add(skirtW, S.top, lathe(top === 'dress' ? SKIRT_PARTY : SKIRT_SUN, LS + 4), { s: [1, 1, 0.85] });
    if (top === 'dress') add(skirtW, S.white, ring(0.413, 0.016, 36), { p: [0, 0.745, 0], r: FLAT, s: [1, 0.85, 1] });
    add(B.spine, S.accent, ring(0.17, 0.016, 28), { p: [0, 1.41, 0], r: FLAT, s: [1, 0.7, 1] });
  } else if (top === 'aodai') {
    // hai tà áo dài trước / sau, đung đưa theo chân
    const flap = (x, y) => {
      const s = 0.5 * clamp01((1.1 - y) / 0.5);
      return [[B.hips, 1 - s], [B.th[0], s / 2], [B.th[1], s / 2]];
    };
    for (const z of [1, -1]) add(flap, S.top, BOX, { p: [0, 0.92, z * 0.166], r: [z * 0.06, 0, 0], s: [0.27 * hw, 0.84, 0.018] });
    add(B.neck, S.top, tube(0.062, 0.066, 0.085), { p: [0, 2.03, 0] });
    if (hi) add(B.chest, S.accent, BOX, { p: [0.07, 1.93, front(0.07, 1.93) + 0.004], r: [-0.2, 0, -0.9], s: [0.15, 0.012, 0.006] }, false);
  } else if (!untucked && top !== 'blazer') {
    // áo bỏ vào quần / chân váy: thắt lưng hoặc cạp váy
    const belt = bottom === 'skirt' ? S.bottom : S.sole;
    add(B.hips, belt, ring(0.205 * hw, 0.02, 28), { p: [0, 1.3, 0], r: FLAT, s: [1, 0.72, 1] });
    if (hi && bottom !== 'skirt') add(B.hips, S.white, BOX, { p: [0, 1.3, 0.205 * hw * 0.72 + 0.012], s: [0.04, 0.03, 0.01] }, false);
  }

  // cổ áo + chi tiết trước ngực
  if (top === 'tee' || top === 'teeIn' || top === 'blouse' || top === 'sundress') {
    add(B.chest, S.top, ring(0.06, 0.011, 16), { p: [0, 1.995, 0.004], r: FLAT, s: [1, 0.9, 1] }, true, topPat);
  }
  if (top === 'plaid' || top === 'shirt') {
    add(B.chest, S.top, ring(0.064, 0.014, 14), { p: [0, 1.995, 0], r: FLAT, s: [1, 0.9, 1] }, true, topPat);
    for (const sx of [-1, 1]) add(B.chest, S.top, BOX, { p: [sx * 0.042, 1.985, 0.1], r: [-0.45, 0, sx * 0.9], s: [0.07, 0.042, 0.012] }, true, topPat);
    if (hi) {
      const ys = top === 'plaid' ? [1.9, 1.78, 1.66, 1.54, 1.42, 1.3] : [1.88, 1.76, 1.64, 1.52];
      for (const y of ys) add(y > 1.62 ? B.chest : B.spine, top === 'plaid' ? S.ink : S.white, SPH_S, { p: [0, y, front(0, y) + 0.003], s: [0.008, 0.008, 0.004] }, false);
      if (top === 'plaid') for (const sx of [-1, 1]) add(B.chest, S.top, BOX, { p: [sx * 0.1, 1.79, front(sx * 0.1, 1.79) + 0.002], r: [-0.05, sx * 0.35, 0], s: [0.085, 0.095, 0.01] }, false, PAT.plaid);
    }
  }
  if (top === 'blazer' && hi) {
    const z = front(0, 1.86);
    add(B.chest, S.white, BOX, { p: [0, 1.87, z - 0.004], r: [-0.12, 0, 0], s: [0.1, 0.22, 0.012] }, false);
    add(B.chest, S.accent, BOX, { p: [0, 1.85, z + 0.004], r: [-0.12, 0, 0], s: [0.03, 0.2, 0.008] }, false);
    for (const sx of [-1, 1]) {
      add(B.chest, S.top, BOX, { p: [sx * 0.062, 1.85, z + 0.006], r: [-0.12, 0, sx * 0.32], s: [0.045, 0.27, 0.014] }, false);
      add(B.chest, S.white, BOX, { p: [sx * 0.042, 1.985, 0.1], r: [-0.45, 0, sx * 0.9], s: [0.06, 0.04, 0.012] }, false);
    }
    for (const y of [1.52, 1.43]) add(B.spine, S.ink, SPH_S, { p: [0, y, front(0, y) + 0.003], s: [0.011, 0.011, 0.005] }, false);
    add(B.chest, S.accent, BOX, { p: [0.125, 1.8, front(0.125, 1.8) + 0.004], r: [0, 0.4, 0], s: [0.045, 0.02, 0.008] }, false);
  }

  // ── tay: một ống liền vai → cổ tay, gập mềm ở khuỷu; tay áo phủ ngoài
  const sleeve = { tee: SLEEVE_TEE, teeIn: SLEEVE_TEE, blouse: SLEEVE_ROLL, sundress: SLEEVE_S, shirt: SLEEVE_ROLL, plaid: SLEEVE_L, blazer: SLEEVE_L, aodai: SLEEVE_L }[top];
  for (const k of [0, 1]) {
    const sx = k ? 1 : -1;
    const x = pos[B.sh[k]][0];
    const w = chainW([[B.hd[k], 1.3], [B.el[k], 1.36], [B.el[k], 1.54], [B.sh[k], 1.66]]);
    add(w, S.skin, lathe(scaleR(ARM, f ? 0.94 : 1.08), RS), { p: [x, 0, 0] });
    add(B.sh[k], sleeve ? S.top : S.skin, SPH_M, { p: [x, 1.9, 0], s: f ? 0.058 : 0.064 }, true, sleeve ? topPat : 0);
    if (sleeve) {
      add(w, S.top, lathe(f ? scaleR(sleeve, 0.95) : sleeve, RS), { p: [x, 0, 0] }, true, topPat);
      const end = sleeve[sleeve.length - 1];
      if (sleeve === SLEEVE_ROLL) add(B.el[k], S.top, ring(end[0] + 0.004, 0.014, RS + 4), { p: [x, end[1] + 0.012, 0], r: FLAT }, true, topPat); // xắn tay
      if (sleeve === SLEEVE_L && top !== 'aodai') add(B.el[k], top === 'blazer' ? S.white : S.top, tube(0.049, 0.049, 0.03), { p: [x, 1.335, 0] }, true, topPat);
    }
    // bàn tay (lòng bàn tay hướng vào thân)
    const hd = B.hd[k];
    add(hd, S.skin, SPH_M, { p: [x, 1.245, 0.004], s: [0.022, 0.046, 0.04] });
    if (hi) {
      for (let i = 0; i < 4; i++) add(hd, S.skin, SPH_S, { p: [x - sx * 0.006, 1.19 + Math.abs(i - 1.5) * 0.006, -0.023 + i * 0.015], r: [0, 0, -sx * 0.15], s: [0.0095, 0.03, 0.009] }, false);
      add(hd, S.skin, SPH_S, { p: [x - sx * 0.012, 1.235, 0.036], r: [-0.5, 0, -sx * 0.3], s: [0.011, 0.025, 0.011] }, false);
    }
  }

  // ── đầu + mặt
  add(H, S.skin, headGeo(hi ? 22 : 12, gender), { p: HC });
  for (const sx of [-1, 1]) {
    add(H, S.skin, SPH_M, { p: hc(sx * 0.13, -0.008, -0.004), r: [0, sx * 0.3, 0], s: [0.018, 0.036, 0.025] });
    if (hi) add(H, S.shade, SPH_S, { p: hc(sx * 0.139, -0.01, 0.005), r: [0, sx * 0.3, 0], s: [0.008, 0.021, 0.01] }, false);
  }
  if (hi) buildFace(add, f, glasses);
  else {
    for (const sx of [-1, 1]) {
      add(H, S.ink, SPH_S, { p: hc(sx * EYE.x, EYE.y, fz(sx * EYE.x, EYE.y) - 0.002), s: [0.012, 0.008, 0.005] }, false);
      add(H, S.hair, BOX, { p: hc(sx * 0.045, 0.048, fz(sx * 0.045, 0.048)), r: [0, 0, -sx * 0.08], s: [0.034, 0.008, 0.006] }, false);
    }
    add(H, S.skin, SPH_S, { p: hc(0, -0.032, fz(0, -0.032)), s: [0.014, 0.016, 0.014] }, false);
    add(H, S.lip, SPH_S, { p: hc(0, MOUTH_Y, fz(0, MOUTH_Y)), s: [0.02, 0.006, 0.005] }, false);
  }

  // ── tóc
  buildHair(add, hair, hi, !f);

  return { geo: mergeGeometries(P.map((q) => q.g)), lineParts: P.filter((q) => q.line).map((q) => q.g), hull: null };
}

/** Giày: boots (boot da cổ cao, đế dày), sneakers (trắng đế dày), loafers, flats (búp bê), heels (gót thấp). */
function buildShoe(add, ft, x, sx, shoe, f, hi) {
  const k = f ? 0.9 : 1;
  if (shoe === 'boots') {
    add(ft, S.sole, SPH_M, { p: [x, 0.024, 0.042], s: [0.062 * k, 0.026, 0.15 * k] });
    add(ft, S.shoe, SPH_M, { p: [x, 0.072, 0.062], s: [0.058 * k, 0.055, 0.12 * k] });
    add(ft, S.shoe, tube(0.064 * k, 0.06 * k, 0.2, hi ? 12 : 8), { p: [x, 0.15, -0.005] });
    if (hi) {
      add(ft, S.shoe, ring(0.064 * k, 0.012, 14), { p: [x, 0.25, -0.005], r: FLAT }); // cổ boot độn
      for (const y of [0.1, 0.14, 0.18, 0.22]) add(ft, S.sole, BOX, { p: [x, y, 0.058 * k + 0.004], r: [0.2, 0, 0], s: [0.04, 0.006, 0.006] }, false);
    }
  } else if (shoe === 'sneakers') {
    add(ft, S.sole, SPH_M, { p: [x, 0.026, 0.04], s: [0.058 * k, 0.026, 0.145 * k] });
    add(ft, S.shoe, SPH_M, { p: [x, 0.066, 0.05], s: [0.054 * k, 0.05, 0.125 * k] });
    add(ft, S.shoe, tube(0.05 * k, 0.056 * k, 0.09), { p: [x, 0.09, -0.02] });
    if (hi) add(ft, S.accent, BOX, { p: [x + sx * 0.05 * k, 0.065, 0.03], r: [0, 0, 0], s: [0.006, 0.02, 0.08] }, false);
  } else {
    // giày da thấp / búp bê / gót thấp
    const low = shoe === 'flats' || shoe === 'heels';
    add(ft, S.sole, SPH_M, { p: [x, 0.016, 0.04], s: [0.05 * k, 0.016, 0.135 * k] });
    add(ft, S.shoe, SPH_M, { p: [x, 0.05, 0.055], s: [0.05 * k, low ? 0.034 : 0.045, 0.12 * k] });
    if (!low) add(ft, S.shoe, tube(0.046, 0.052, 0.07), { p: [x, 0.08, -0.02] });
    if (shoe === 'heels') add(ft, S.sole, tube(0.012, 0.016, 0.06, 6), { p: [x, 0.03, -0.075] });
  }
}

/** Mặt tả thực: mắt hạnh, nếp mí, mi, lông mày tự nhiên, mũi, môi; mí (chớp mắt), mắt liếc, miệng mở. */
function buildFace(add, f, glasses) {
  const H = B.head;
  const hc = (x, y, z) => [HC[0] + x, HC[1] + y, HC[2] + z];
  const arc = (bone, slot, a, b, c, w, th, taper = 0.3) => add(bone, slot, lockGeo([a, b, c], w, th, { taper }), { p: HC }, false);
  for (const sx of [-1, 1]) {
    const ex = sx * EYE.x;
    const ey = EYE.y;
    const zf = fz(ex, ey);
    // lòng trắng hình hạnh nhân, đuôi mắt hơi xếch
    add(H, S.white, SPH_M, { p: hc(ex, ey, zf - 0.003), r: [0, sx * 0.35, -sx * 0.08], s: [0.019, 0.0115, 0.01] }, false);
    add(B.gaze, S.iris, SPH_M, { p: hc(ex, ey, zf + 0.004), s: [0.0088, 0.0088, 0.004] }, false);
    add(B.gaze, S.ink, SPH_S, { p: hc(ex, ey, zf + 0.0062), s: [0.0042, 0.0042, 0.002] }, false);
    add(B.gaze, S.white, SPH_S, { p: hc(ex + 0.003, ey + 0.003, zf + 0.0074), s: 0.0018 }, false);
    // mí (xương lids co giãn để chớp)
    add(B.lids, S.skin, SPH_M, { p: hc(ex, ey, zf - 0.002), r: [0, sx * 0.35, -sx * 0.08], s: [0.021, 0.0135, 0.012] }, false);
    const z = (x, y, d = 0) => fz(x, y) + d;
    // viền mi trên, mi dưới mờ, nếp mí
    arc(H, S.ink, [ex - sx * 0.019, ey + 0.001, z(ex - sx * 0.019, ey) + 0.001], [ex, ey + 0.018, z(ex, ey) + 0.006], [ex + sx * 0.021, ey + 0.004, z(ex + sx * 0.021, ey) + 0.001], f ? 0.0045 : 0.0032, 0.002);
    arc(H, S.shade, [ex - sx * 0.016, ey - 0.003, z(ex, ey)], [ex, ey - 0.013, z(ex, ey) + 0.003], [ex + sx * 0.019, ey - 0.001, z(ex, ey)], 0.0022, 0.0015, 0.2);
    arc(H, S.shade, [ex - sx * 0.019, ey + 0.006, z(ex, ey) + 0.001], [ex, ey + 0.024, z(ex, ey) + 0.005], [ex + sx * 0.022, ey + 0.008, z(ex, ey)], 0.0035, 0.0015, 0.4);
    // lông mày
    const by = f ? 0.056 : 0.051;
    arc(H, S.hair, [sx * 0.014, 0.043, z(sx * 0.014, 0.043, 0.003)], [sx * 0.045, by, z(sx * 0.045, by, 0.005)], [sx * 0.075, 0.044, z(sx * 0.075, 0.044, 0.002)], f ? 0.0068 : 0.0105, 0.004, 0.55);
  }
  // mũi: sống mũi + đầu mũi + cánh mũi + lỗ mũi
  add(H, S.skin, SPH_M, { p: hc(0, -0.006, fz(0, -0.006) - 0.002), r: [-0.25, 0, 0], s: [0.0095, 0.03, 0.011] }, false);
  add(H, S.skin, SPH_M, { p: hc(0, -0.033, fz(0, -0.033) + 0.003), s: [0.0135, 0.012, 0.013] }, false);
  for (const sx of [-1, 1]) {
    add(H, S.skin, SPH_S, { p: hc(sx * 0.0135, -0.037, fz(sx * 0.0135, -0.037)), s: [0.0095, 0.0085, 0.009] }, false);
    add(H, S.shade, SPH_S, { p: hc(sx * 0.007, -0.045, fz(0, -0.045) + 0.006), s: [0.005, 0.0025, 0.003] }, false);
  }
  // miệng: lòng miệng (xương mouth co giãn để mở), lưỡi, môi trên, môi dưới (xương jaw)
  const mz = fz(0, MOUTH_Y) + 0.001;
  const top = MOUTH_Y + 0.005;
  add(B.mouth, S.mouth, new THREE.SphereGeometry(1, 12, 5, 0, TAU, Math.PI / 2, Math.PI / 2), { p: hc(0, top, mz), r: [0.15, 0, 0], s: [0.021, 0.014, 0.006] }, false);
  add(B.mouth, S.lip, SPH_S, { p: hc(0, top - 0.01, mz + 0.003), s: [0.01, 0.005, 0.004] }, false);
  add(H, S.lip, SPH_M, { p: hc(0, top + 0.0025, mz + 0.002), s: [0.021, 0.0045, 0.0055] }, false);
  add(B.jaw, S.lip, SPH_M, { p: hc(0, MOUTH_Y - 0.006, mz + 0.001), s: [0.017, 0.0058, 0.0062] }, false);
  if (glasses) {
    for (const sx of [-1, 1]) {
      const zf = fz(sx * EYE.x, EYE.y);
      add(H, S.ink, new THREE.TorusGeometry(0.03, 0.0035, 4, 18), { p: hc(sx * EYE.x, EYE.y, zf + 0.014), s: [1.1, 0.85, 1] }, false);
      add(H, S.ink, BOX, { p: hc(sx * 0.126, EYE.y + 0.006, -0.03), r: [0, sx * 0.25, 0], s: [0.004, 0.004, 0.13] }, false);
    }
    add(H, S.ink, BOX, { p: hc(0, EYE.y + 0.006, fz(0, EYE.y) + 0.013), s: [0.026, 0.004, 0.004] }, false);
  }
}

/** Tóc: lớp ôm đầu + lọn (bản chi tiết). Đuôi ngựa / tóc dài gắn xương tail để lắc theo quán tính. */
function buildHair(add, hair, hi, male) {
  const H = B.head;
  const hc = (x, y, z) => [HC[0] + x, HC[1] + y, HC[2] + z];
  add(H, S.hair, hairShell(hair, hi, male), { p: HC });
  const lock = (bone, pts, w, th, o = {}, slot = S.hair, line = false) => add(bone, slot, lockGeo(pts, w, th, { ...o, seg: hi ? o.seg || 6 : 3, rad: hi ? o.rad || 5 : 4 }), { p: HC }, line);
  const alt = (i) => (i % 2 ? S.hairHi : S.hair);
  if (hair === 'long') {
    const back = chainW([[B.tail, HC[1] - 0.11], [H, HC[1] - 0.02]]);
    const n = hi ? 9 : 4;
    for (let i = 0; i < n; i++) {
      const az = Math.PI + (i - (n - 1) / 2) * (hi ? 0.22 : 0.5);
      const [sx, cz] = [Math.sin(az), Math.cos(az)];
      const d = Math.abs(i - (n - 1) / 2);
      lock(back, [[sx * 0.13, -0.05, cz * 0.145], [sx * 0.155, -0.22, cz * 0.175], [sx * 0.14, -0.42 - d * 0.012, cz * 0.17]], hi ? 0.05 : 0.1, 0.016, { seg: 8, taper: 0.5 }, alt(i), true);
    }
    const side = chainW([[B.chest, HC[1] - 0.18], [H, HC[1] - 0.05]]);
    for (const sx of [-1, 1]) {
      lock(side, [[sx * 0.125, 0.0, 0.05], [sx * 0.15, -0.17, 0.075], [sx * 0.14, -0.32, 0.115]], 0.036, 0.013, { seg: 7, taper: 0.6 }, S.hair, hi);
      if (hi) lock(H, [[sx * 0.015, 0.15, 0.12], [sx * 0.1, 0.12, 0.145], [sx * 0.124, 0.0, 0.112]], 0.028, 0.009, { taper: 0.5 });
    }
  }
  if (hair === 'bob') {
    const n = hi ? 10 : 0;
    for (let i = 0; i < n; i++) {
      const az = (i < 5 ? -1 : 1) * (1.1 + (i % 5) * 0.46);
      const [sx, cz] = [Math.sin(az), Math.cos(az)];
      lock(H, [[sx * 0.14, -0.06, cz * 0.155], [sx * 0.152, -0.11, cz * 0.168], [sx * 0.13, -0.15, cz * 0.145]], 0.045, 0.013, { taper: 0.55 }, alt(i));
    }
    if (hi) for (let i = 0; i < 3; i++) lock(H, [[-0.04 + i * 0.012, 0.155, 0.08], [0.02 + i * 0.02, 0.15, 0.14], [0.07 + i * 0.018, 0.09 - i * 0.01, 0.125]], 0.028, 0.009, { taper: 0.6 }, alt(i));
  }
  if (hair === 'side' && hi) {
    // rẽ ngôi lệch, phần trên vuốt sang một bên
    for (let i = 0; i < 6; i++) lock(H, [[-0.045 + i * 0.011, 0.165, 0.03], [0.0 + i * 0.018, 0.178, 0.11], [0.04 + i * 0.014, 0.125 - i * 0.008, 0.1 - i * 0.012]], 0.03, 0.01, { taper: 0.7 });
  }
  if ((hair === 'ponytail' || hair === 'bun') && hi) {
    // vài sợi mai rủ hai bên thái dương
    for (const sx of [-1, 1]) lock(H, [[sx * 0.095, 0.115, 0.1], [sx * 0.13, 0.045, 0.11], [sx * 0.124, -0.045, 0.1]], 0.016, 0.006, { taper: 0.7 });
  }
  if (hair === 'ponytail') {
    add(B.tail, S.accent, ring(0.024, 0.009, 10), { p: hc(0, 0.02, -0.152), r: [0.3, 0, 0] });
    lock(B.tail, [[0, 0.02, -0.155], [0, -0.06, -0.24], [0, -0.32, -0.2]], 0.05, 0.034, { seg: 8, rad: 6, taper: 0.8 }, S.hair, true);
    if (hi) lock(B.tail, [[0.008, 0.015, -0.16], [0.025, -0.06, -0.23], [0.015, -0.26, -0.21]], 0.024, 0.016, { taper: 0.8 }, S.hairHi);
  }
  if (hair === 'bun') {
    add(H, S.hair, hairBun(hi), { p: hc(0, -0.03, -0.15) });
    add(H, S.accent, ring(0.045, 0.008, 14), { p: hc(0, -0.03, -0.122) });
  }
}

/** Lớp viền: cùng các khối, phình ra theo pháp tuyến, vẽ mặt sau màu mực. */
function hullOf(shape, k) {
  if (!shape.hull) {
    const g = mergeGeometries(shape.lineParts);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k);
    for (const a of ['slot', 'pat', 'puv']) g.deleteAttribute(a);
    shape.hull = g;
    shape.lineParts = null;
  }
  return shape.hull;
}

const shapes = new Map();
function shapeFor(o, level) {
  const key = `${level}|${o.gender}|${o.outfit}|${o.hair}|${o.shoe}|${o.glasses ? 1 : 0}`;
  let sh = shapes.get(key);
  if (!sh) shapes.set(key, (sh = buildShape(o, level === 'hi')));
  return sh;
}

const hullMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
/**
 * Mỗi người một material (chung một chương trình shader): màu lấy từ uPal[slot];
 * chất liệu vải vẽ trong fragment, mờ dần khi ở xa (fwidth) để không bị nhiễu sọc.
 */
function onPersonCompile(sh) {
  sh.uniforms.uPal = { value: this.userData.pal };
  sh.uniforms.uPat2 = { value: this.userData.pat2 };
  sh.vertexShader =
    `attribute float slot;\nattribute float pat;\nattribute vec2 puv;\nuniform vec3 uPal[${NPAL}];\nvarying float vPat;\nvarying vec2 vPuv;\n` +
    sh.vertexShader.replace('#include <color_vertex>', 'vColor = uPal[int(slot + 0.5)];\nvPat = pat;\nvPuv = puv;');
  sh.fragmentShader =
    'varying float vPat;\nvarying vec2 vPuv;\nuniform vec3 uPat2;\nfloat h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
    sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      if (vPat > 0.5) {
        vec2 q = vPuv;
        float near = clamp(1.0 - fwidth(q.x) * 30.0, 0.0, 1.0);
        vec3 c = diffuseColor.rgb;
        if (vPat < 1.5) {
          // denim: vân chéo + hạt, bạc màu ở đùi và gối
          float tw = sin((q.x + q.y) * 160.0);
          float n = h21(floor(q * 90.0));
          c *= 1.0 + near * (0.05 * tw + 0.08 * (n - 0.5));
          float fade = smoothstep(0.25, 0.0, abs(q.y - 0.95)) * 0.22 + smoothstep(0.1, 0.0, abs(q.y - 0.62)) * 0.15;
          c = mix(c, c * 1.55 + vec3(0.05), fade);
        } else if (vPat < 2.5) {
          // caro flannel: dải đậm hai chiều (giao nhau đậm hơn) + chỉ sáng mảnh
          vec2 g = fract(q / ${PATTERN.toFixed(2)});
          float a = smoothstep(0.44, 0.40, g.x);
          float b = smoothstep(0.44, 0.40, g.y);
          float th = max(smoothstep(0.035, 0.0, abs(g.x - 0.72)), smoothstep(0.035, 0.0, abs(g.y - 0.72)));
          vec3 pc = mix(c, uPat2, 0.5 * a + 0.5 * b);
          pc = mix(pc, vec3(0.95), th * 0.4);
          c = mix(mix(c, uPat2, 0.45), pc, near);
        } else if (vPat < 3.5) {
          // vải thun: nếp nhăn mềm
          c *= 1.0 + near * 0.03 * sin(q.y * 41.0 + sin(q.x * 17.0) * 2.3) * sin(q.x * 9.0 + q.y * 7.0);
        } else {
          c = c * 1.35 + vec3(0.04); // gấu jean xắn: mặt trái vải sáng hơn
        }
        diffuseColor.rgb = c;
      }`,
    );
}
const WARM = new THREE.Color('#ffe2c4');
function personMat(o) {
  const m = new THREE.MeshToonMaterial({ gradientMap, vertexColors: true, side: THREE.DoubleSide });
  const c = (v) => new THREE.Color(v);
  const skin = c(o.skin);
  const hair = c(o.hairColor);
  m.userData.pal = [
    skin, c(o.color), c(o.pants), hair, c(o.shoes), c('#ffffff'), c(INK), c('#ff9db0'), c(o.accent), c('#7a2a36'),
    c(o.iris), c(o.lip), skin.clone().multiplyScalar(0.78), hair.clone().lerp(WARM, 0.1), c(o.sole),
  ];
  m.userData.pat2 = c(o.color).multiplyScalar(0.22).lerp(c('#141a2e'), 0.4);
  m.onBeforeCompile = onPersonCompile;
  m.customProgramCacheKey = () => 'person-v3';
  return m;
}

const SHOES = {
  boots: ['#b8742c', '#8a5530', '#3a2a20'],
  sneakers: ['#f2f1ec', '#f2f1ec', '#2a2a30'],
  loafers: ['#3b2418', '#1d1a1a'],
  flats: ['#e8d6c0', '#2a2230', '#c0485a', '#f2f1ec'],
  heels: ['#2a2230', '#d8c0a0', '#c43b5c'],
};
const SOLE = { boots: '#4a2e18', sneakers: '#ebe8e1', loafers: '#17131b', flats: '#17131b', heels: '#17131b' };
const DENIM = ['#3f5f8f', '#5f7fa8', '#2c4468', '#7f9cc0', '#4a6a96'];
const SHOE_FOR = {
  tee: ['boots', 'sneakers'], plaid: ['boots', 'sneakers'], blouse: ['sneakers', 'flats', 'boots'],
  shirt: ['loafers'], blazer: ['loafers'], sundress: ['flats', 'sneakers'], skirt: ['flats', 'sneakers'],
  dress: ['heels'], aodai: ['heels', 'flats'],
};

/** Ngoại hình ngẫu nhiên; `color` là sắc chủ đạo của trang phục. Nam: thun / caro / sơ mi / vest; nữ thêm blouse, váy, áo dài. */
export function randomLook(color = pick(PARTY)) {
  const gender = Math.random() < 0.5 ? 'f' : 'm';
  const outfit = gender === 'f' ? pick(['plaid', 'blouse', 'blouse', 'sundress', 'skirt', 'dress', 'aodai']) : pick(['tee', 'tee', 'plaid', 'plaid', 'shirt', 'blazer']);
  const skin = pick(SKINS);
  const { bottom } = OUTFITS[outfit];
  const shoe = pick(SHOE_FOR[outfit]);
  return {
    gender,
    outfit,
    hair: gender === 'f' ? pick(['long', 'long', 'ponytail', 'bob', 'bun']) : pick(['short', 'short', 'side']),
    color,
    skin,
    hairColor: pick(HAIRS),
    iris: pick(['#3b2414', '#4a2e1a', '#2a1a12', '#5a3a22']),
    lip: gender === 'f' ? pick(['#c4606a', '#b85a5e', '#d07078', '#b0505c']) : '#' + new THREE.Color(skin).lerp(new THREE.Color('#a8524a'), 0.16).getHexString(),
    pants: bottom === 'jeans' ? pick(DENIM) : bottom === 'wide' ? '#ffffff' : bottom === 'skirt' ? pick(['#2b2f3a', '#e8dcc8', '#7a2f3a', '#36506e']) : pick(['#26324f', '#3b3f4a', '#e8e2d4', '#1f2a44']),
    shoe,
    shoes: pick(SHOES[shoe]),
    sole: SOLE[shoe],
    accent: pick(PARTY),
    glasses: Math.random() < 0.2,
    stand: pick(['relaxed', 'clasp', 'pocket', 'pocket']),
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
  o[SRY] = -0.15 * c;
  o[HRZ] = -0.045 * s;
  o[CRZ] = -o[HRZ] * 0.7;
  o[BOB] = 0.035 * (0.5 - 0.5 * Math.cos(2 * p)) - 0.03;
  o[SRX] = 0.07;
  const pa = p - 0.25;
  o[A0X] = 0.27 * Math.cos(pa);
  o[A1X] = -0.27 * Math.cos(pa);
  o[A0E] = 0.22 + 0.25 * Math.max(0, -Math.cos(pa - 0.3));
  o[A1E] = 0.22 + 0.25 * Math.max(0, Math.cos(pa - 0.3));
  o[A0Z] = o[A1Z] = 0.09;
  o[HDY] = -(o[HRY] + o[SRY]) * 0.9;
  o[HDX] = -0.04 + 0.02 * Math.cos(2 * p);
  o[HDZ] = -(o[HRZ] + o[CRZ]);
  o[MO] = 0;
}

// kiểu đứng riêng của từng người khi rảnh tay (đè lên tư thế idle)
const STANDS = {
  relaxed() {},
  // hai tay đan trước bụng
  clasp(o) {
    o[A0X] = o[A1X] = -0.3;
    o[A0Z] = o[A1Z] = -0.2;
    o[A0E] = o[A1E] = 0.95;
  },
  // một tay đút túi quần
  pocket(o) {
    o[A1X] = -0.12;
    o[A1Z] = -0.12;
    o[A1E] = 0.6;
  },
};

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
 * Gắn đạo cụ o.prop ('bracelet' | 'flag' | 'mic' | 'balloon') vào `hand` (trục -y dọc cánh tay, đơn vị cảnh).
 * Bóng bay không gắn vào tay mà thả trong g: trả về nó để người gọi cho bay theo tay; còn lại trả null.
 */
export function attachProp(o, hand, g) {
  if (o.prop === 'bracelet') {
    hand.add(mesh(BRACELET, glow(o.color, 2.2), { p: [0, 0.01, 0], r: [Math.PI / 2, 0, 0] }));
  } else if (o.prop === 'flag') {
    hand.add(mesh(POLE, toon('#7a4a1a'), { p: [0, -0.5, 0.03] }));
    hand.add(mesh(FLAG, flagMat(o.color), { p: [0.28, -1.0, 0.03] }));
  } else if (o.prop === 'mic') {
    hand.add(mesh(MIC, toon('#333344'), { p: [0, -0.1, 0.03] }));
    hand.add(mesh(SPH, toon('#c8ccd6'), { p: [0, -0.22, 0.03], s: 0.045 }));
  } else if (o.prop === 'balloon') {
    const float = makeBalloon(o.accent, 0.8);
    g.add(float);
    return float;
  }
  return null;
}

/**
 * Một đồng nghiệp đi tiệc. Mọi tham số đều tuỳ chọn (thiếu thì chọn ngẫu nhiên):
 * color (sắc áo), gender, outfit (tee, plaid, blouse, shirt, blazer, sundress, skirt, dress, aodai), hair, hairColor, skin, iris, lip,
 * pants, shoe (boots, sneakers, loafers, flats, heels), shoes (màu), accent, glasses, stand (relaxed, clasp, pocket),
 * prop: 'bracelet' (vòng tay phát sáng) | 'flag' | 'balloon' | 'mic' | null,
 * act: động tác ban đầu (idle, walk, wave, cheer, clap, dance, dance2, holdHands, talk, flag),
 * phase: lệch thời gian (cùng phase = cùng nhịp), scale.
 * userData.act đổi động tác; userData.step(d) tiến chu kỳ bước khi di chuyển quãng d;
 * userData.speed (đv/giây) và userData.turnRate (rad/giây) do người điều khiển ghi vào để hoà dáng đi, nghiêng khi rẽ.
 */
export function makePerson(opts = {}) {
  if (personFactory) return personFactory(opts);
  const o = randomLook(opts.color);
  for (const k in opts) if (opts[k] !== undefined) o[k] = opts[k];
  if (!OUTFITS[o.outfit]) o.outfit = 'tee';
  // đổi trang phục thì chọn lại giày + quần cho hợp
  if (opts.outfit && !SHOE_FOR[o.outfit].includes(o.shoe) && !opts.shoe) {
    o.shoe = pick(SHOE_FOR[o.outfit]);
    o.shoes = opts.shoes ?? pick(SHOES[o.shoe]);
    o.sole = SOLE[o.shoe];
    const { bottom } = OUTFITS[o.outfit];
    if (!opts.pants) o.pants = bottom === 'jeans' ? pick(DENIM) : bottom === 'wide' ? '#ffffff' : pick(['#26324f', '#3b3f4a', '#1f2a44']);
  }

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
  const float = attachProp(o, hand, g);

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
    if (act === 'idle' && !fid.kind && !float && STANDS[o.stand]) STANDS[o.stand](tgt, tt);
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
      mouth.scale.y = 0.25 + mo * 0.8;
      jaw.position.y = jawY - mo * 0.012;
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
