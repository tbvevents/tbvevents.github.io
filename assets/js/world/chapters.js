// Hành trình 4 chương của "TURN UP THE COLORS · Góp Sắc Thành Xuân", mỗi chương là một đảo sân khấu.
// Mỗi hàm build trả về Group dựng quay về +z; scene.js xoay nó về phía camera của điểm dừng.
// userData.radius: bán kính đảo (scene.js dùng để lượn con đường quanh đảo).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, glow, mesh, rand, pick, textTexture, liveTexture } from './toon.js';
import { EVENT } from '../config.js';
import { t, L } from '../i18n.js';
import { makePerson, makeRobot, makeTrophy } from './characters.js';
import { islandBase, PLATFORM_H, makeFingerprint, makeRainbowArch, makeBalloon } from './decor.js';
import { makeBlossomTree, makeRoundTree, makeConeTree, makeBush, makeFlowerBed } from './plants.js';
import { addWanderers, perform, patrol } from './walkers.js';
import { SAC, FIVE, RAINBOW, PARTY } from './palette.js';

const box = new THREE.BoxGeometry(1, 1, 1);

function place(parent, obj, x, z, ry = 0, y = 0) {
  obj.position.set(x, y, z);
  obj.rotation.y = ry;
  parent.add(obj);
  return obj;
}

// Hệ số đám đông theo sức máy: máy yếu / điện thoại dựng ít người hơn.
let Q = 1;
const qn = (n) => Math.max(1, Math.round(n * Q));
function setTier({ low = false, isMobile = false } = {}) {
  Q = low ? 0.35 : isMobile ? 0.7 : 1;
}

/** Đảo sân khấu: trả về { root, g }; mọi thứ đặt trong g (đã nâng lên mặt sàn). */
function stage(radius, color) {
  const root = new THREE.Group();
  root.add(islandBase(radius, color));
  const g = new THREE.Group();
  g.position.y = PLATFORM_H;
  root.add(g);
  root.userData.radius = radius + 0.55;
  return { root, g };
}

/** Đặt cây và ghi lại vùng chắn của nó cho người lang thang. */
function plant(g, blocked, obj, x, z, r = 1.6, ry = rand(0, 6)) {
  place(g, obj, x, z, ry);
  blocked.push({ x, z, r });
  return obj;
}

/** Chùm bóng bay nhiều màu, đung đưa nhẹ. */
function balloonCluster(n = 5) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const b = makeBalloon(pick(PARTY), rand(0.8, 1.1));
    b.position.set(rand(-0.5, 0.5), rand(0, 0.8), rand(-0.5, 0.5));
    b.rotation.z = rand(-0.25, 0.25);
    g.add(b);
  }
  g.userData.update = (time) => (g.rotation.z = Math.sin(time * 0.9 + n) * 0.05);
  return g;
}

/**
 * Đèn rọi: nón sáng trong suốt quét qua lại. heads: thêm thân đèn moving-head (treo dưới truss);
 * tilt: góc nghiêng gốc (âm = chiếu về phía trước).
 */
function beams(parent, colors, { y = 13, z = -4, spread = 5, x0, tilt = 0, heads = false } = {}) {
  const list = [];
  const geo = new THREE.ConeGeometry(2.2, 14, 24, 1, true).translate(0, -7, 0);
  const headGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.45, 14);
  const lensGeo = new THREE.CircleGeometry(0.2, 16);
  colors.forEach((col, i) => {
    const b = new THREE.Group();
    b.position.set((x0 ?? -((colors.length - 1) * spread) / 2) + i * spread, y, z);
    b.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })));
    if (heads) {
      b.add(mesh(headGeo, toon('#1d2233'), { p: [0, 0.05, 0] }));
      b.add(mesh(lensGeo, glow(col, 2.5), { p: [0, -0.18, 0], r: [Math.PI / 2, 0, 0] }));
      parent.add(mesh(box, toon('#1d2233'), { s: [0.55, 0.3, 0.55], p: [b.position.x, y + 0.42, z] }));
    }
    parent.add(b);
    list.push(b);
  });
  return (time) => list.forEach((b, i) => {
    b.rotation.z = Math.sin(time * 0.9 + i * 1.7) * 0.5;
    b.rotation.x = tilt + Math.cos(time * 0.7 + i) * 0.3;
  });
}

/** Khối chữ vuông có một ký tự trên các mặt (booth "Hợp sắc TERUMO"). */
function letterBlock(ch, color, size = 2.2) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ffffff';
  g.font = '900 italic 190px "Montserrat", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(ch, 128, 140);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshToonMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35 });
  return mesh(box, [toon(color), toon(color), toon(color), toon(color), face, toon(color)], { s: size, p: [0, size / 2, 0] });
}

/** Khung truss dạng lưới: dựng đứng từ y = 0 tới len, tiết diện vuông w. Gộp thành một geometry. */
function trussGeo(len, w = 0.5) {
  const parts = [];
  const h = w / 2;
  const step = 0.6;
  const up = new THREE.Vector3(0, 1, 0);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const bar = (a, b, r) => {
    const d = b.clone().sub(a);
    const geo = new THREE.CylinderGeometry(r, r, d.length(), 5);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
    geo.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    parts.push(geo);
  };
  const corners = [[-h, -h], [h, -h], [h, h], [-h, h]];
  corners.forEach(([x, z]) => bar(V(x, 0, z), V(x, len, z), 0.05));
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = corners[k];
    const [x1, z1] = corners[(k + 1) % 4];
    for (let y = 0, i = 0; y + step <= len + 1e-6; y += step, i++) {
      if (i % 2) bar(V(x0, y, z0), V(x1, y + step, z1), 0.025);
      else bar(V(x1, y, z1), V(x0, y + step, z0), 0.025);
    }
  }
  return mergeGeometries(parts);
}

/** Chậu hoa / bụi cây trang trí theo cặp đối xứng. */
function pairs(g, blocked, make, x, z, r) {
  for (const sx of [-1, 1]) plant(g, blocked, make(), sx * x, z, r);
}

/* ─────────────────────────── 0. Hero: TURN UP THE COLORS ─────────────────────────── */
export function buildHero(opts) {
  setTier(opts);
  const { root, g } = stage(15);
  const blocked = [
    { x: 0, z: 2.2, r: 6.4 }, // 5 người giơ vòng tay
    { x0: -6, x1: 6, z0: 4, z1: 16 }, // chừa khoảng nhìn phía trước
  ];

  // vân tay đa sắc khổng lồ phía sau chữ 2027
  const print = makeFingerprint(8, 16, 1.5);
  print.position.set(0, 9, -12);
  g.add(print);

  // 5 người, 5 sắc, giơ vòng tay phát sáng
  FIVE.forEach((col, i) => {
    const x = (i - 2) * 2.6;
    const p = makePerson({ color: col, prop: 'bracelet', act: 'cheer' });
    place(g, p, x, 3 - Math.abs(i - 2) * 0.8, -x * 0.05);
    perform(p, ['cheer', 'cheer', 'wave', 'dance'], [4, 7]);
  });
  pairs(g, blocked, () => makeBlossomTree(RAINBOW, 1.7), 9, -2, 2);
  pairs(g, blocked, () => makeConeTree(1.15), 12.3, -5, 1.6);
  pairs(g, blocked, () => makeRoundTree(0.95), 6, -8.5, 1.4);
  pairs(g, blocked, () => makeBush(1), 3.8, 7.5, 1);
  pairs(g, blocked, () => makeFlowerBed(3.2, 1.2), 8, 8.5, 2);
  for (const sx of [-1, 1]) {
    place(g, balloonCluster(6), sx * 11.5, 4.5);
    blocked.push({ x: sx * 11.5, z: 4.5, r: 1.2 });
  }
  addWanderers(g, qn(3), { radius: 14, blocked });
  return root;
}

/* ─────────────────────────── 1. BẢN SẮC ─────────────────────────── */
export function buildBanSac(opts) {
  setTier(opts);
  const { root, g } = stage(17);
  const blocked = [{ x: 0, z: 12, r: 3 }];

  // 5 bục lục giác xếp vòng cung: mỗi người bước vào đêm tiệc với màu của chính mình
  const orbs = [];
  FIVE.forEach((col, i) => {
    const a = ((i - 2) / 2) * 0.9;
    const x = Math.sin(a) * 8;
    const z = -Math.cos(a) * 8 + 4;
    const h = 0.8 + (2 - Math.abs(i - 2)) * 0.45;
    const podium = new THREE.Group();
    podium.add(mesh(new THREE.CylinderGeometry(1.95, 2.05, 0.22, 6), toon('#ffffff'), { p: [0, 0.11, 0] }));
    podium.add(mesh(new THREE.CylinderGeometry(1.45, 1.6, h - 0.22, 6), toon(col), { p: [0, 0.22 + (h - 0.22) / 2, 0] }));
    podium.add(mesh(new THREE.TorusGeometry(1.5, 0.07, 6, 6), glow(col, 1.8), { p: [0, h, 0], r: [Math.PI / 2, 0, Math.PI / 6] }));
    const p = makePerson({ color: col, prop: 'bracelet', act: 'cheer' });
    place(podium, p, 0, 0, 0, h);
    perform(p, ['cheer', 'wave', 'dance2', 'cheer'], [3, 6]);
    // quả cầu sáng cùng màu lơ lửng phía trên
    const orb = mesh(new THREE.SphereGeometry(0.55, 20, 14), glow(col, 1.6), { p: [0, h + 4.2, 0] });
    orb.userData.baseY = h + 4.2;
    podium.add(orb);
    orbs.push(orb);
    place(g, podium, x, z, -a);
    blocked.push({ x, z, r: 2.2 });

    // cột đèn LED màu phía sau
    const px = x * 1.25;
    const pz = z * 1.25 - 3;
    const pillar = new THREE.Group();
    pillar.add(mesh(box, toon('#26324f'), { s: [1.4, 0.4, 0.8], p: [0, 0.2, 0] }));
    pillar.add(mesh(box, toon(col, { emissive: col, emissiveIntensity: 0.4 }), { s: [1.0, 8.2, 0.5], p: [0, 4.5, 0] }));
    pillar.add(mesh(box, glow('#ffffff', 1.3), { s: [0.12, 7.6, 0.05], p: [0, 4.5, 0.26] }));
    pillar.add(mesh(box, glow(col, 1.7), { s: [1.2, 0.18, 0.65], p: [0, 8.7, 0] }));
    place(g, pillar, px, pz);
    blocked.push({ x: px, z: pz, r: 0.9 });
  });
  const sweep = beams(g, FIVE, { y: 14, z: -6, spread: 4.5 });
  g.userData.update = (time) => {
    sweep(time);
    orbs.forEach((o, i) => (o.position.y = o.userData.baseY + Math.sin(time * 2 + i) * 0.3));
  };
  pairs(g, blocked, () => makeBlossomTree(RAINBOW, 1.3), 13, 6, 1.8);
  pairs(g, blocked, () => makeRoundTree(1), 14.5, -2.5, 1.4);
  pairs(g, blocked, () => makeConeTree(1.1), 9.5, -11, 1.5);
  pairs(g, blocked, () => makeBush(0.9), 6.5, 9, 0.9);
  addWanderers(g, qn(3), { radius: 15.5, blocked });
  return root;
}

/* ─────────────────────────── 2. HOÀ SẮC ─────────────────────────── */
export function buildHoaSac(opts) {
  setTier(opts);
  const { root, g } = stage(18);
  const blocked = [
    { x0: -8.5, x1: 8.5, z0: -7.7, z1: -4.3 }, // bệ chữ TERUMO
    { x: -7.4, z: -9, r: 1.6 },
    { x: 7.4, z: -9, r: 1.6 },
    { x: 0, z: 4, r: 5 }, // vòng tròn nắm tay
  ];

  // bệ + T-E-R-U-M-O: 6 khối màu, các sắc màu hội tụ thành một TERUMO
  g.add(mesh(box, toon('#ffffff'), { s: [16, 0.35, 3], p: [0, 0.175, -6] }));
  RAINBOW.forEach((col, i) => g.add(mesh(box, glow(col, 1.6), { s: [16 / 6, 0.08, 0.08], p: [-8 + (16 / 6) * (i + 0.5), 0.36, -4.5] })));
  [...'TERUMO'].forEach((ch, i) => {
    const b = letterBlock(ch, RAINBOW[i]);
    b.position.x = (i - 2.5) * 2.5;
    b.position.z = -6;
    b.userData.update = (time) => (b.position.y = 1.45 + Math.max(0, Math.sin(time * 2.4 - i * 0.6)) * 0.5);
    g.add(b);
  });
  const arch = makeRainbowArch(10, 0.5);
  arch.position.set(0, 0, -9);
  g.add(arch);

  // vòng tròn người nắm tay, xoay chậm: hoà nhịp thành một nhà; thỉnh thoảng cùng giơ tay reo
  const circle = new THREE.Group();
  const n = 10;
  const ring = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const p = makePerson({ color: PARTY[i % PARTY.length], prop: i % 3 ? null : 'bracelet', act: 'holdHands', phase: 0, scale: 0.95 });
    p.position.set(Math.sin(a) * 3.6, 0, Math.cos(a) * 3.6);
    p.rotation.y = a + Math.PI;
    circle.add(p);
    ring.push(p);
  }
  circle.add(mesh(new THREE.CircleGeometry(2.7, 40), glow('#ffffff', 1.1), { r: [-Math.PI / 2, 0, 0], p: [0, 0.03, 0] }));
  circle.position.set(0, 0, 4);
  circle.userData.update = (time) => {
    circle.rotation.y = time * 0.15;
    const act = time % 12 < 9 ? 'holdHands' : 'cheer';
    ring.forEach((p) => (p.userData.act = act));
  };
  g.add(circle);

  for (const sx of [-1, 1]) {
    place(g, balloonCluster(6), sx * 13, 2);
    blocked.push({ x: sx * 13, z: 2, r: 1.2 });
  }
  pairs(g, blocked, () => makeBlossomTree(RAINBOW, 1.3), 14, -6, 1.8);
  pairs(g, blocked, () => makeConeTree(1.1), 11.5, -11.5, 1.5);
  pairs(g, blocked, () => makeRoundTree(0.95), 15, 6, 1.4);
  pairs(g, blocked, () => makeFlowerBed(2.6, 1.1), 8, 11, 1.8);
  addWanderers(g, qn(3), { radius: 16.5, blocked });
  return root;
}

/* ─────────────────────────── 3. TỎA SẮC: sân khấu vinh danh ─────────────────────────── */
export function buildToaSac(opts) {
  setTier(opts);
  const { root, g } = stage(20);
  const blocked = [
    { x0: -13.5, x1: 13.5, z0: -10.5, z1: -0.2 }, // sân khấu + loa
    { x0: -10.5, x1: 12, z0: 3.5, z1: 12.5 }, // khán giả
  ];

  // sàn sân khấu, viền LED cầu vồng, bậc lên
  const TOP = 1.26;
  g.add(mesh(box, toon('#26324f'), { s: [20, 1.2, 8], p: [0, 0.6, -6] }));
  g.add(mesh(box, toon('#3a4a72'), { s: [20.2, 0.06, 8.1], p: [0, 1.23, -6] }));
  RAINBOW.forEach((col, i) => g.add(mesh(box, glow(col, 1.8), { s: [20.2 / 6, 0.14, 0.14], p: [-10.1 + (20.2 / 6) * (i + 0.5), 1.05, -1.95] })));
  g.add(mesh(box, toon('#f4f7ff'), { s: [4, 0.8, 0.7], p: [0, 0.4, -1.65] }));
  g.add(mesh(box, toon('#f4f7ff'), { s: [4, 0.4, 0.7], p: [0, 0.2, -0.95] }));

  // màn LED tròn ở giữa + hai cánh LED dải màu (kiểu "Color Dimension stage")
  g.add(mesh(new THREE.CircleGeometry(4.2, 64), new THREE.MeshBasicMaterial({ map: stageTexture(), toneMapped: false }), { p: [0, 6.4, -9.9] }));
  g.add(mesh(new THREE.TorusGeometry(4.35, 0.18, 8, 64), glow('#ffffff', 1.6), { p: [0, 6.4, -9.85] }));
  const wingTex = rainbowStripes();
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      g.add(mesh(new THREE.PlaneGeometry(5.2 - k * 0.6, 0.9), new THREE.MeshBasicMaterial({ map: wingTex, toneMapped: false }), { p: [sx * (7.4 + k * 0.2), 3.6 + k * 1.9, -9.9 + k * 0.05], r: [0, 0, sx * 0.04] }));
    }
  }

  // khung truss lưới: 2 tháp + xà ngang
  const metal = toon('#b9c2d6');
  const tower = trussGeo(12);
  for (const sx of [-1, 1]) place(g, new THREE.Mesh(tower, metal), sx * 11, -9);
  const beam = new THREE.Mesh(trussGeo(22.5), metal);
  beam.rotation.z = -Math.PI / 2;
  beam.position.set(-11.25, 12, -9);
  g.add(beam);

  // loa line-array treo hai bên + loa sub dưới sàn
  const cab = [];
  const grille = [];
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const y = 10.9 - k * 0.45;
      const tilt = k * 0.07;
      const zz = -8.4 + Math.sin(tilt) * 0.4 * k;
      cab.push(new THREE.BoxGeometry(1.1, 0.42, 0.8).rotateX(tilt).translate(sx * 9.4, y, zz));
      grille.push(new THREE.BoxGeometry(0.95, 0.3, 0.02).translate(0, 0, 0.41).rotateX(tilt).translate(sx * 9.4, y, zz));
    }
    cab.push(new THREE.BoxGeometry(1.7, 1.3, 1.3).translate(sx * 12.6, 0.65, -2.4));
    grille.push(new THREE.BoxGeometry(1.5, 1.1, 0.02).translate(sx * 12.6, 0.65, -1.74));
  }
  g.add(new THREE.Mesh(mergeGeometries(cab), toon('#1d2233')));
  g.add(new THREE.Mesh(mergeGeometries(grille), toon('#3a4058')));

  // cúp + người dẫn chương trình / được vinh danh
  place(g, makeTrophy(1.1), 0, -4.5, 0, TOP);
  [[-4, SAC.tienPhong, 'mic'], [4, SAC.kienTao, 'mic'], [-7, SAC.lacQuan, 'flag'], [7, SAC.hoaHop, 'flag']].forEach(([x, col, prop]) => {
    const p = makePerson({ color: col, prop, outfit: prop === 'mic' ? 'blazer' : undefined });
    place(g, p, x, -4.5 + Math.abs(x) * 0.08, -x * 0.03, TOP);
    perform(p, prop === 'mic' ? ['talk', 'talk', 'wave'] : ['flag', 'flag', 'cheer'], [4, 8]);
  });
  const sweep = beams(g, ['#ff3d9a', '#ffd447', '#22d3ee', '#9b4dff'], { y: 11.3, z: -9, spread: 5, tilt: -0.55, heads: true });
  g.userData.update = (time) => {
    sweep(time);
    wingTex.offset.x = (time * 0.12) % 1;
  };

  // khán giả mặc đồ sắc màu
  const perRow = qn(7);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < perRow; i++) {
      const x = -9 + ((i + 0.5) * 21) / perRow - 1.5 + (row % 2) * 1.5;
      const p = makePerson({ color: pick(PARTY), prop: pick(['bracelet', 'bracelet', 'balloon', null]), scale: 0.95 });
      place(g, p, x, 5 + row * 3, Math.PI + rand(-0.2, 0.2));
      perform(p, ['cheer', 'clap', 'clap', 'dance', 'dance2', 'wave'], [3, 7]);
    }
  }
  addWanderers(g, qn(2), { radius: 18.5, blocked });
  return root;
}

/* ─────────────────────────── 4. SẮC XUÂN: chạm để kích hoạt 2027 ─────────────────────────── */
export function buildSacXuan(opts) {
  setTier(opts);
  const { root, g } = stage(18, '#fffaf0');
  const blocked = [
    { x0: -7.8, x1: 7.8, z0: -6, z1: 0.2 }, // đường robot đi
    { x0: -10, x1: 7.5, z0: 0.8, z1: 4.6 }, // hàng người vẫy cờ
  ];

  // vườn xuân đa sắc
  plant(g, blocked, makeBlossomTree(RAINBOW, rand(1.5, 1.8)), -12, -6, 2);
  plant(g, blocked, makeBlossomTree(RAINBOW, rand(1.5, 1.8)), 12, -6, 2);
  plant(g, blocked, makeBlossomTree(RAINBOW, rand(1.6, 1.9)), 0, -12, 2);
  pairs(g, blocked, () => makeConeTree(1.25), 7, -10, 1.6);
  pairs(g, blocked, () => makeRoundTree(1.05), 14, 4, 1.5);
  pairs(g, blocked, () => makeFlowerBed(3, 1.2), 11, 9, 2);
  pairs(g, blocked, () => makeBush(1), 4.5, 9.5, 1);

  // robot Key Moment lăn quanh, dừng chào mỗi vòng; bảng "READY FOR 2027"
  const robot = makeRobot();
  g.add(robot);
  patrol(robot, { cx: 0, cz: -3, rx: 6, rz: 1.8 });
  const sign = mesh(new THREE.PlaneGeometry(12, 1.8), new THREE.MeshBasicMaterial({
    map: liveTexture(1400, 210, (c, w, h) => {
      const grd = c.createLinearGradient(0, 0, w, 0);
      RAINBOW.forEach((col, i) => grd.addColorStop(i / (RAINBOW.length - 1), col));
      c.fillStyle = grd;
      c.beginPath();
      c.roundRect(0, 0, w, h, 60);
      c.fill();
      c.fillStyle = '#ffffff';
      c.font = '900 italic 120px "Montserrat", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, t('scene.ready'), w / 2, h / 2 + 6, w - 120);
    }),
    transparent: true,
    toneMapped: false,
    side: THREE.DoubleSide,
  }), { p: [0, 8.4, -4] });
  sign.userData.update = (time) => (sign.position.y = 8.4 + Math.sin(time * 1.4) * 0.15);
  g.add(sign);

  // mọi người vẫy cờ màu hai bên (chừa trống phía trước chỗ robot dừng chào)
  [-9, -6, -3, 3, 6].forEach((x, i) => {
    const p = makePerson({ color: FIVE[i], prop: 'flag' });
    place(g, p, x, 4 - Math.abs(x) * 0.25, -x * 0.04);
    perform(p, ['flag', 'flag', 'cheer'], [4, 8]);
  });
  for (const sx of [-1, 1]) {
    place(g, balloonCluster(7), sx * 9, 7);
    blocked.push({ x: sx * 9, z: 7, r: 1.2 });
  }
  addWanderers(g, qn(3), { radius: 16.5, blocked });
  return root;
}

/* ─────────────────────────── 5. Cổng chào + booth check-in ─────────────────────────── */
export function buildWelcome(opts) {
  setTier(opts);
  const { root, g } = stage(19);
  const blocked = [{ x0: -2.9, x1: 2.9, z0: 5.3, z1: 7.8 }]; // bàn check-in

  // cổng cầu vồng trên hai chân đế
  const arch = makeRainbowArch(7.5, 0.55);
  arch.position.set(0, 0.6, 1);
  g.add(arch);
  for (const sx of [-1, 1]) {
    g.add(mesh(box, toon('#f4f7ff'), { s: [3.3, 0.6, 1.3], p: [sx * 6.1, 0.3, 1] }));
    g.add(mesh(box, glow(FIVE[sx < 0 ? 0 : 3], 1.6), { s: [3.4, 0.08, 1.4], p: [sx * 6.1, 0.62, 1] }));
    blocked.push({ x: sx * 6.1, z: 1, r: 1.9 });
  }
  const sign = mesh(new THREE.PlaneGeometry(12, 1.6), new THREE.MeshBasicMaterial({
    map: textTexture(() => t('scene.sign'), { w: 1400, h: 190, vertical: false, bg: '#142850', fg: '#ffffff', font: '900 italic 84px "Montserrat", sans-serif' }),
    toneMapped: false,
    side: THREE.DoubleSide,
  }), { p: [0, 9.2, 1] });
  g.add(sign);

  // 4 khung check-in rực rỡ, mỗi khung một người tạo dáng
  [-12, -6.5, 6.5, 12].forEach((x, i) => {
    const col = FIVE[i + (i > 1 ? 1 : 0)];
    const frame = new THREE.Group();
    const m = toon(col, { emissive: col, emissiveIntensity: 0.35 });
    frame.add(mesh(box, m, { s: [0.4, 4.4, 0.4], p: [-1.7, 2.2, 0] }));
    frame.add(mesh(box, m, { s: [0.4, 4.4, 0.4], p: [1.7, 2.2, 0] }));
    frame.add(mesh(box, m, { s: [3.8, 0.4, 0.4], p: [0, 4.4, 0] }));
    frame.add(mesh(box, m, { s: [3.8, 0.4, 0.4], p: [0, 0.2, 0] }));
    const p = makePerson({ color: pick(PARTY), prop: 'bracelet', scale: 0.9 });
    place(frame, p, 0, 0.3, 0, 0.4);
    perform(p, ['cheer', 'wave', 'dance2'], [3, 6]);
    place(g, frame, x, -4, -x * 0.04);
    blocked.push({ x, z: -4, r: 2.4 });
  });

  // bàn check-in nhận vòng tay, 2 bạn lễ tân
  const desk = new THREE.Group();
  desk.add(mesh(box, toon('#ffffff'), { s: [5, 1.1, 1.2], p: [0, 0.55, 0] }));
  desk.add(mesh(box, toon('#e5197a'), { s: [5.04, 0.3, 1.24], p: [0, 0.85, 0] }));
  RAINBOW.forEach((col, i) => desk.add(mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 16), glow(col, 2), { p: [-1.9 + i * 0.75, 1.15, 0], r: [Math.PI / 2, 0, 0] })));
  place(g, desk, 0, 7);
  for (const sx of [-1, 1]) {
    const p = makePerson({ color: '#142850', outfit: 'blazer', accent: '#e5197a' });
    place(g, p, sx * 1.2, 6.1);
    perform(p, ['idle', 'wave', 'talk'], [3, 6]);
  }

  // khách tới check-in, đi lại quanh cổng
  addWanderers(g, qn(6), { radius: 17.5, blocked }, { props: ['bracelet', 'bracelet', 'balloon', null] });
  for (const sx of [-1, 1]) {
    place(g, balloonCluster(7), sx * 9, 3);
    blocked.push({ x: sx * 9, z: 3, r: 1.2 });
  }
  pairs(g, blocked, () => makeConeTree(1.2), 15, -6, 1.6);
  pairs(g, blocked, () => makeBush(1), 4.5, 12, 1);
  return root;
}

/** Viết chữ, tự thu nhỏ cỡ chữ cho vừa `maxW` (dùng font hiện tại của ctx). */
function fitText(c, text, x, y, maxW) {
  const wdt = c.measureText(text).width;
  if (wdt > maxW) {
    c.save();
    c.translate(x, y);
    c.scale(maxW / wdt, maxW / wdt);
    c.fillText(text, 0, 0);
    c.restore();
  } else c.fillText(text, x, y);
}

/** Dải màu cầu vồng lặp (cho LED cánh sân khấu chạy ngang). */
function rainbowStripes() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 8;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 256, 0);
  [...RAINBOW, RAINBOW[0]].forEach((col, i) => grd.addColorStop(i / RAINBOW.length, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Màn LED tròn: tên công ty, TURN UP THE COLORS, chủ đề. Vẽ lại khi đổi ngôn ngữ. */
function stageTexture() {
  return liveTexture(1024, 1024, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#2f8cff');
    grd.addColorStop(0.6, '#8fd3ff');
    grd.addColorStop(1, '#fff4e0');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    // tia màu toả từ tâm
    g.save();
    g.translate(w / 2, h * 0.62);
    for (let i = 0; i < 36; i++) {
      g.rotate((Math.PI * 2) / 36);
      g.fillStyle = RAINBOW[i % RAINBOW.length] + '40';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(900, -50);
      g.lineTo(900, 50);
      g.fill();
    }
    g.restore();
    g.textAlign = 'center';
    g.fillStyle = '#142850';
    g.font = '800 44px "Be Vietnam Pro", sans-serif';
    g.fillText(L(EVENT.company).toUpperCase(), w / 2, 250, w - 240);
    g.font = '900 italic 150px "Montserrat", sans-serif';
    g.lineWidth = 14;
    g.strokeStyle = '#ffffff';
    const title = [['TURN UP', 430], ['THE COLORS', 590]];
    for (const [txt, y] of title) {
      const tg = g.createLinearGradient(140, 0, w - 140, 0);
      RAINBOW.forEach((col, i) => tg.addColorStop(i / (RAINBOW.length - 1), col));
      g.strokeText(txt, w / 2, y, w - 120);
      g.fillStyle = tg;
      g.fillText(txt, w / 2, y, w - 120);
    }
    g.fillStyle = '#e5197a';
    g.font = '800 italic 62px "Montserrat", sans-serif';
    g.fillText(L(EVENT.theme), w / 2, 710, w - 160);
    g.fillStyle = '#142850';
    g.font = '700 40px "Be Vietnam Pro", sans-serif';
    g.fillText('YEAR END PARTY 2026', w / 2, 800);
  });
}
