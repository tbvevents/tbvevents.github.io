// Màn hình chính trên sân khấu (stage.html?p=<id>): công khai, ai có link cũng xem được, không cần đăng nhập.
// Chỉ đọc cấu hình + kết quả tổng hợp (media/results); phiếu từng người vẫn chỉ admin đọc.
// Nếu trình duyệt này đang đăng nhập Gmail admin thì màn hình tự tổng hợp phiếu luôn (tally.js).
// Trước giờ mở: lưới ứng viên + QR. Đang mở: cột "liquid" realtime. Hết giờ: bảng vinh danh Top N.
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { t, tn, L, onLangChange } from '../i18n.js';
import { isConfigured, db } from '../firebase.js';
import { recoverStale, markFresh } from '../fresh.js';

const $ = (s) => document.querySelector(s);
const pid = new URLSearchParams(location.search).get('p') || '';

const toastEl = $('#toast');
let toastTimer = 0;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 4200);
}

function gate(text) {
  $('#st-app').hidden = true;
  $('#st-gate').hidden = false;
  $('#st-gate-text').removeAttribute('data-i18n');
  $('#st-gate-text').textContent = text;
}

if (!isConfigured || !pid) gate(t('st.noPoll'));
else boot().catch(async (err) => {
  if (await recoverStale(err)) return;
  console.warn(err);
  gate(t('vt.err.net'));
});

async function boot() {
  const [api, qr] = await Promise.all([import('./api.js'), import('./qr.js')]);
  markFresh();
  $('#st-gate').hidden = true;
  $('#st-app').hidden = false;
  run(api, qr);
  adminTally().catch((e) => console.warn('tally', e));
}

/** Máy đang đăng nhập Gmail admin (vd. laptop BTC nối máy chiếu) thì tự tổng hợp phiếu cho mọi người xem. */
async function adminTally() {
  const [auth, tally] = await Promise.all([import('../minigame/api.js'), import('./tally.js')]);
  let stop = null;
  auth.onUser(async (user) => {
    const ok = !!user && await getDoc(doc(db, 'admins', user.email)).then((s) => s.exists()).catch(() => false);
    if (ok && !stop) stop = tally.startTally(pid);
    else if (!ok && stop) { stop(); stop = null; }
  });
}

function run(api, qr) {
  let poll = null;
  let imgs = {};
  let counts = {};
  let ballots = 0;
  let phase = '';
  let shapeKey = '';   // đổi khi danh sách ứng viên đổi → dựng lại các khối
  let votesLoaded = false;
  let celebrated = false;
  let shownBallots = 0;   // tổng phiếu đang hiện (trong lúc chạy số tự bù thì tăng dần)
  let ramp = null;        // tự bù: hoạt ảnh số chạy dần trong 5s cuối
  let fillKey = '';       // đã chạy hoạt ảnh cho kết quả bù này chưa
  const url = api.voteUrl(pid);

  api.getImages(pid).then((x) => { imgs = x; shapeKey = ''; draw(); }).catch((e) => console.warn(e));

  // nền KV + CSS tuỳ chỉnh (admin đặt cho từng cuộc ở media/theme)
  api.watchTheme(pid, applyTheme, (e) => console.warn('theme', e));

  api.watchPoll(pid, (p) => {
    if (!p) { gate(t('vt.notFound')); return; }
    poll = p;
    shapeKey = '';
    draw();
  }, (err) => { console.warn(err); toast(t('vt.err.net')); });

  // kết quả tổng hợp (đã gồm phần admin chỉnh tay): 1 doc nhỏ, đọc lại mỗi lần đổi
  api.watchResults(pid, (r) => {
    counts = r.counts;
    ballots = r.ballots;
    votesLoaded = true;
    // tự bù (chỉ khi cuộc bật): số chạy dần từ `from` tới số cuối, kết thúc đúng lúc đóng cổng
    if (r.fill && r.from && phase === 'open') {
      const key = JSON.stringify(r.counts);
      if (key !== fillKey) { fillKey = key; startRamp(r); return; }
      if (ramp) return;
    }
    if (ramp && !r.fill) stopRamp();
    if (ramp) return;
    shownBallots = ballots;
    update();
  }, (err) => { console.warn(err); toast(t('vt.err.net')); });

  setInterval(tick, 1000);
  onLangChange(() => { shapeKey = ''; draw(); });

  /* ── QR ── */
  const small = $('#st-qr-small');
  qr.drawQr(small, url, 96).catch((e) => console.warn('QR', e));
  const big = $('#st-qr-big');
  $('#st-qr').addEventListener('click', async () => {
    $('#st-qr-title').textContent = title();
    $('#st-qr-url').textContent = url;
    big.showModal();
    const side = Math.min(innerHeight * 0.62, innerWidth * 0.8, 720);
    await qr.drawQr($('#st-qr-canvas'), url, Math.round(side)).catch((e) => console.warn('QR', e));
  });
  $('#st-qr-close').addEventListener('click', () => big.close());
  big.addEventListener('click', (e) => { if (e.target === big) big.close(); });
  $('#st-qr-dl').addEventListener('click', () => qr.downloadQr(url, title()).catch((e) => toast(e.message)));
  $('#st-qr-share').addEventListener('click', async () => {
    const r = await qr.shareQr(url, title()).catch((e) => { toast(e.message); return ''; });
    if (r === 'copied') toast(t('st.copied'));
  });
  $('#st-fs').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  });

  const title = () => (poll ? L(poll.title) || poll.title.vi : '');

  /** Đồng hồ + đổi màn khi tới giờ mở / đóng. */
  function tick() {
    if (!poll) return;
    const p = api.phaseOf(poll);
    if (p !== phase) { shapeKey = ''; draw(); return; }
    status();
  }

  function status() {
    const now = Date.now();
    const s = $('#st-status');
    s.dataset.phase = phase;
    s.textContent = phase === 'draft' ? t('st.draft')
      : phase === 'waiting' ? t('st.waiting', { left: api.fmtLeft(poll.openAt - now) })
        : phase === 'open' ? t('st.open', { left: api.fmtLeft(poll.closeAt - now) })
          : t('st.closed');
    $('#st-total').textContent = poll.maxBallots
      ? t('st.votesOf', { n: shownBallots, max: poll.maxBallots })
      : tn('st.votes', shownBallots);
  }

  /** Dựng lại toàn bộ màn theo trạng thái (chỉ khi cấu hình / trạng thái / ngôn ngữ đổi). */
  function draw() {
    if (!poll) return;
    phase = api.phaseOf(poll);
    const key = `${phase}|${poll.candidates.map((c) => c.id + c.name).join(',')}|${poll.topN}|${poll.barN}|${Object.keys(imgs).length}`;
    status();
    if (key === shapeKey) return;
    shapeKey = key;
    $('#st-title').textContent = title();
    document.title = `${title()} · YEP 2026`;
    $('#st-rule').textContent = tn('st.pickRule', poll.maxPicks);
    $('#st-grid').hidden = !(phase === 'draft' || phase === 'waiting');
    $('#st-race').hidden = phase !== 'open';
    $('#st-board').hidden = phase !== 'closed';
    $('#st-qr').hidden = phase === 'closed';
    document.body.dataset.phase = phase;
    if (phase !== 'open') { stopRamp(); shownBallots = ballots; }
    if (phase !== 'closed') celebrated = false;
    if (phase === 'draft' || phase === 'waiting') drawGrid();
    else if (phase === 'open') { drawRace(); update(); }
    else drawBoard();
  }

  function drawGrid() {
    const ul = $('#st-grid');
    const n = poll.candidates.length;
    // 1–5 người: một hàng; 6–10: hai hàng; đông hơn: lưới gần vuông theo khung 16:9, ảnh co theo số hàng
    const cols = n <= 5 ? Math.max(n, 1) : n <= 10 ? Math.ceil(n / 2) : Math.min(10, Math.ceil(Math.sqrt(n * 2.2)));
    ul.style.setProperty('--cols', String(cols));
    ul.style.setProperty('--rows', String(Math.max(1, Math.ceil(n / cols))));
    ul.innerHTML = poll.candidates.map((c, i) => `
      <li style="--c:${api.colorOf(i)};--d:${i * 70}ms">
        ${api.avatarHtml(c, i, imgs, 'st-ava')}
        <span class="st-name">${api.esc(c.name)}</span>
      </li>`).join('');
  }

  function drawRace() {
    const ol = $('#st-race');
    ol.style.setProperty('--n', String(poll.candidates.length));
    ol.innerHTML = poll.candidates.map((c, i) => `
      <li class="st-row" data-id="${api.esc(c.id)}" style="--c:${api.colorOf(i)}">
        <div class="st-who">${api.avatarHtml(c, i, imgs, 'st-ava st-ava-sm')}<span class="st-name">${api.esc(c.name)}</span></div>
        <div class="st-track">
          <div class="st-fill" style="--w:0%"><i class="st-wave"></i><i class="st-wave st-wave-2"></i><i class="st-bubbles"></i></div>
        </div>
        <div class="st-val"><b data-n="0">0</b><small>0%</small></div>
      </li>`).join('');
  }

  /** Cập nhật cột theo số phiếu mới (không dựng lại DOM → hiệu ứng chạy mượt). */
  function update() {
    if (!poll) return;
    status();
    if (phase === 'closed') { drawBoard(); return; }
    if (phase !== 'open' || ramp) return;
    paint(counts, ballots, true);
  }

  /** Vẽ cột + số theo bảng số `m`; `smooth` = số chạy 0,7s (phiếu thật), không thì đặt thẳng (đang chạy tự bù). */
  function paint(m, total, smooth) {
    const max = Math.max(0, ...poll.candidates.map((c) => m[c.id] ?? 0));
    for (const row of document.querySelectorAll('.st-row')) {
      const n = m[row.dataset.id] ?? 0;
      const pct = total ? Math.round((n / total) * 100) : 0;
      // cột dài nhất chạm 100%, cột có phiếu tối thiểu 4% để vẫn thấy chất lỏng
      row.querySelector('.st-fill').style.setProperty('--w', `${max ? Math.max(n ? 4 : 0, (n / max) * 100) : 0}%`);
      row.classList.toggle('is-lead', n > 0 && n === max);
      row.classList.toggle('has', n > 0);
      const b = row.querySelector('.st-val b');
      if (smooth) tween(b, n);
      else if (b.dataset.n !== String(n)) {
        b.dataset.n = String(n);
        b.textContent = String(n);
        row.classList.remove('is-bump');
        void b.offsetWidth;
        row.classList.add('is-bump');
      }
      row.querySelector('.st-val small').textContent = `${pct}%`;
    }
  }

  /* ── tự bù: số chạy dần trong 5s cuối ── */
  // Mỗi người tăng theo nhịp riêng (vài đợt ngẫu nhiên) nên không nhảy đồng loạt; theo hạng, người dưới không bao giờ
  // vượt người trên (số bù chia đều nên thứ tự cuối = thứ tự trước khi bù). Hết giờ đóng thì chuyển bảng vinh danh.
  function startRamp(r) {
    stopRamp();
    const now = Date.now();
    const end = Math.max(poll.closeAt - 150, now + 2500);
    const order = poll.candidates
      .map((c, i) => ({ id: c.id, i, from: r.from[c.id] ?? 0, to: r.counts[c.id] ?? 0 }))
      .sort((a, b) => b.to - a.to || a.i - b.i);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || end - now < 400) {
      shownBallots = r.ballots;
      paint(r.counts, r.ballots, true);
      status();
      return;
    }
    // đường tăng của từng người: các mốc (thời gian, tiến độ) ngẫu nhiên, tăng dần, kết thúc ở (1, 1)
    for (const o of order) {
      const k = 3 + Math.floor(Math.random() * 3);
      const xs = Array.from({ length: k }, () => 0.08 + Math.random() * 0.84).sort((a, b) => a - b);
      const ws = Array.from({ length: k + 1 }, () => 0.4 + Math.random());
      const sum = ws.reduce((a, b) => a + b, 0);
      let acc = 0;
      o.knots = [[0, 0], ...xs.map((x, j) => [x, (acc += ws[j]) / sum]), [1, 1]];
    }
    const shown = {};
    const step = () => {
      const p = Math.min(1, (Date.now() - now) / (end - now));
      let prev = null;
      let sum = 0;
      for (const o of order) {
        let v = Math.round(o.from + (o.to - o.from) * curve(o.knots, p));
        if (prev) v = Math.min(v, shown[prev.id] - (prev.from > o.from ? 1 : 0));
        v = Math.max(o.from, Math.min(o.to, v));
        shown[o.id] = v;
        sum += v - o.from;
        prev = o;
      }
      const span = order.reduce((a, o) => a + o.to - o.from, 0);
      shownBallots = p >= 1 ? r.ballots : Math.round(r.fromBallots + (r.ballots - r.fromBallots) * (span ? sum / span : p));
      paint(shown, shownBallots, false);
      status();
      if (p >= 1) { ramp = null; return; }
      ramp = setTimeout(step, 110 + Math.random() * 90);
    };
    ramp = setTimeout(step, 0);
  }

  function stopRamp() {
    clearTimeout(ramp);
    ramp = null;
  }

  /** Nền KV + CSS tuỳ chỉnh. */
  function applyTheme(th) {
    const kv = $('#st-kv');
    document.body.classList.toggle('has-kv', Boolean(th.bg));
    kv.style.backgroundImage = th.bg ? `url("${th.bg}")` : '';
    document.body.style.setProperty('--st-kv-fit', th.fit);
    document.body.style.setProperty('--st-kv-dim', String(th.dim));
    $('#st-custom').textContent = th.css;
  }

  function drawBoard() {
    const ranked = poll.candidates
      .map((c, i) => ({ c, i, n: counts[c.id] ?? 0 }))
      .sort((a, b) => b.n - a.n || a.i - b.i);
    // hạng theo kiểu thi đấu: bằng phiếu thì cùng hạng
    ranked.forEach((r, k) => { r.rank = k && r.n === ranked[k - 1].n ? ranked[k - 1].rank : k + 1; });
    const top = ranked.slice(0, Math.max(1, Math.min(poll.topN, ranked.length)));
    $('#st-board-top').textContent = t('st.top', { n: top.length });
    const pct = (n) => (ballots ? `${Math.round((n / ballots) * 100)}%` : '0%');
    // "Trên bục" (barN) người đầu có cột, hạng 1 ở giữa, toả ra hai bên: … 4 2 1 3 5 …
    const podium = top.slice(0, Math.max(1, Math.min(poll.barN, top.length)));
    const order = [];
    podium.forEach((r, k) => { if (k % 2) order.unshift(r); else order.push(r); });
    const maxN = Math.max(1, ...podium.map((r) => r.n));
    const box = $('#st-podium');
    box.style.setProperty('--cols', String(order.length));
    box.innerHTML = order.map((r) => {
      const k = podium.indexOf(r);
      return `
      <div class="st-step ${r.rank <= 3 ? `st-step-${r.rank}` : 'st-step-n'}" style="--c:${api.colorOf(r.i)};--h:${(3 + 12 * r.n / maxN).toFixed(1)}vh;--d:${((podium.length - 1 - k) * 0.25).toFixed(2)}s">
        <span class="st-medal">${r.rank}</span>
        ${api.avatarHtml(r.c, r.i, imgs, 'st-ava')}
        <span class="st-name">${api.esc(r.c.name)}</span>
        <b class="st-score">${tn('st.pts', r.n)}</b><small>${pct(r.n)}</small>
        <div class="st-block"></div>
      </div>`;
    }).join('');
    // ngoài bục: danh sách dọc bên phải (nhiều người thì khung tự cuộn)
    const rest = top.slice(podium.length);
    $('#st-board').classList.toggle('has-rest', rest.length > 0);
    $('#st-rest').innerHTML = rest.map((r, k) => `
      <li style="--c:${api.colorOf(r.i)};--k:${k}">
        <span class="st-rank">${r.rank}</span>
        ${api.avatarHtml(r.c, r.i, imgs, 'st-ava st-ava-sm')}
        <span class="st-name">${api.esc(r.c.name)}</span>
        <b>${tn('st.pts', r.n)}</b><small>${pct(r.n)}</small>
      </li>`).join('');
    if (votesLoaded && !celebrated) { celebrated = true; confetti(); }
  }
}

/** Tiến độ 0..1 theo các mốc [x, y] (nội suy, làm mềm từng đoạn). */
function curve(knots, p) {
  for (let j = 1; j < knots.length; j++) {
    const [x0, y0] = knots[j - 1];
    const [x1, y1] = knots[j];
    if (p <= x1) {
      const k = x1 > x0 ? (p - x0) / (x1 - x0) : 1;
      return y0 + (y1 - y0) * (k * k * (3 - 2 * k));
    }
  }
  return 1;
}

/** Số chạy từ giá trị cũ tới mới. */
function tween(el, to) {
  const from = Number(el.dataset.n) || 0;
  el.dataset.n = String(to);
  if (from === to) { el.textContent = String(to); return; }
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 700);
    el.textContent = String(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1 && el.dataset.n === String(to)) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  el.closest('.st-row')?.classList.remove('is-bump');
  void el.offsetWidth;
  el.closest('.st-row')?.classList.add('is-bump');
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#ff3131', '#ff8a1f', '#ffd447', '#2eb34a', '#1e88e5', '#9b4dff', '#ff3d9a', '#22d3ee'];
  for (let i = 0; i < 140; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = colors[i % colors.length];
    p.style.animationDuration = `${2.4 + Math.random() * 2.4}s`;
    p.style.animationDelay = `${Math.random() * 1.2}s`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 6500);
}
