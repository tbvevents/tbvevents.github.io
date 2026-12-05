// Nhân vật hoạt hình cho "Turn Up The Colors": đồng nghiệp mặc trang phục sắc màu, robot Key Moment, cúp vinh danh.
// Mọi hàm trả về THREE.Group; userData.update(t) tạo chuyển động.
import * as THREE from 'three';
import { toon, glow, mesh, addOutline, blobShadow } from './toon.js';
import { makeFingerprint } from './decor.js';
import { SKIN, INK } from './palette.js';

const sphere = new THREE.SphereGeometry(1, 24, 16);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 16);
const box = new THREE.BoxGeometry(1, 1, 1);

function face(head, { y = 0, z = 0.46, spread = 0.18, eye = 0.07 } = {}) {
  const black = toon(INK);
  const white = glow('#ffffff', 1);
  for (const sx of [-1, 1]) {
    const e = mesh(sphere, black, { p: [sx * spread, y + 0.04, z], s: [eye, eye * 1.25, eye * 0.6] });
    e.add(mesh(sphere, white, { p: [0.35, 0.35, 0.6], s: 0.35 }));
    head.add(e);
    head.add(mesh(sphere, toon('#ff8fa3'), { p: [sx * (spread + 0.12), y - 0.1, z - 0.05], s: [0.09, 0.05, 0.03] }));
  }
  const smile = new THREE.TorusGeometry(0.07, 0.018, 6, 12, Math.PI);
  head.add(mesh(smile, black, { p: [0, y - 0.13, z + 0.02], r: [0, 0, Math.PI] }));
}

/**
 * Đồng nghiệp trong trang phục sắc màu.
 * color: màu áo (sắc của người đó); hat: 'cap' | 'buns' | 'bow' | null;
 * prop: 'bracelet' (vòng tay phát sáng) | 'flag' | 'balloon' | 'mic' | null
 */
export function makeKid({ color = '#ff3131', pants = '#ffffff', hair = '#2b1a12', hat = null, prop = null, scale = 1 } = {}) {
  const g = new THREE.Group();
  const top = toon(color);
  const skin = toon(SKIN);
  const body = new THREE.Group();
  g.add(body);

  for (const sx of [-1, 1]) body.add(mesh(cyl, toon(pants), { p: [sx * 0.14, 0.3, 0], s: [0.11, 0.6, 0.11] }));
  body.add(mesh(new THREE.CylinderGeometry(0.3, 0.46, 1.05, 18), top, { p: [0, 0.98, 0] }));
  body.add(mesh(sphere, top, { p: [0, 1.52, 0], s: [0.33, 0.32, 0.28] }));
  body.add(mesh(cyl, toon('#ffffff'), { p: [0, 1.78, 0], s: [0.14, 0.1, 0.14] }));

  const arms = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.34, 1.62, 0);
    pivot.add(mesh(cyl, top, { p: [0, -0.3, 0], s: [0.1, 0.55, 0.1] }));
    pivot.add(mesh(sphere, skin, { p: [0, -0.6, 0], s: 0.1 }));
    pivot.rotation.z = sx * 0.25;
    body.add(pivot);
    arms.push(pivot);
  }

  const head = new THREE.Group();
  head.position.y = 2.2;
  body.add(head);
  head.add(mesh(sphere, skin, { s: 0.48 }));
  face(head, { y: 0, z: 0.44 });
  head.add(mesh(new THREE.SphereGeometry(0.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(hair), { p: [0, 0.02, -0.04], r: [-0.25, 0, 0] }));

  if (hat === 'cap') {
    head.add(mesh(new THREE.SphereGeometry(0.52, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(color), { p: [0, 0.08, -0.02], r: [-0.15, 0, 0] }));
    head.add(mesh(cyl, toon(color), { p: [0, 0.14, 0.46], s: [0.34, 0.04, 0.3] }));
  }
  if (hat === 'buns') for (const sx of [-1, 1]) head.add(mesh(sphere, toon(hair), { p: [sx * 0.32, 0.38, -0.1], s: 0.16 }));
  if (hat === 'bow') for (const sx of [-1, 1]) head.add(mesh(new THREE.ConeGeometry(0.14, 0.3, 4), toon(color), { p: [sx * 0.15, 0.48, -0.05], r: [0, 0, sx * Math.PI / 2] }));

  const hand = arms[1];
  if (prop === 'bracelet') {
    // vòng tay phát sáng: mỗi khách nhận một chiếc khi check-in
    hand.add(mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 20), glow(color, 2.2), { p: [0, -0.5, 0], r: [Math.PI / 2, 0, 0] }));
  } else if (prop === 'flag') {
    hand.add(mesh(cyl, toon('#7a4a1a'), { p: [0, -0.4, 0.1], s: [0.025, 1.4, 0.025] }));
    hand.add(mesh(new THREE.PlaneGeometry(0.6, 0.4), toon(color, { side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.3 }), { p: [0.3, 0.1, 0.1] }));
  } else if (prop === 'balloon') {
    hand.add(mesh(cyl, toon('#ffffff'), { p: [0, 0.2, 0.05], s: [0.008, 1.6, 0.008] }));
    hand.add(mesh(sphere, toon(color, { emissive: color, emissiveIntensity: 0.25 }), { p: [0, 1.25, 0.05], s: [0.36, 0.42, 0.36] }));
  } else if (prop === 'mic') {
    hand.add(mesh(cyl, toon('#333344'), { p: [0, -0.7, 0.18], r: [0.6, 0, 0], s: [0.04, 0.3, 0.04] }));
    hand.add(mesh(sphere, toon('#c8ccd6'), { p: [0, -0.62, 0.3], s: 0.08 }));
  }

  addOutline(g, 0.03);
  g.add(blobShadow(1.4));
  g.scale.setScalar(scale);

  const phase = Math.random() * 6;
  const raised = prop === 'bracelet' || prop === 'flag';
  g.userData.update = (t) => {
    const tt = t + phase;
    body.position.y = Math.abs(Math.sin(tt * 2.6)) * 0.12;
    head.rotation.z = Math.sin(tt * 1.3) * 0.1;
    hand.rotation.z = raised ? 2.3 + Math.sin(tt * 5) * 0.35 : 0.5 + Math.sin(tt * 2) * 0.12;
    arms[0].rotation.z = -0.25 - Math.sin(tt * 2.6) * 0.1;
  };
  return g;
}

/** Robot Key Moment: thân trắng bo tròn, màn hình ngực có vân tay đa sắc chờ được "chạm để kích hoạt 2027". */
export function makeRobot() {
  const g = new THREE.Group();
  const shell = toon('#f4f7ff');
  const dark = toon('#26324f');
  const body = new THREE.Group();
  g.add(body);

  body.add(mesh(cyl, dark, { p: [0, 0.35, 0], s: [0.9, 0.7, 0.9] })); // đế bánh xe
  body.add(mesh(new THREE.CapsuleGeometry(1.1, 1.2, 8, 20), shell, { p: [0, 2.2, 0] }));
  const screen = mesh(new THREE.CircleGeometry(0.75, 40), toon('#0f1830'), { p: [0, 2.3, 1.06] });
  body.add(screen);
  const print = makeFingerprint(0.62, 8, 2);
  print.position.set(0, 2.3, 1.1);
  print.traverse((o) => (o.userData.noOutline = true));
  body.add(print);

  const head = new THREE.Group();
  head.position.y = 4.2;
  body.add(head);
  head.add(mesh(sphere, shell, { s: [0.8, 0.65, 0.7] }));
  head.add(mesh(box, toon('#0f1830'), { p: [0, 0, 0.5], s: [1.1, 0.45, 0.3] }));
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = mesh(sphere, glow('#22d3ee', 2.4), { p: [sx * 0.25, 0, 0.66], s: [0.1, 0.1, 0.04] });
    head.add(e);
    eyes.push(e);
  }
  head.add(mesh(cyl, dark, { p: [0, 0.8, 0], s: [0.04, 0.4, 0.04] }));
  const tip = mesh(sphere, glow('#ff3d9a', 2.4), { p: [0, 1.05, 0], s: 0.1 });
  head.add(tip);

  for (const sx of [-1, 1]) {
    const arm = mesh(new THREE.CapsuleGeometry(0.18, 1.1, 6, 12), shell, { p: [sx * 1.35, 2.4, 0], r: [0, 0, sx * 0.25] });
    body.add(arm);
  }

  addOutline(g, 0.03);
  g.add(blobShadow(2.6));
  g.userData.update = (t) => {
    body.position.y = Math.sin(t * 1.6) * 0.08;
    head.rotation.y = Math.sin(t * 0.7) * 0.35;
    const blink = Math.sin(t * 3) > 0.96 ? 0.15 : 1;
    eyes.forEach((e) => (e.scale.y = 0.1 * blink));
    tip.material.color.setHSL((t * 0.15) % 1, 1, 0.6).multiplyScalar(2.2);
  };
  return g;
}

/** Cúp vinh danh "Sắc Màu Tỏa Sáng". */
export function makeTrophy(scale = 1) {
  const g = new THREE.Group();
  const gold = toon('#ffc93c', { emissive: '#a86b00', emissiveIntensity: 0.45 });
  g.add(mesh(box, toon('#26324f'), { p: [0, 0.3, 0], s: [1, 0.6, 1] }));
  g.add(mesh(cyl, gold, { p: [0, 0.85, 0], s: [0.12, 0.5, 0.12] }));
  g.add(mesh(new THREE.CylinderGeometry(0.7, 0.25, 1, 24), gold, { p: [0, 1.6, 0] }));
  for (const sx of [-1, 1]) g.add(mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 20, Math.PI), gold, { p: [sx * 0.72, 1.65, 0], r: [0, 0, sx * -Math.PI / 2] }));
  const star = mesh(new THREE.OctahedronGeometry(0.28), glow('#fff2a8', 2.2), { p: [0, 2.5, 0] });
  g.add(star);
  addOutline(g, 0.03);
  g.scale.setScalar(scale);
  g.userData.update = (t) => {
    star.rotation.y = t * 2;
    star.position.y = 2.5 + Math.sin(t * 2) * 0.1;
  };
  return g;
}
