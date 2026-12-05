// Hành trình 4 chương của "TURN UP THE COLORS · Góp Sắc Thành Xuân", mỗi chương là một đảo sân khấu.
// Mỗi hàm build trả về Group dựng quay về +z; scene.js xoay nó về phía camera của điểm dừng.
import * as THREE from 'three';
import { toon, glow, mesh, rand, pick, textTexture, liveTexture } from './toon.js';
import { EVENT } from '../config.js';
import { t, L } from '../i18n.js';
import { makeKid, makeRobot, makeTrophy } from './characters.js';
import { islandBase, makeFingerprint, makeRainbowArch, makeBlossomTree, makeBalloon } from './decor.js';
import { SAC, FIVE, RAINBOW, PARTY } from './palette.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 24);
const hats = ['cap', 'buns', 'bow', null];

function place(parent, obj, x, z, ry = 0, y = 0) {
  obj.position.set(x, y, z);
  obj.rotation.y = ry;
  parent.add(obj);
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

/** Nón đèn rọi (trong suốt) gắn trên cao, quét qua lại. */
function beams(parent, colors, { y = 13, z = -4, spread = 5, x0 } = {}) {
  const list = [];
  const geo = new THREE.ConeGeometry(2.2, 14, 24, 1, true).translate(0, -7, 0);
  colors.forEach((col, i) => {
    const b = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    b.position.set((x0 ?? -((colors.length - 1) * spread) / 2) + i * spread, y, z);
    parent.add(b);
    list.push(b);
  });
  return (time) => list.forEach((b, i) => {
    b.rotation.z = Math.sin(time * 0.9 + i * 1.7) * 0.5;
    b.rotation.x = Math.cos(time * 0.7 + i) * 0.3;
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

/* ─────────────────────────── 0. Hero: TURN UP THE COLORS ─────────────────────────── */
export function buildHero() {
  const g = new THREE.Group();
  g.add(islandBase(15));

  // vân tay đa sắc khổng lồ phía sau chữ 2027
  const print = makeFingerprint(8, 16, 1.5);
  print.position.set(0, 9, -12);
  g.add(print);

  // 5 người, 5 sắc, giơ vòng tay phát sáng
  FIVE.forEach((col, i) => {
    const x = (i - 2) * 2.6;
    place(g, makeKid({ color: col, hat: hats[i % hats.length], prop: 'bracelet' }), x, 3 - Math.abs(i - 2) * 0.8, -x * 0.05);
  });
  place(g, makeBlossomTree(RAINBOW, 1.7), -9, -2);
  place(g, makeBlossomTree(RAINBOW, 1.7), 9, -2);
  place(g, balloonCluster(6), -11.5, 4.5);
  place(g, balloonCluster(6), 11.5, 4.5);
  return g;
}

/* ─────────────────────────── 1. BẢN SẮC ─────────────────────────── */
export function buildBanSac() {
  const g = new THREE.Group();
  g.add(islandBase(17));

  // 5 bục màu xếp vòng cung: mỗi người bước vào đêm tiệc với màu của chính mình
  const orbs = [];
  FIVE.forEach((col, i) => {
    const a = ((i - 2) / 2) * 0.9;
    const x = Math.sin(a) * 8;
    const z = -Math.cos(a) * 8 + 4;
    const h = 0.8 + (2 - Math.abs(i - 2)) * 0.45;
    const podium = new THREE.Group();
    podium.add(mesh(cyl, toon(col), { s: [1.5, h, 1.5], p: [0, h / 2, 0] }));
    podium.add(mesh(new THREE.TorusGeometry(1.55, 0.08, 6, 40), glow(col, 1.8), { p: [0, h, 0], r: [Math.PI / 2, 0, 0] }));
    place(podium, makeKid({ color: col, hat: hats[i % hats.length], prop: 'bracelet' }), 0, 0, 0, h);
    // quả cầu sáng cùng màu lơ lửng phía trên
    const orb = mesh(new THREE.SphereGeometry(0.55, 20, 14), glow(col, 1.6), { p: [0, h + 4.2, 0] });
    orb.userData.baseY = h + 4.2;
    podium.add(orb);
    orbs.push(orb);
    place(g, podium, x, z, -a);
    // cột băng rôn màu phía sau
    g.add(mesh(box, toon(col, { emissive: col, emissiveIntensity: 0.4 }), { s: [1.1, 9, 0.15], p: [x * 1.25, 4.5, z * 1.25 - 3] }));
  });
  const sweep = beams(g, FIVE, { y: 14, z: -6, spread: 4.5 });
  g.userData.update = (time) => {
    sweep(time);
    orbs.forEach((o, i) => (o.position.y = o.userData.baseY + Math.sin(time * 2 + i) * 0.3));
  };
  place(g, makeBlossomTree(RAINBOW, 1.3), -13, 6);
  place(g, makeBlossomTree(RAINBOW, 1.3), 13, 6);
  return g;
}

/* ─────────────────────────── 2. HOÀ SẮC ─────────────────────────── */
export function buildHoaSac() {
  const g = new THREE.Group();
  g.add(islandBase(18));

  // T-E-R-U-M-O: 6 khối màu, các sắc màu hội tụ thành một TERUMO
  [...'TERUMO'].forEach((ch, i) => {
    const b = letterBlock(ch, RAINBOW[i]);
    b.position.x = (i - 2.5) * 2.5;
    b.position.z = -6;
    b.userData.update = (time) => (b.position.y = 1.1 + Math.max(0, Math.sin(time * 2.4 - i * 0.6)) * 0.5);
    g.add(b);
  });
  const arch = makeRainbowArch(10, 0.5);
  arch.position.set(0, 0, -9);
  g.add(arch);

  // vòng tròn người nắm tay, xoay chậm: hoà nhịp thành một nhà
  const circle = new THREE.Group();
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const kid = makeKid({ color: PARTY[i % PARTY.length], hat: hats[i % hats.length], prop: i % 3 ? null : 'flag', scale: 0.9 });
    kid.position.set(Math.sin(a) * 3.6, 0, Math.cos(a) * 3.6);
    kid.rotation.y = a + Math.PI;
    circle.add(kid);
  }
  circle.add(mesh(new THREE.CircleGeometry(2.2, 40), glow('#ffffff', 1.1), { r: [-Math.PI / 2, 0, 0], p: [0, 0.05, 0] }));
  circle.position.set(0, 0, 4);
  circle.userData.update = (time) => (circle.rotation.y = time * 0.15);
  g.add(circle);

  place(g, balloonCluster(6), -13, 2);
  place(g, balloonCluster(6), 13, 2);
  place(g, makeBlossomTree(RAINBOW, 1.3), -14, -6);
  place(g, makeBlossomTree(RAINBOW, 1.3), 14, -6);
  return g;
}

/* ─────────────────────────── 3. TỎA SẮC: sân khấu vinh danh ─────────────────────────── */
export function buildToaSac() {
  const g = new THREE.Group();
  g.add(islandBase(20));

  // sàn sân khấu + viền LED cầu vồng
  g.add(mesh(box, toon('#26324f'), { s: [20, 1.2, 8], p: [0, 0.6, -6] }));
  RAINBOW.forEach((col, i) => g.add(mesh(box, glow(col, 1.8), { s: [20.2 / 6, 0.14, 0.14], p: [-10.1 + (20.2 / 6) * (i + 0.5), 1.22, -2] })));

  // màn LED tròn ở giữa + hai cánh LED dải màu (kiểu "Color Dimension stage")
  const center = mesh(new THREE.CircleGeometry(4.2, 64), new THREE.MeshBasicMaterial({ map: stageTexture(), toneMapped: false }), { p: [0, 6.4, -9.9] });
  g.add(center);
  g.add(mesh(new THREE.TorusGeometry(4.35, 0.18, 8, 64), glow('#ffffff', 1.6), { p: [0, 6.4, -9.85] }));
  const wingTex = rainbowStripes();
  const wings = [];
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const w = mesh(new THREE.PlaneGeometry(5.2 - k * 0.6, 0.9), new THREE.MeshBasicMaterial({ map: wingTex, toneMapped: false }), { p: [sx * (7.4 + k * 0.2), 3.6 + k * 1.9, -9.9 + k * 0.05], r: [0, 0, sx * 0.04] });
      g.add(w);
      wings.push(w);
    }
  }
  // khung truss
  for (const sx of [-1, 1]) g.add(mesh(box, toon('#b9c2d6'), { s: [0.5, 12, 0.5], p: [sx * 11, 6, -9] }));
  g.add(mesh(box, toon('#b9c2d6'), { s: [22.5, 0.5, 0.5], p: [0, 12, -9] }));

  // cúp + người được vinh danh
  place(g, makeTrophy(1.1), 0, -4.5, 0, 1.2);
  [[-4, SAC.tienPhong], [4, SAC.kienTao], [-7, SAC.lacQuan], [7, SAC.hoaHop]].forEach(([x, col], i) => {
    place(g, makeKid({ color: col, hat: hats[i % hats.length], prop: i < 2 ? 'flag' : 'mic' }), x, -4.5 + Math.abs(x) * 0.08, -x * 0.03, 1.2);
  });
  const sweep = beams(g, ['#ff3d9a', '#ffd447', '#22d3ee', '#9b4dff'], { y: 13, z: -4, spread: 5 });
  g.userData.update = (time) => {
    sweep(time);
    wingTex.offset.x = (time * 0.12) % 1;
  };

  // khán giả mặc đồ sắc màu
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 7; i++) {
      const kid = makeKid({ color: pick(PARTY), hat: pick(hats), prop: pick(['bracelet', 'bracelet', 'balloon', null]), scale: 0.9 });
      place(g, kid, -9 + i * 3 + (row % 2) * 1.5, 5 + row * 3, Math.PI + rand(-0.2, 0.2));
    }
  }
  return g;
}

/* ─────────────────────────── 4. SẮC XUÂN: chạm để kích hoạt 2027 ─────────────────────────── */
export function buildSacXuan() {
  const g = new THREE.Group();
  g.add(islandBase(18, '#fffaf0'));

  // vườn xuân đa sắc
  [[-12, -6], [-7, -10], [0, -12], [7, -10], [12, -6], [-14, 4], [14, 4]].forEach(([x, z], i) => place(g, makeBlossomTree(RAINBOW, rand(1.3, 1.8)), x, z, i));

  // robot Key Moment và bảng "READY FOR 2027"
  place(g, makeRobot(), 0, -2);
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

  // mọi người vẫy cờ màu hai bên robot (chừa trống phía trước robot)
  [-9, -6, -3, 3, 6].forEach((x, i) => {
    place(g, makeKid({ color: FIVE[i], hat: hats[(i + 1) % hats.length], prop: 'flag' }), x, 4 - Math.abs(x) * 0.25, -x * 0.04);
  });
  place(g, balloonCluster(7), -9, 7);
  place(g, balloonCluster(7), 9, 7);
  return g;
}

/* ─────────────────────────── 5. Cổng chào + booth check-in ─────────────────────────── */
export function buildWelcome() {
  const g = new THREE.Group();
  g.add(islandBase(19));

  // cổng cầu vồng
  const arch = makeRainbowArch(7.5, 0.55);
  arch.position.set(0, 0, 1);
  g.add(arch);
  const sign = mesh(new THREE.PlaneGeometry(12, 1.6), new THREE.MeshBasicMaterial({
    map: textTexture(() => t('scene.sign'), { w: 1400, h: 190, vertical: false, bg: '#142850', fg: '#ffffff', font: '900 italic 84px "Montserrat", sans-serif' }),
    toneMapped: false,
    side: THREE.DoubleSide,
  }), { p: [0, 8.6, 1] });
  g.add(sign);

  // 4 khung check-in rực rỡ
  [-12, -6.5, 6.5, 12].forEach((x, i) => {
    const col = FIVE[i + (i > 1 ? 1 : 0)];
    const frame = new THREE.Group();
    const m = toon(col, { emissive: col, emissiveIntensity: 0.35 });
    frame.add(mesh(box, m, { s: [0.4, 4.4, 0.4], p: [-1.7, 2.2, 0] }));
    frame.add(mesh(box, m, { s: [0.4, 4.4, 0.4], p: [1.7, 2.2, 0] }));
    frame.add(mesh(box, m, { s: [3.8, 0.4, 0.4], p: [0, 4.4, 0] }));
    frame.add(mesh(box, m, { s: [3.8, 0.4, 0.4], p: [0, 0.2, 0] }));
    place(frame, makeKid({ color: pick(PARTY), hat: pick(hats), prop: 'bracelet', scale: 0.85 }), 0, 0.3, 0);
    place(g, frame, x, -4, -x * 0.04);
  });

  // bàn check-in nhận vòng tay
  const desk = new THREE.Group();
  desk.add(mesh(box, toon('#ffffff'), { s: [5, 1.1, 1.2], p: [0, 0.55, 0] }));
  RAINBOW.forEach((col, i) => desk.add(mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 16), glow(col, 2), { p: [-1.9 + i * 0.75, 1.15, 0], r: [Math.PI / 2, 0, 0] })));
  place(g, desk, 0, 7);

  for (let i = 0; i < 6; i++) place(g, makeKid({ color: PARTY[i], hat: pick(hats), prop: pick(['bracelet', 'balloon', null]), scale: 0.9 }), rand(-8, 8), rand(9, 13), Math.PI + rand(-0.4, 0.4));
  place(g, balloonCluster(7), -9, 3);
  place(g, balloonCluster(7), 9, 3);
  return g;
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
