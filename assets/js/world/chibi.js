// Nhân vật chibi từ file GLB (Kenney "Mini Characters", CC0) thay cho người dựng bằng code.
// loadChibi() tải model + clip một lần; thành công thì makePerson() trong characters.js trả về bản chibi.
// Khung xương Kenney đơn giản: root → leg-left/right, torso → arm-left/right, head (không có khuỷu, bàn tay).
// File chỉ có clip idle / walk…, các động tác của tiệc (vẫy, cổ vũ, vỗ tay, nhảy, cầm cờ…) ghi đè lên xương bằng code.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { gradientMap, blobShadow, rand, pick } from './toon.js';
import { PARTY } from './palette.js';
import { CHAR_CAM, usePersonFactory, attachProp } from './characters.js';

const DIR = new URL('../../models/chibi/', import.meta.url).href;
const FEMALE = ['female-a', 'female-b', 'female-c', 'female-d', 'female-e', 'female-f'];
// bỏ male-c (cảnh sát) và male-g (cướp biển bịt mắt): không hợp tiệc công ty
const MALE = ['male-a', 'male-b', 'male-d', 'male-e', 'male-f'];
// máy yếu tải ít model hơn (đỡ dung lượng), vẫn đủ nam / nữ
const FEMALE_LOW = ['female-a', 'female-c', 'female-e'];
const MALE_LOW = ['male-a', 'male-d', 'male-f'];

const HEIGHT = 2.4; // chiều cao trên cảnh (người cũ ~2.5)
const MODEL_H = 0.671; // chiều cao model gốc (đỉnh đầu)
const S = HEIGHT / MODEL_H;
const STRIDE = 2.0; // quãng đường (đv cảnh) của một chu kỳ clip walk (chân vung ±0.97 rad, dài ~0.63) để chân không trượt
const NEAR = 30;
const PROP = 1.5;
const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

let lib = null;

/** Tải model + clip. Gọi trước khi dựng cảnh; lỗi thì cảnh dùng người dựng bằng code. */
export async function loadChibi({ low = false } = {}) {
  const loader = new GLTFLoader();
  const load = (name) => loader.loadAsync(DIR + name + '.glb');
  const fem = low ? FEMALE_LOW : FEMALE;
  const mal = low ? MALE_LOW : MALE;
  const [anims, ...models] = await Promise.all([load('anims'), ...fem.map(load), ...mal.map(load)]);
  const clips = Object.fromEntries(anims.animations.map((c) => [c.name, c]));
  if (!clips.idle || !clips.walk) throw new Error('chibi: thiếu clip idle / walk');

  // một vật liệu toon dùng chung (cùng một ảnh màu colormap), hợp phong cách cảnh
  let mat = null;
  const templates = models.map((gltf) => {
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      if (!mat) mat = new THREE.MeshToonMaterial({ map: o.material.map, gradientMap });
      else if (o.material.map && o.material.map !== mat.map) o.material.map.dispose();
      o.material.dispose();
      o.material = mat;
    });
    return gltf.scene;
  });
  lib = { clips, female: templates.slice(0, fem.length), male: templates.slice(fem.length) };
  usePersonFactory(makeChibi);
  return lib;
}

/* ─────────────── Động tác ghi đè ───────────────
 * Kênh: tay phải / trái (ngửa x, đưa ra trước y, hạ xuống z), thân, đầu (x, y, z), nhún (y của root), xoay hông, lắc ngang.
 * Tay theo nghĩa "đối xứng": down 0.75 = buông xuôi, âm = giơ lên (-1.57 thẳng đứng); fwd π/2 = chỉ thẳng trước.
 */
const NC = 15;
const [RX, RF, RD, LX, LF, LD, TX, TY, TZ, HX, HY, HZ, BOB, YAW, ROLL] = [...Array(NC).keys()];
const WF = new Float32Array(NC).fill(10);
for (const i of [RX, RF, RD, LX, LF, LD]) WF[i] = 14;
for (const i of [HX, HY, HZ]) WF[i] = 8;

const arms = (o, rd, rf, ld = rd, lf = rf) => {
  o[RD] = rd;
  o[RF] = rf;
  o[LD] = ld;
  o[LF] = lf;
};
const s = Math.sin;
const POSES = {
  wave(o, t) {
    arms(o, -0.75 + 0.3 * s(t * 9), 0.25, 0.8, 0.15);
    o[TZ] = 0.06;
    o[HZ] = -0.08;
  },
  wave0(o, t) {
    arms(o, -0.6 + 0.22 * s(t * 7), 0.4, 0.8, 0.15);
    o[HZ] = -0.05;
  },
  cheer(o, t) {
    const k = s(t * 8);
    arms(o, -0.95 + 0.16 * k, 0.35, -0.95 - 0.16 * k, 0.35);
    o[BOB] = 0.05 * Math.abs(s(t * 4));
    o[HX] = -0.15;
  },
  clap(o, t) {
    const k = 1.62 + 0.28 * s(t * 11);
    arms(o, 0.3, k, 0.3, k);
    o[TX] = 0.05;
    o[HX] = 0.05 * s(t * 5.5);
  },
  dance(o, t) {
    const k = s(t * 5);
    arms(o, 0.15 + 0.75 * k, 0.55, 0.15 - 0.75 * k, 0.55);
    o[BOB] = 0.035 * Math.abs(k);
    o[YAW] = 0.3 * s(t * 2.5);
    o[TZ] = 0.12 * k;
    o[HZ] = -0.1 * k;
  },
  dance2(o, t) {
    const k = s(t * 3);
    arms(o, -0.9, 0.3 + 0.4 * k, -0.9, 0.3 - 0.4 * k);
    o[BOB] = 0.03 * Math.abs(s(t * 6));
    o[TZ] = 0.18 * k;
    o[ROLL] = 0.06 * k;
    o[HZ] = -0.12 * k;
  },
  talk(o, t) {
    arms(o, -0.55, 1.35, 0.45 + 0.2 * s(t * 2), 0.5 + 0.3 * s(t * 1.3));
    o[HX] = 0.08 * s(t * 3);
    o[HY] = 0.15 * s(t * 0.7);
  },
  flag(o, t) {
    arms(o, -0.95 + 0.15 * s(t * 2), 0.3, 0.8, 0.15);
    o[TZ] = 0.05 * s(t * 2);
    o[HX] = -0.1;
  },
  holdHands(o, t) {
    arms(o, 0.55, 0.35);
    o[ROLL] = 0.06 * s(t * 1.8);
    o[BOB] = 0.01 * Math.abs(s(t * 1.8));
  },
};
// bóng bay: tay phải luôn cầm dây
const BALLOON_ARM = { d: -0.55, f: 0.35 };

const e = new THREE.Euler();
const q = new THREE.Quaternion();
/** Ghi đè xương theo tư thế (tỉ lệ w: 0 = giữ clip, 1 = tư thế). */
function blend(bone, x, y, z, w) {
  if (w <= 0.001) return;
  q.setFromEuler(e.set(x, y, z));
  bone.quaternion.slerp(q, w);
}

/** Một người chibi; cùng hợp đồng userData với makePerson cũ (update, act, step, speed, turnRate, look, walkPhase). */
function makeChibi(opts = {}) {
  const gender = opts.gender || (Math.random() < 0.5 ? 'f' : 'm');
  const list = gender === 'f' ? lib.female : lib.male;
  const model = SkeletonUtils.clone(pick(list));
  model.scale.setScalar(S);

  const g = new THREE.Group();
  g.add(model);
  const bone = (n) => model.getObjectByName(n);
  const root = bone('root');
  const torso = bone('torso');
  const head = bone('head');
  const armR = bone('arm-right');
  const armL = bone('arm-left');
  const rootRest = root.position.clone();

  const o = { color: opts.color ?? pick(PARTY), accent: opts.accent ?? pick(PARTY), gender, ...opts };
  // điểm cổ tay trên xương cánh tay: trục -y của nó chạy dọc cánh tay (như xương bàn tay của người cũ).
  // Nắm tay chibi to nên đạo cụ phóng to PROP lần (vòng tay thêm nữa để nằm ngoài cổ tay).
  const hand = new THREE.Object3D();
  hand.position.set(-0.25, -0.03, 0.01);
  hand.rotation.z = -Math.PI / 2;
  hand.scale.setScalar(PROP / S);
  armR.add(hand);
  const float = attachProp(o, hand, g);
  if (o.prop === 'bracelet') hand.children.forEach((c) => c.scale.multiplyScalar(1.7));

  g.add(blobShadow(1.1));
  g.scale.setScalar(o.scale ?? 1);

  const mixer = new THREE.AnimationMixer(model);
  const idle = mixer.clipAction(lib.clips.idle);
  const walk = mixer.clipAction(lib.clips.walk);
  idle.play();
  walk.play();
  idle.time = rand(0, lib.clips.idle.duration);
  walk.timeScale = 0; // chu kỳ bước do step(d) đẩy, không theo thời gian
  const walkDur = lib.clips.walk.duration;

  const cur = new Float32Array(NC);
  const vel = new Float32Array(NC);
  const tgt = new Float32Array(NC);
  const phase = o.phase ?? rand(0, 20);
  const v = new THREE.Vector3();
  let first = true;
  let walkW = 0;
  let poseW = 0;
  let lean = 0;
  let look = 0;
  let lookP = 0;
  let stepped = false;

  const ud = g.userData;
  ud.look = o;
  ud.act = o.act ?? (o.prop === 'flag' ? 'flag' : o.prop === 'mic' ? 'talk' : 'idle');
  ud.walkPhase = rand(0, TAU);
  ud.step = (d) => {
    stepped = true;
    ud.walkPhase += (d / STRIDE) * TAU;
    walk.time = ((ud.walkPhase / TAU) % 1) * walkDur;
  };
  ud.update = (t, dt = 1 / 60) => {
    dt = Math.min(dt, 0.05);
    const tt = t + phase;
    const walking = ud.act === 'walk';
    if (walking && ud.speed == null && !stepped) ud.step(dt * 1.1);
    const wT = ud.speed != null ? clamp01(ud.speed / 0.9) : walking ? 1 : 0;
    walkW += (wT - walkW) * (1 - Math.exp(-dt * 7));
    idle.setEffectiveWeight(1 - walkW);
    walk.setEffectiveWeight(walkW);
    root.position.copy(rootRest); // clip idle không ghi root: trả về chỗ cũ rồi mới cộng nhún
    mixer.update(dt);

    // tư thế đích (bóng bay: tay phải không vẫy / cầm cờ)
    const pose = POSES[walking ? '' : ud.act];
    tgt.fill(0);
    arms(tgt, 0.75, 0);
    if (pose) pose(tgt, tt);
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
    poseW += ((pose ? 1 : 0) * (1 - walkW) - poseW) * (1 - Math.exp(-dt * 6));

    if (float) blend(armR, 0, BALLOON_ARM.f, BALLOON_ARM.d, 1);
    else blend(armR, cur[RX], cur[RF], cur[RD], poseW);
    blend(armL, cur[LX], -cur[LF], -cur[LD], poseW);
    blend(torso, cur[TX], cur[TY], cur[TZ], poseW);
    blend(head, cur[HX], cur[HY], cur[HZ], poseW);

    // quay đầu nhìn camera khi đứng gần
    let lookT = 0;
    let lookPT = 0;
    const m = g.matrixWorld.elements;
    const near = (m[12] - CHAR_CAM.x) ** 2 + (m[13] - CHAR_CAM.y) ** 2 + (m[14] - CHAR_CAM.z) ** 2 < NEAR * NEAR;
    if (near && walkW < 0.3 && ud.act !== 'holdHands') {
      v.copy(CHAR_CAM);
      g.worldToLocal(v);
      const yaw = Math.atan2(v.x, v.z);
      if (Math.abs(yaw) < 1.4) {
        lookT = THREE.MathUtils.clamp(yaw, -0.6, 0.6);
        lookPT = -THREE.MathUtils.clamp(Math.atan2(v.y - 2.2, Math.hypot(v.x, v.z)) * 0.5, -0.1, 0.25);
      }
    }
    const kl = 1 - Math.exp(-dt * 2.5);
    look += (lookT - look) * kl;
    lookP += (lookPT - lookP) * kl;
    if (Math.abs(look) + Math.abs(lookP) > 0.002) head.quaternion.multiply(q.setFromEuler(e.set(lookP, look, 0)));

    // nhún, lắc hông, nghiêng vào khúc cua
    const leanT = THREE.MathUtils.clamp(-(ud.turnRate || 0) * (ud.speed || 0) * 0.06, -0.12, 0.12);
    lean += (leanT - lean) * (1 - Math.exp(-dt * 5));
    root.position.y += cur[BOB] * poseW;
    root.rotation.set(0, cur[YAW] * poseW, lean + cur[ROLL] * poseW);

    if (float) {
      hand.getWorldPosition(v);
      g.worldToLocal(v);
      float.position.copy(v);
      float.rotation.z = Math.sin(tt * 1.3) * 0.12;
    }
  };
  return g;
}
