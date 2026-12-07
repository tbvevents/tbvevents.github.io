// Cây cỏ cho "Turn Up The Colors": cây hoa đa sắc, cây tán tròn, cây thông gắn đèn, bụi cây, luống hoa, cỏ.
// Lá, hoa và cỏ đung đưa theo gió bằng shader (một uniform thời gian chung), không tốn CPU.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, mesh, rand, pick, gradientMap } from './toon.js';
import { RAINBOW, PARTY } from './palette.js';

const WIND = { value: 0 };
let windOn = true;
/** Máy yếu: tắt gió (dùng material thường). Gọi trước khi dựng cảnh. */
export function setPlantDetail({ wind = true } = {}) {
  windOn = wind;
}
/** Gọi mỗi khung hình. */
export function tickPlants(t) {
  WIND.value = t;
}

// Đỉnh lệch ngang theo bình phương độ cao (gốc đứng yên), pha theo vị trí để mỗi cây lắc một nhịp.
function windHook(sh) {
  sh.uniforms.uWind = WIND;
  sh.uniforms.uWindAmp = { value: this.userData.windAmp };
  sh.vertexShader = 'uniform float uWind;\nuniform float uWindAmp;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec3 wO = modelMatrix[3].xyz;
    #ifdef USE_INSTANCING
      wO += mat3(modelMatrix) * instanceMatrix[3].xyz;
    #endif
    float wH = max(position.y, 0.0);
    float wS = sin(uWind * 1.6 + wO.x * 0.3 + wO.z * 0.22) + 0.35 * sin(uWind * 3.4 + wO.z * 0.6 + wO.x * 0.4);
    transformed.xz += vec2(1.0, 0.6) * (wS * uWindAmp * wH * wH);`);
}
function windy(mat, amp) {
  if (!windOn) return mat;
  mat.userData.windAmp = amp;
  mat.onBeforeCompile = windHook;
  mat.customProgramCacheKey = () => 'wind-v1';
  return mat;
}

let M = null;
function mats() {
  if (M) return M;
  M = {
    trunk: toon('#7a5236'),
    leaf: windy(new THREE.MeshToonMaterial({ gradientMap, vertexColors: true }), 0.004),
    bloom: windy(new THREE.MeshToonMaterial({ gradientMap, color: '#ffffff', emissive: '#3a3a5a', emissiveIntensity: 0.35 }), 0.004),
    lights: windy(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 0.004),
    grass: windy(new THREE.MeshToonMaterial({ gradientMap, color: '#ffffff' }), 0.3),
    stem: windy(new THREE.MeshToonMaterial({ gradientMap, color: '#3e9e4e' }), 0.3),
    flower: windy(new THREE.MeshToonMaterial({ gradientMap, color: '#ffffff', emissive: '#30304a', emissiveIntensity: 0.3 }), 0.3),
    shrub: windy(new THREE.MeshToonMaterial({ gradientMap, color: '#ffffff' }), 0.02),
  };
  return M;
}

const LEAVES = ['#4cb35a', '#5fc46b', '#3e9e4e', '#7ccf6e', '#45a85a'];
const PUFF = new THREE.IcosahedronGeometry(1, 1);
const BALL = new THREE.IcosahedronGeometry(1, 2);
const DOT = new THREE.SphereGeometry(1, 8, 6);

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
/** Bản sao geometry đã biến đổi, tô một màu (vertex color), không index (để gộp được mọi loại hình). */
function tinted(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  g.applyMatrix4(_m4.compose(_v.set(...p), _q.setFromEuler(_e.set(...r)), typeof s === 'number' ? _s.setScalar(s) : _s.set(...s)));
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
const pastel = (c, k = 0.45) => '#' + new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k).getHexString();

/** Thân cây phân nhánh đệ quy, gộp làm một mesh. Trả về { geo, tips } (tips: đầu các cành nhỏ nhất). */
function branches(len, radius, depth) {
  const parts = [];
  const tips = [];
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  function grow(start, dir, l, r, d) {
    const end = start.clone().addScaledVector(dir, l);
    const geo = new THREE.CylinderGeometry(r * 0.65, r, l, 6);
    q.setFromUnitVectors(up, dir);
    geo.applyMatrix4(m.compose(start.clone().add(end).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
    parts.push(geo);
    if (d === 0) return tips.push(end);
    const n = d > 2 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const nd = dir.clone().add(new THREE.Vector3(rand(-0.8, 0.8), rand(0.1, 0.6), rand(-0.8, 0.8))).normalize();
      grow(end, nd, l * rand(0.62, 0.78), r * 0.62, d - 1);
    }
  }
  grow(new THREE.Vector3(), new THREE.Vector3(rand(-0.1, 0.1), 1, rand(-0.1, 0.1)).normalize(), len, radius, depth);
  parts.push(new THREE.CylinderGeometry(radius * 0.9, radius * 1.8, 0.35, 8).translate(0, 0.17, 0)); // gốc loe
  return { geo: mergeGeometries(parts), tips };
}

/**
 * Cây hoa nhiều sắc: thân phân nhánh, tán là các cụm "bông" màu nhạt, phủ hoa sáng màu (instanced)
 * và vài quả cầu đèn. `palette`: màu hoa; `size`: tỉ lệ.
 */
export function makeBlossomTree(palette = RAINBOW, size = 1) {
  const { trunk, leaf, bloom } = mats();
  const g = new THREE.Group();
  const { geo, tips } = branches(1.6, 0.22, 4);
  g.add(new THREE.Mesh(geo, trunk));

  const ends = tips.filter((p) => p.y > 1.6);
  const puffs = ends.map((p) => tinted(PUFF, pastel(pick(palette), 0.3), { p: [p.x, p.y + 0.1, p.z], s: rand(0.42, 0.6), r: [rand(0, 3), rand(0, 3), 0] }));
  g.add(new THREE.Mesh(mergeGeometries(puffs), leaf));

  const perTip = 6;
  const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.15, 0), bloom, ends.length * perTip);
  const c = new THREE.Color();
  let i = 0;
  for (const tip of ends) {
    for (let k = 0; k < perTip; k++) {
      _v.set(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize().multiplyScalar(0.5).add(tip);
      _v.y += 0.1;
      flowers.setMatrixAt(i, _m4.compose(_v, _q.setFromEuler(_e.set(rand(0, 6), rand(0, 6), 0)), _s.setScalar(rand(0.8, 1.4))));
      flowers.setColorAt(i, c.set(pick(palette)));
      i++;
    }
  }
  g.add(flowers);

  const orbs = [];
  for (let k = 0; k < 5; k++) {
    const tip = pick(ends);
    orbs.push(tinted(DOT, new THREE.Color(pick(PARTY)).multiplyScalar(1.4), { p: [tip.x, tip.y - 0.35, tip.z], s: 0.12 }));
  }
  g.add(new THREE.Mesh(mergeGeometries(orbs), mats().lights));
  g.scale.setScalar(size);
  return g;
}

/** Cây tán tròn cắt tỉa, điểm vài quả màu. */
export function makeRoundTree(size = 1) {
  const { trunk, leaf } = mats();
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.8, 8), trunk, { p: [0, 0.9, 0] }));
  const parts = [
    tinted(BALL, pick(LEAVES), { p: [0, 2.4, 0], s: 1.2 }),
    tinted(BALL, pick(LEAVES), { p: [0.55, 3.15, 0.2], s: 0.85 }),
    tinted(BALL, pick(LEAVES), { p: [-0.5, 2.95, -0.3], s: 0.8 }),
  ];
  for (let k = 0; k < 12; k++) {
    _v.set(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize();
    parts.push(tinted(DOT, pick(PARTY), { p: [_v.x * 1.18, 2.4 + _v.y * 1.18, _v.z * 1.18], s: 0.11 }));
  }
  g.add(new THREE.Mesh(mergeGeometries(parts), leaf));
  g.scale.setScalar(size);
  return g;
}

/** Cây thông cách điệu, quấn dây đèn nhiều màu, ngôi sao trên ngọn. */
export function makeConeTree(size = 1) {
  const { trunk, leaf, lights } = mats();
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8), trunk, { p: [0, 0.45, 0] }));
  const tiers = [
    [1.45, 1.6, 1.4],
    [1.12, 1.4, 2.3],
    [0.8, 1.2, 3.1],
  ];
  g.add(new THREE.Mesh(mergeGeometries(tiers.map(([r, h, y], i) => tinted(new THREE.ConeGeometry(r, h, 10), LEAVES[i + 1], { p: [0, y, 0] }))), leaf));
  const bulbs = [];
  for (let i = 0; i < 26; i++) {
    const y = 0.85 + i * 0.1;
    const r = Math.max(0.15, 1.5 * (1 - (y - 0.6) / 3.2));
    const a = i * 0.95;
    bulbs.push(tinted(DOT, new THREE.Color(RAINBOW[i % RAINBOW.length]).multiplyScalar(1.6), { p: [Math.sin(a) * r, y, Math.cos(a) * r], s: 0.07 }));
  }
  bulbs.push(tinted(new THREE.OctahedronGeometry(1), new THREE.Color('#fff2a8').multiplyScalar(2.2), { p: [0, 3.85, 0], s: 0.26 }));
  g.add(new THREE.Mesh(mergeGeometries(bulbs), lights));
  g.scale.setScalar(size);
  return g;
}

/** Bụi cây thấp, có hoa li ti nếu `flowers`. */
export function makeBush(size = 1, flowers = true) {
  const g = new THREE.Group();
  const parts = [];
  const n = 3 + Math.floor(Math.random() * 2);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    parts.push(tinted(PUFF, pick(LEAVES), { p: [Math.sin(a) * 0.45, 0.42 + rand(0, 0.15), Math.cos(a) * 0.45], s: rand(0.45, 0.6) }));
  }
  parts.push(tinted(PUFF, pick(LEAVES), { p: [0, 0.75, 0], s: 0.55 }));
  if (flowers) {
    const col = pick(PARTY);
    for (let k = 0; k < 10; k++) {
      _v.set(rand(-1, 1), rand(0, 1), rand(-1, 1)).normalize();
      parts.push(tinted(DOT, col, { p: [_v.x * 0.8, 0.45 + _v.y * 0.6, _v.z * 0.8], s: 0.07 }));
    }
  }
  g.add(new THREE.Mesh(mergeGeometries(parts), mats().leaf));
  g.scale.setScalar(size);
  return g;
}

const STEM = new THREE.CylinderGeometry(0.012, 0.016, 0.42, 4).translate(0, 0.21, 0);
const BLOOM = new THREE.SphereGeometry(1, 8, 6).scale(0.08, 0.1, 0.08).translate(0, 0.45, 0);
const BLADES = mergeGeometries([-0.5, 0, 0.5].map((a, i) => new THREE.ConeGeometry(0.045, 0.45 - i * 0.05, 3).translate(0, 0.22, 0).rotateZ(a * 0.5).translate(a * 0.06, 0, (i - 1) * 0.03)));

/** Hoa rời (instanced): `spots` = [{ x, z, ry? }], toạ độ của nhóm trả về. */
export function makeFlowers(spots, palette = PARTY, y = 0) {
  const { stem, flower } = mats();
  const g = new THREE.Group();
  const stems = new THREE.InstancedMesh(STEM, stem, spots.length);
  const blooms = new THREE.InstancedMesh(BLOOM, flower, spots.length);
  const c = new THREE.Color();
  spots.forEach((s, i) => {
    _m4.compose(_v.set(s.x, y, s.z), _q.setFromEuler(_e.set(0, s.ry ?? rand(0, 6), 0)), _s.setScalar(rand(0.8, 1.25)));
    stems.setMatrixAt(i, _m4);
    blooms.setMatrixAt(i, _m4);
    blooms.setColorAt(i, c.set(pick(palette)));
  });
  g.add(stems, blooms);
  return g;
}

/** Cỏ (instanced, mỗi instance là một khóm 3 lá): `spots` = [{ x, z }]. */
export function makeGrass(spots, y = 0) {
  const tufts = new THREE.InstancedMesh(BLADES, mats().grass, spots.length);
  const c = new THREE.Color();
  spots.forEach((s, i) => {
    tufts.setMatrixAt(i, _m4.compose(_v.set(s.x, y, s.z), _q.setFromEuler(_e.set(0, rand(0, 6), 0)), _s.setScalar(rand(0.7, 1.4))));
    tufts.setColorAt(i, c.set(pick(LEAVES)));
  });
  return tufts;
}

/** Bụi cây (instanced) dọc đường: `spots` = [{ x, z }]. */
export function makeShrubs(spots, y = 0) {
  const geo = new THREE.IcosahedronGeometry(0.6, 1).translate(0, 0.45, 0).scale(1, 0.85, 1);
  const bushes = new THREE.InstancedMesh(geo, mats().shrub, spots.length);
  const c = new THREE.Color();
  spots.forEach((s, i) => {
    bushes.setMatrixAt(i, _m4.compose(_v.set(s.x, y, s.z), _q.setFromEuler(_e.set(0, rand(0, 6), 0)), _s.setScalar(rand(0.7, 1.2))));
    bushes.setColorAt(i, c.set(pick(LEAVES)));
  });
  return bushes;
}

/** Luống hoa chữ nhật w × d có viền gỗ trắng. */
export function makeFlowerBed(w = 3, d = 1.2, palette = PARTY) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(w + 0.3, 0.3, d + 0.3), toon('#ffffff'), { p: [0, 0.15, 0] }));
  g.add(mesh(new THREE.BoxGeometry(w, 0.04, d), toon('#7a5236'), { p: [0, 0.31, 0] }));
  const spots = [];
  const n = Math.round(w * d * 9);
  for (let i = 0; i < n; i++) spots.push({ x: rand(-w / 2 + 0.1, w / 2 - 0.1), z: rand(-d / 2 + 0.1, d / 2 - 0.1) });
  g.add(makeFlowers(spots, palette, 0.31));
  return g;
}
