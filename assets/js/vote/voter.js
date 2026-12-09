// Trang bình chọn trên điện thoại (vote.html?p=<id>): nhập MSNV → chọn 1..N người → xác nhận → không đổi được.
// Cuộc tắt yêu cầu MSNV (poll.requireMsnv = false): bỏ bước nhập MSNV, mỗi máy (uid ẩn danh) 1 phiếu.
import { t, tn, L, getLang, onLangChange } from '../i18n.js';
import { isConfigured } from '../firebase.js';
import { recoverStale, markFresh } from '../fresh.js';

const $ = (s) => document.querySelector(s);
const SECTIONS = ['v-msg', 'v-msnv', 'v-pick', 'v-done'];
const show = (id) => SECTIONS.forEach((s) => { $(`#${s}`).hidden = s !== id; });
const normalizeMsnv = (s) => s.replace(/\s+/g, '').toUpperCase();

const toastEl = $('#toast');
let toastTimer = 0;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 4200);
}

/** Thông báo một dòng (không tìm thấy, lỗi kết nối…). */
function message(text, title = '') {
  $('#v-msg-title').textContent = title;
  $('#v-msg-text').removeAttribute('data-i18n');
  $('#v-msg-text').textContent = text;
  $('#v-msg-count').hidden = true;
  $('#v-preview').hidden = true;
  show('v-msg');
}

const fmtTime = (ms) => new Date(ms).toLocaleString(getLang() === 'en' ? 'en-GB' : 'vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

const pid = new URLSearchParams(location.search).get('p') || '';
const KEY = `yep2026.vote.${pid}`;

if (!isConfigured || !pid) message(t('vt.notFound'));
else start().catch(async (err) => {
  if (await recoverStale(err)) return;
  console.warn(err);
  message(t('vt.err.net'));
});

async function start() {
  const api = await import('./api.js');
  let user;
  try {
    user = await api.ensureUser();
  } catch (err) {
    console.warn(err);
    message(t('vt.err.auth'));
    return;
  }
  markFresh();

  let poll;            // cấu hình cuộc bình chọn (realtime)
  let imgs = {};       // ảnh ứng viên
  let voted = null;    // { msnv, picks? } nếu máy này đã bầu
  let msnv = '';
  let name = '';
  let picks = [];
  let view = '';       // màn đang vẽ, để không vẽ lại lưới mỗi giây
  let sending = false;
  let celebrated = false;

  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };

  const [vm] = await Promise.all([
    api.myVote(pid, user.uid).catch(() => null),
    api.getImages(pid).then((x) => { imgs = x; }).catch((e) => console.warn(e)),
  ]);
  if (vm) voted = { msnv: vm, picks: saved()?.msnv === vm ? saved().picks : null };

  let realBallots = 0;   // số phiếu thật (chỉ theo dõi khi cuộc có trần tổng số phiếu)
  let stopResults = null;

  api.watchPoll(pid, (p) => {
    poll = p;
    view = '';
    // cuộc có trần: đọc kết quả công khai (1 doc nhỏ) để báo "đã đủ phiếu"; không có trần thì không đọc thêm
    if (p?.maxBallots && !stopResults) {
      stopResults = api.watchResults(pid, (r) => { realBallots = r.real; render(); }, (e) => console.warn(e));
    } else if (!p?.maxBallots && stopResults) { stopResults(); stopResults = null; realBallots = 0; }
    render();
  }, (err) => { console.warn(err); message(t('vt.err.net')); });

  setInterval(render, 1000);
  onLangChange(() => { view = ''; render(); });

  const title = () => L(poll.title) || poll.title.vi;
  const nameOf = (id) => poll.candidates.find((c) => c.id === id)?.name ?? '';

  /** Vẽ màn phù hợp với trạng thái; chỉ cập nhật đồng hồ nếu màn không đổi. */
  function render() {
    if (poll === undefined) return;
    if (poll === null) { if (view !== 'nf') { view = 'nf'; message(t('vt.notFound')); } return; }
    const now = Date.now();
    // điện thoại ngừng nhận phiếu ở voteEndOf (bật tự bù thì sớm hơn giờ đóng 5s), đủ trần thì cũng ngừng
    let phase = api.phaseOf(poll, now);
    if (phase === 'open' && !api.votingOpen(poll, now)) phase = 'closed';
    else if (phase === 'open' && poll.maxBallots && realBallots >= poll.maxBallots) phase = 'full';
    // cuộc không yêu cầu MSNV: khoá phiếu là uid ẩn danh của máy (rules kiểm tra), bỏ qua màn nhập MSNV
    if (!poll.requireMsnv && msnv !== user.uid) { msnv = user.uid; name = ''; picks = []; }
    else if (poll.requireMsnv && msnv === user.uid) { msnv = ''; name = ''; picks = []; }
    const key = voted ? 'done' : phase === 'open' ? (msnv ? (poll.requireMsnv ? 'pick' : 'pick-anon') : 'msnv') : phase;
    const timer = $('#v-timer');
    timer.hidden = !(phase === 'open' && !voted);
    if (!timer.hidden) timer.textContent = t('vt.closesIn', { left: api.fmtLeft(api.voteEndOf(poll) - now) });
    if (key === 'waiting') $('#v-msg-count').textContent = t('vt.opensIn', { left: api.fmtLeft(poll.openAt - now) });
    if (key === view) return;
    view = key;
    document.querySelectorAll('.vt-title').forEach((el) => { el.textContent = title(); });

    if (key === 'done') return renderDone();
    if (key === 'draft') return waitingScreen(t('vt.draft'), false);
    if (key === 'waiting') return waitingScreen(t('vt.waiting', { time: fmtTime(poll.openAt) }), true);
    if (key === 'closed') return message(t('vt.closed'), title());
    if (key === 'full') return message(t('vt.full'), title());
    if (key === 'msnv') { show('v-msnv'); $('#v-msnv-input').focus(); return; }
    renderPick();
  }

  /** Chưa mở: xem trước danh sách ứng viên + đếm ngược. */
  function waitingScreen(text, countdown) {
    message(text, title());
    $('#v-msg-count').hidden = !countdown;
    const ul = $('#v-preview');
    ul.innerHTML = poll.candidates.map((c, i) => `<li>${api.avatarHtml(c, i, imgs)}<span>${api.esc(c.name)}</span></li>`).join('');
    ul.hidden = !poll.candidates.length;
  }

  /* ── bước 1: MSNV ── */
  $('#v-msnv-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = normalizeMsnv($('#v-msnv-input').value);
    if (!id) return;
    const btn = e.submitter;
    if (btn) btn.disabled = true;
    try {
      const n = await api.lookupName(id);
      if (!n) { toast(t('vt.msnv.unknown', { id })); return; }
      msnv = id;
      name = n;
      picks = [];
      render();
    } catch (err) {
      console.warn(err);
      toast(t('vt.err.net'));
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('#v-change').addEventListener('click', () => {
    msnv = '';
    name = '';
    picks = [];
    render();
  });

  /* ── bước 2: chọn người ── */
  function renderPick() {
    show('v-pick');
    $('.vt-hello').hidden = !poll.requireMsnv;
    if (poll.requireMsnv) $('#v-hello').textContent = t('vt.hello', { name: `${name} · ${msnv}` });
    $('#v-rule').textContent = tn('vt.pick', poll.maxPicks);
    $('#v-grid').innerHTML = poll.candidates.map((c, i) => `
      <li><button type="button" class="vt-cand" data-id="${api.esc(c.id)}" style="--c:${api.colorOf(i)}" aria-pressed="false">
        ${api.avatarHtml(c, i, imgs)}
        <span class="vt-name">${api.esc(c.name)}</span>
        <b class="vt-check" aria-hidden="true"></b>
      </button></li>`).join('');
    syncPicks();
  }

  function syncPicks() {
    // bỏ các lựa chọn không còn trong cấu hình (admin vừa sửa)
    picks = picks.filter((id) => poll.candidates.some((c) => c.id === id));
    document.querySelectorAll('.vt-cand').forEach((b) => {
      const k = picks.indexOf(b.dataset.id);
      b.setAttribute('aria-pressed', String(k >= 0));
      b.querySelector('.vt-check').textContent = k >= 0 ? (poll.maxPicks > 1 ? k + 1 : '✓') : '';
    });
    $('#v-picked').textContent = t('vt.count', { k: picks.length, n: poll.maxPicks });
    $('#v-submit').disabled = !picks.length;
  }

  $('#v-grid').addEventListener('click', (e) => {
    const b = e.target.closest('.vt-cand');
    if (!b) return;
    const id = b.dataset.id;
    if (picks.includes(id)) picks = picks.filter((x) => x !== id);
    else if (poll.maxPicks === 1) picks = [id];
    else if (picks.length < poll.maxPicks) picks.push(id);
    else { toast(t('vt.max', { n: poll.maxPicks })); return; }
    navigator.vibrate?.(12);
    syncPicks();
  });

  /* ── bước 3: xác nhận & gửi ── */
  const dlg = $('#v-confirm');
  const chosenHtml = (ids) => ids.map((id) => {
    const i = poll.candidates.findIndex((c) => c.id === id);
    return i < 0 ? '' : `<li style="--c:${api.colorOf(i)}">${api.avatarHtml(poll.candidates[i], i, imgs)}<span>${api.esc(nameOf(id))}</span></li>`;
  }).join('');

  $('#v-submit').addEventListener('click', () => {
    if (!picks.length) return;
    $('#v-confirm-list').innerHTML = chosenHtml(picks);
    dlg.showModal();
  });
  $('#v-no').addEventListener('click', () => dlg.close());

  $('#v-yes').addEventListener('click', async () => {
    if (sending) return;
    sending = true;
    const yes = $('#v-yes');
    yes.disabled = true;
    yes.textContent = t('vt.sending');
    try {
      await api.castVote(pid, msnv, picks);
      voted = { msnv, picks: [...picks] };
      try { localStorage.setItem(KEY, JSON.stringify(voted)); } catch { /* bỏ qua */ }
      dlg.close();
      navigator.vibrate?.([20, 40, 20]);
      render();
    } catch (err) {
      console.warn(err);
      dlg.close();
      if (err?.code !== 'permission-denied') toast(t('vt.err.net'));
      else if (!api.votingOpen(poll)) toast(t('vt.err.closed'));
      else {
        // máy này đã bầu ở tab khác, MSNV đã được dùng, hoặc đã đủ trần tổng số phiếu
        const vm2 = await api.myVote(pid, user.uid).catch(() => null);
        if (vm2) { voted = { msnv: vm2, picks: null }; render(); }
        else if (poll.maxBallots && realBallots >= poll.maxBallots) { render(); toast(t('vt.err.full')); }
        else toast(t(poll.requireMsnv ? 'vt.err.used' : 'vt.err.denied'));
      }
    } finally {
      sending = false;
      yes.disabled = false;
      yes.textContent = t('vt.confirm.yes');
    }
  });

  /* ── đã bình chọn ── */
  function renderDone() {
    show('v-done');
    $('#v-done-who').textContent = voted.msnv === user.uid ? t('vt.done.anon') : t('vt.done.device', { id: voted.msnv });
    const has = Boolean(voted.picks?.length);
    $('#v-done-label').hidden = !has;
    $('#v-done-list').innerHTML = has ? chosenHtml(voted.picks) : '';
    if (has && !celebrated) { celebrated = true; confetti(); }
  }
}

/** Mưa giấy màu ngắn khi gửi xong (bỏ qua nếu người dùng giảm chuyển động). */
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#ff3131', '#ff8a1f', '#ffd447', '#2eb34a', '#1e88e5', '#9b4dff', '#ff3d9a'];
  for (let i = 0; i < 60; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = colors[i % colors.length];
    p.style.animationDuration = `${1.8 + Math.random() * 1.6}s`;
    p.style.animationDelay = `${Math.random() * 0.4}s`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 4000);
}
