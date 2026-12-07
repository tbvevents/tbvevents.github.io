// Cho nhân vật đi lại: lang thang trên đảo, diễn trên sân khấu, robot tuần tra, người đi dạo trên con đường cầu vồng.
// Các hàm bọc userData.update của nhân vật, nên scene.js vẫn chỉ cần gọi update(t, dt) như cũ.
import * as THREE from 'three';
import { makePerson } from './characters.js';
import { rand, pick } from './toon.js';
import { PARTY } from './palette.js';

const ACTS = ['idle', 'idle', 'idle', 'idle', 'wave', 'clap', 'dance', 'dance2', 'cheer'];
const TAU = Math.PI * 2;
const wrap = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);

/** Quay dần `obj` về góc `want` (rad/giây = rate); trả về góc còn lệch. */
function turnTo(obj, want, dt, rate = 3) {
  const diff = wrap(want - obj.rotation.y);
  const s = Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
  obj.rotation.y += s;
  return diff - s;
}

/**
 * Vùng đi được trên một đảo (toạ độ của đảo): { radius, blocked: [{ x, z, r } | { x0, x1, z0, z1 }] }.
 * m: khoảng chừa thêm quanh vật cản.
 */
export function blockedAt(area, x, z, m = 0.6) {
  if (x * x + z * z > (area.radius - m) ** 2) return true;
  for (const b of area.blocked) {
    if (b.r != null) {
      if ((x - b.x) ** 2 + (z - b.z) ** 2 < (b.r + m) ** 2) return true;
    } else if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) return true;
  }
  return false;
}

function freeSpot(area, from) {
  for (let i = 0; i < 40; i++) {
    const a = rand(0, TAU);
    const r = area.radius * Math.sqrt(Math.random());
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    if (!blockedAt(area, x, z) && (!from || Math.hypot(x - from.x, z - from.z) > 2.5)) return { x, z };
  }
  return null;
}

/**
 * Lang thang: đứng làm động tác (vẫy, vỗ tay, nhảy…) vài giây, chọn chỗ mới, quay người, đi tới, lặp lại.
 * Né vật cản trong `area` và né những người lang thang khác cùng vùng.
 */
export function wander(p, area) {
  if (!area.agents) area.agents = [];
  area.agents.push(p);
  const ud = p.userData;
  const anim = ud.update;
  const st = { mode: 'pause', timer: rand(0.5, 4), target: null, speed: rand(0.9, 1.25), face: rand(-0.7, 0.7), v: 0, w: 0 };
  ud.act = pick(ACTS);
  ud.speed = 0;
  p.rotation.y = rand(-1, 1);

  // tiến một quãng theo hướng đang nhìn, né người khác và vật cản; trả về false nếu bị chặn
  const move = (step) => {
    let nx = p.position.x + Math.sin(p.rotation.y) * step;
    let nz = p.position.z + Math.cos(p.rotation.y) * step;
    for (const q of area.agents) {
      if (q === p) continue;
      const ox = nx - q.position.x;
      const oz = nz - q.position.z;
      const od = Math.hypot(ox, oz);
      if (od < 0.9 && od > 1e-3) {
        nx += (ox / od) * (0.9 - od) * 0.5;
        nz += (oz / od) * (0.9 - od) * 0.5;
      }
    }
    if (blockedAt(area, nx, nz, 0.3) && !blockedAt(area, p.position.x, p.position.z, 0.3)) return false;
    ud.step(Math.hypot(nx - p.position.x, nz - p.position.z));
    p.position.x = nx;
    p.position.z = nz;
    return true;
  };

  const think = (dt) => {
    if (st.mode === 'pause') {
      // giảm tốc nốt rồi mới đứng hẳn
      if (st.v > 0) {
        st.v = Math.max(0, st.v - 2.5 * dt);
        if (!move(st.v * dt)) st.v = 0;
      }
      st.w = 0;
      ud.turnRate = 0;
      // đang diễn thì quay dần về phía camera (+z của đảo)
      if (ud.act !== 'idle') turnTo(p, st.face, dt, 1.6);
      st.timer -= dt;
      if (st.timer <= 0) {
        st.target = freeSpot(area, p.position);
        if (st.target) {
          st.mode = 'walk';
          ud.act = 'walk';
        } else st.timer = 1;
      }
      return;
    }
    const dx = st.target.x - p.position.x;
    const dz = st.target.z - p.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.2) {
      st.mode = 'pause';
      st.timer = rand(2, 5);
      st.face = rand(-0.7, 0.7);
      ud.act = pick(ACTS);
      return;
    }
    // quay người mượt (vận tốc góc tăng / giảm dần), tăng tốc khi đã nhìn đúng hướng, chậm lại khi gần tới
    const diff = wrap(Math.atan2(dx, dz) - p.rotation.y);
    st.w += (THREE.MathUtils.clamp(diff * 4, -3.2, 3.2) - st.w) * (1 - Math.exp(-dt * 8));
    p.rotation.y += st.w * dt;
    ud.turnRate = st.w;
    const vt = st.speed * Math.max(0.3, Math.min(1, d / 0.9)) * Math.max(0, Math.cos(diff));
    st.v += THREE.MathUtils.clamp(vt - st.v, -2.5 * dt, 1.6 * dt);
    if (!move(st.v * dt)) {
      st.target = freeSpot(area, p.position) || st.target;
      st.v *= 0.5;
    }
  };
  ud.update = (t, dt = 1 / 60) => {
    think(dt);
    ud.speed = st.v;
    anim(t, dt);
  };
}

/** Thêm n người lang thang vào nhóm `parent` (đảo) với vùng đi `area`. */
export function addWanderers(parent, n, area, { colors = PARTY, props = ['balloon', 'bracelet', null, null] } = {}) {
  for (let i = 0; i < n; i++) {
    const s = freeSpot(area);
    if (!s) continue;
    const p = makePerson({ color: pick(colors), prop: pick(props) });
    p.position.set(s.x, 0, s.z);
    wander(p, area);
    parent.add(p);
  }
}

/** Người đứng diễn tại chỗ, đổi động tác ngẫu nhiên trong `acts` sau mỗi `every` giây. */
export function perform(p, acts, every = [5, 9]) {
  const ud = p.userData;
  const anim = ud.update;
  let timer = rand(...every);
  ud.act = pick(acts);
  ud.update = (t, dt = 1 / 60) => {
    timer -= dt;
    if (timer <= 0) {
      timer = rand(...every);
      ud.act = pick(acts);
    }
    anim(t, dt);
  };
}

/**
 * Robot lăn theo hình elip (tâm cx, cz; bán trục rx, rz). Mỗi vòng, khi tới điểm gần camera nhất (+z)
 * thì dừng, quay mặt về camera, vẫy tay `hold` giây rồi lăn tiếp.
 */
export function patrol(robot, { cx = 0, cz = -3, rx = 6, rz = 1.8, speed = 1.3, hold = 3.5 } = {}) {
  const ud = robot.userData;
  const anim = ud.update;
  let th = -Math.PI / 2;
  let mode = 'roll';
  let timer = 0;
  const put = () => robot.position.set(cx + rx * Math.cos(th), robot.position.y, cz + rz * Math.sin(th));
  put();
  robot.rotation.y = Math.atan2(-rx * Math.sin(th), rz * Math.cos(th));
  ud.update = (t, dt = 1 / 60) => {
    if (mode === 'roll') {
      const dx = -rx * Math.sin(th);
      const dz = rz * Math.cos(th);
      const before = Math.floor((th - Math.PI / 2) / TAU);
      th += (speed * dt) / Math.hypot(dx, dz);
      if (Math.floor((th - Math.PI / 2) / TAU) !== before) {
        th = Math.PI / 2;
        mode = 'turn';
      }
      put();
      turnTo(robot, Math.atan2(dx, dz), dt, 2.5);
      ud.moving = true;
      ud.drive(speed * dt);
    } else if (mode === 'turn') {
      ud.moving = false;
      if (Math.abs(turnTo(robot, 0, dt, 2)) < 0.02) {
        mode = 'present';
        timer = hold;
      }
    } else {
      ud.present = true;
      timer -= dt;
      if (timer <= 0) {
        ud.present = false;
        mode = 'roll';
        th = wrap(th);
      }
    }
    anim(t, dt);
  };
}

/**
 * Người đi dạo trên con đường cầu vồng: đi theo nhóm 1–3 người, mỗi người một làn, tới cuối đường thì quay lại,
 * thỉnh thoảng dừng vẫy tay. Chỉ chạy hoạt cảnh khi ở gần camera.
 */
export class PathWalkers {
  constructor(curve, n, { y = 0.05, halfWidth = 1.6 } = {}) {
    this.group = new THREE.Group();
    this.curve = curve;
    this.len = curve.getLength();
    this.y = y;
    this.items = [];
    let i = 0;
    while (i < n) {
      const size = Math.min(n - i, 1 + Math.floor(Math.random() * 3));
      const u = rand(0.05, 0.95);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const speed = rand(0.9, 1.3);
      const base = rand(-halfWidth, halfWidth - (size - 1) * 0.85);
      for (let k = 0; k < size; k++, i++) {
        const p = makePerson({ prop: pick(['balloon', 'bracelet', null, null]), act: 'walk' });
        this.group.add(p);
        this.items.push({ p, u: u - (dir * k * 0.4) / this.len, dir, speed, lane: base + k * 0.85, pause: 0, v: speed, w: 0 });
      }
    }
    this.P = new THREE.Vector3();
    this.T = new THREE.Vector3();
    this.update(0, 0, null);
  }

  update(t, dt, cam) {
    const { P, T } = this;
    for (const it of this.items) {
      const p = it.p;
      const ud = p.userData;
      const u = THREE.MathUtils.clamp(it.u, 0, 1);
      this.curve.getTangentAt(u, T);
      const want = Math.atan2(T.x * it.dir, T.z * it.dir);
      const diff = wrap(want - p.rotation.y);
      if (it.pause > 0) {
        it.pause -= dt;
        if (it.pause <= 0) ud.act = 'walk';
      } else if (Math.random() < dt * 0.02) {
        it.pause = rand(2, 4);
        ud.act = pick(['wave', 'clap', 'idle']);
      }
      // tăng / giảm tốc dần; chậm lại ở cuối đường, đứng lại khi đang quay đầu
      const left = (it.dir > 0 ? 0.985 - it.u : it.u - 0.015) * this.len;
      const vt = it.pause > 0 || Math.abs(diff) > 0.8 ? 0 : it.speed * THREE.MathUtils.clamp(left / 1.5, 0.15, 1);
      it.v += THREE.MathUtils.clamp(vt - it.v, -2.2 * dt, 1.5 * dt);
      const d = it.v * dt;
      it.u += (it.dir * d) / this.len;
      if (it.u > 0.985 || it.u < 0.015) {
        it.dir *= -1;
        it.u = THREE.MathUtils.clamp(it.u, 0.015, 0.985);
      }
      ud.step(d);
      ud.speed = it.v;
      this.curve.getPointAt(THREE.MathUtils.clamp(it.u, 0, 1), P);
      // bên phải theo hướng đường (giống decor.createJourneyPath)
      p.position.set(P.x - T.z * it.lane, this.y, P.z + T.x * it.lane);
      if (dt === 0) p.rotation.y = want;
      else {
        it.w += (THREE.MathUtils.clamp(diff * 5, -3.5, 3.5) - it.w) * (1 - Math.exp(-dt * 8));
        p.rotation.y += it.w * dt;
      }
      ud.turnRate = it.w;
      if (!cam || p.position.distanceToSquared(cam) < 90 * 90) ud.update(t, dt);
    }
  }
}
