// Hứng sắc màu (id 'lixi' giữ nguyên vì là tên trường điểm trong Firestore):
// 30 giây, kéo thùng sơn hứng giọt màu rơi, né vệt mực xám.
// Số vật rơi cố định (40 giọt màu +1, 8 giọt cầu vồng +3, 14 vệt mực −2) nên điểm tối đa đúng bằng 64,
// khớp với trần điểm trong firestore.rules.
import * as sfx from './sounds.js';
import { t } from '../i18n.js';
import { FIVE, RAINBOW, INK } from '../world/palette.js';

const DURATION = 30;
const KINDS = {
  drop: { count: 40, points: 1 },
  rainbow: { count: 8, points: 3 },
  ink: { count: 14, points: -2 },
};

export function play(stage, hud, signal) {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.className = 'lixi-canvas';
    canvas.setAttribute('aria-label', t('lixi.aria'));
    stage.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    addEventListener('resize', resize);

    // lịch rơi: rải ngẫu nhiên trong 0.4s..27.4s để vật cuối kịp chạm đáy trước khi hết giờ
    const items = [];
    for (const [kind, { count }] of Object.entries(KINDS)) {
      for (let i = 0; i < count; i++) items.push({ kind, at: 0.4 + Math.random() * 27, x: Math.random(), y: -1, live: false, done: false, color: FIVE[Math.floor(Math.random() * FIVE.length)] });
    }
    items.sort((a, b) => a.at - b.at);

    const basket = { x: 0.5, target: 0.5 };
    const keys = { left: false, right: false };
    const floats = [];
    let score = 0;
    let shake = 0;
    let lastSec = DURATION;
    let paint = FIVE[0]; // màu sơn trong thùng = màu giọt vừa hứng

    const toX = (clientX) => {
      const r = canvas.getBoundingClientRect();
      basket.target = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    };
    const onPointer = (e) => { if (e.type === 'pointerdown' || e.buttons || e.pointerType !== 'mouse') toX(e.clientX); };
    const onMouse = (e) => toX(e.clientX);
    const onKey = (e) => {
      const down = e.type === 'keydown';
      if (e.key === 'ArrowLeft' || e.key === 'a') keys.left = down;
      else if (e.key === 'ArrowRight' || e.key === 'd') keys.right = down;
      else return;
      e.preventDefault();
    };
    canvas.addEventListener('pointerdown', onPointer);
    canvas.addEventListener('pointermove', onPointer);
    canvas.addEventListener('mousemove', onMouse);
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);

    const t0 = performance.now();
    let last = t0;
    let raf = 0;

    const cleanup = () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      removeEventListener('keydown', onKey);
      removeEventListener('keyup', onKey);
      canvas.remove();
    };
    signal.addEventListener('abort', () => { cleanup(); resolve(null); }, { once: true });

    function frame(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = (now - t0) / 1000;
      const left = Math.max(0, DURATION - t);
      const sec = Math.ceil(left);
      hud.time(sec);
      if (sec !== lastSec) {
        lastSec = sec;
        if (sec > 0 && sec <= 5) sfx.tick();
      }

      if (keys.left) basket.target = Math.max(0, basket.target - dt * 1.4);
      if (keys.right) basket.target = Math.min(1, basket.target + dt * 1.4);
      basket.x += (basket.target - basket.x) * Math.min(1, dt * 18);

      const size = Math.max(30, Math.min(48, w * 0.09));
      const bw = Math.max(80, w * 0.22);
      const bx = basket.x * (w - bw) + bw / 2;
      const by = h - 34;
      const fall = (h + size) / (2.6 - (t / DURATION) * 0.9); // rơi nhanh dần: 2.6s → 1.7s

      for (const it of items) {
        if (it.done) continue;
        if (!it.live) {
          if (t < it.at) break;
          it.live = true;
          it.y = -size;
          it.px = size / 2 + it.x * (w - size);
        }
        it.y += fall * dt;
        if (it.y + size * 0.4 >= by - 12 && it.y <= by + 8 && Math.abs(it.px - bx) < bw / 2 + size * 0.2) {
          it.done = true;
          const p = KINDS[it.kind].points;
          score = Math.max(0, score + p);
          hud.score(score);
          floats.push({ x: it.px, y: by - 30, text: p > 0 ? `+${p}` : `${p}`, bad: p < 0, life: 1 });
          if (p < 0) shake = 0.35;
          else paint = it.kind === 'rainbow' ? RAINBOW[Math.floor(Math.random() * RAINBOW.length)] : it.color;
          if (it.kind === 'ink') sfx.bomb();
          else if (it.kind === 'rainbow') sfx.goldCoin();
          else sfx.coin();
        } else if (it.y > h) {
          it.done = true;
        }
      }

      draw(t, size, bx, by, bw);
      if (left <= 0) { cleanup(); resolve(score); return; }
      raf = requestAnimationFrame(frame);
    }

    function draw(t, size, bx, by, bw) {
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      if (shake > 0) {
        shake -= 1 / 60;
        ctx.translate((Math.random() - 0.5) * 10 * shake, 0);
      }
      for (const it of items) {
        if (!it.live || it.done) continue;
        if (it.kind === 'ink') drawInk(it.px, it.y, size, t);
        else drawDrop(it.px, it.y, size, it.kind === 'rainbow' ? null : it.color, t);
      }
      drawBucket(bx, by, bw);
      for (const f of floats) {
        if (f.life <= 0) continue;
        f.life -= 1 / 50;
        f.y -= 0.8;
        ctx.globalAlpha = Math.max(0, f.life);
        ctx.fillStyle = f.bad ? '#5b6478' : INK;
        ctx.font = '900 italic 24px "Montserrat", "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(f.text, f.x, f.y);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    /** Giọt màu hình giọt nước; color = null → giọt cầu vồng lấp lánh (+3). */
    function drawDrop(x, y, s, color, t) {
      const r = s * 0.36;
      const cy = y + s * 0.62;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + r * 0.35, y + s * 0.2, x + r, cy - r * 0.6, x + r, cy);
      ctx.arc(x, cy, r, 0, Math.PI);
      ctx.bezierCurveTo(x - r, cy - r * 0.6, x - r * 0.35, y + s * 0.2, x, y);
      ctx.closePath();
      if (color) {
        ctx.fillStyle = color;
      } else {
        const g = ctx.createLinearGradient(x - r, y, x + r, y + s);
        RAINBOW.forEach((c, i) => g.addColorStop(i / (RAINBOW.length - 1), c));
        ctx.fillStyle = g;
      }
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      // ánh sáng trên giọt
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.38, cy - r * 0.3, r * 0.18, r * 0.3, -0.5, 0, Math.PI * 2);
      ctx.fill();
      if (!color) {
        // ngôi sao lấp lánh quanh giọt cầu vồng
        const k = 0.6 + 0.4 * Math.sin(t * 12 + x);
        ctx.fillStyle = '#ffffff';
        star(x + r * 1.1, y + s * 0.2, 5 * k);
        star(x - r * 1.2, cy + r * 0.5, 4 * k);
      }
    }

    function star(x, y, r) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rr = i % 2 ? r * 0.35 : r;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    }

    /** Vệt mực xám nhoè, có mặt cau có để dễ nhận ra là thứ phải né (−2). */
    function drawInk(x, y, s, t) {
      const cx = x, cy = y + s * 0.5, r = s * 0.42;
      ctx.fillStyle = '#4b5263';
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rr = r * (i % 2 ? 0.78 : 1) * (1 + 0.06 * Math.sin(t * 8 + i));
        ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + sx * r * 0.32, cy - r * 0.1, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.45, r * 0.25, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    /** Thùng sơn trắng, viền cầu vồng; lớp sơn bên trong đổi theo giọt vừa hứng. */
    function drawBucket(x, y, bw) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - bw / 2, y - 12);
      ctx.lineTo(x + bw / 2, y - 12);
      ctx.lineTo(x + bw / 2 - 12, y + 22);
      ctx.lineTo(x - bw / 2 + 12, y + 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = paint;
      ctx.beginPath();
      ctx.ellipse(x, y - 12, bw / 2 - 2, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      const band = (bw - 24) / RAINBOW.length;
      RAINBOW.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(x - bw / 2 + 10 + i * band, y + 2, band + 0.5, 6);
      });
    }

    function roundRect(x, y, rw, rh, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + rw, y, x + rw, y + rh, r);
      ctx.arcTo(x + rw, y + rh, x, y + rh, r);
      ctx.arcTo(x, y + rh, x, y, r);
      ctx.arcTo(x, y, x + rw, y, r);
      ctx.closePath();
    }

    hud.score(0);
    raf = requestAnimationFrame(frame);
  });
}
