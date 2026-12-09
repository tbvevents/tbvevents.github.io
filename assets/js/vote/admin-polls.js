// Admin · Bình chọn: tạo / sửa cuộc bình chọn (không giới hạn số người, ảnh + tên), đặt giờ mở/đóng, mở/đóng ngay,
// mở màn hình chính, chép link, xuất CSV, xoá phiếu, chỉnh tay số phiếu. Quyền admin do firestore.rules kiểm tra.
// Trang admin đang mở thì tự tổng hợp phiếu các cuộc chưa đóng ra media/results cho màn hình chính công khai.
import {
  doc, getDoc, getDocs, writeBatch, updateDoc, collection, query, orderBy, serverTimestamp, Timestamp, getCountFromServer,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { db } from '../firebase.js';
import { normPoll, phaseOf, voteUrl, colorOf, getImages, getTheme, LOCK_MS } from './api.js';
import { startTally, syncOnce } from './tally.js';

const IMG_SIDE = 360;          // ảnh vuông 360px: đủ nét cho màn hình lớn, ~30–60KB
const IMG_MAX_CHARS = 80000;   // ~60KB mỗi ảnh
const CHUNK_CHARS = 900000;    // ảnh chia nhiều doc media/images, images-1… để mỗi doc dưới giới hạn 1 MiB
const KV_SIDE = 1920;          // ảnh nền màn hình chính: cạnh dài tối đa
const KV_MAX_CHARS = 900000;   // media/theme (ảnh + CSS) phải dưới 1 MiB
const CSS_MAX_CHARS = 20000;
const EMPTY_THEME = { bg: '', css: '', dim: 0, fit: 'cover' };
const PHASE = { draft: 'Chưa lên lịch', waiting: 'Chờ mở', open: '🔴 Đang mở', closed: 'Đã đóng' };

const $ = (s) => document.querySelector(s);

export function initPolls({ toast, esc, downloadCsv }) {
  let polls = [];
  let editing = null;            // id cuộc đang sửa (null = tạo mới)
  let cands = [];                // [{ id, name, img }]
  const tallies = new Map();     // pid → hàm dừng tổng hợp
  const tbody = $('#poll-table tbody');
  const fmtMs = (ms) => (ms ? new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
  const adjusted = (p) => p.candidates.some((c) => Number(p.adjust[c.id]) || 0);
  const stageUrl = (pid) => new URL(`stage.html?p=${encodeURIComponent(pid)}`, location.href).href;

  /* ── danh sách ── */
  async function load() {
    const snap = await getDocs(query(collection(db, 'polls'), orderBy('createdAt', 'desc')));
    polls = snap.docs.map((d) => normPoll(d.id, d.data()));
    const [counts, results] = await Promise.all([
      Promise.all(polls.map((p) => getCountFromServer(collection(db, 'polls', p.id, 'votes')).then((c) => c.data().count).catch(() => '?'))),
      Promise.all(polls.map((p) => getDoc(doc(db, 'polls', p.id, 'media', 'results')).then((s) => s.data() ?? null).catch(() => null))),
    ]);
    polls.forEach((p, i) => { p.votes = counts[i]; p.fill = results[i]?.fill ?? null; });
    syncTallies(results);
    tbody.innerHTML = polls.length ? polls.map((p) => {
      const ph = phaseOf(p);
      const notes = [
        adjusted(p) ? '✎ đã chỉnh' : '',
        p.autoFill ? 'Tự bù 5s' : '',
        p.fill ? `đã bù ${Object.values(p.fill).reduce((a, b) => a + b, 0)} lượt` : '',
      ].filter(Boolean);
      return `
      <tr>
        <td><b>${esc(p.title.vi)}</b><br><small>${p.candidates.length} người${p.requireMsnv ? '' : ' · <b>Không cần MSNV</b>'}</small></td>
        <td>${PHASE[ph]}</td><td>${fmtMs(p.openAt)}</td><td>${fmtMs(p.closeAt)}</td>
        <td>${p.maxPicks}</td><td>${p.topN}</td><td>${Math.min(p.barN, p.topN)}</td>
        <td><b>${p.votes}</b>${p.maxBallots ? ` / ${p.maxBallots}` : ''}${notes.length ? `<br><small>${notes.join(' · ')}</small>` : ''}</td>
        <td class="poll-acts">
          <a class="btn btn-small" href="stage.html?p=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">Màn hình chính</a>
          ${ph === 'open'
            ? `<button class="btn btn-ghost btn-small" type="button" data-act="close" data-id="${p.id}">Đóng ngay</button>`
            : `<button class="btn btn-ghost btn-small" type="button" data-act="open" data-id="${p.id}">Mở ngay</button>`}
          <button class="btn btn-ghost btn-small" type="button" data-act="edit" data-id="${p.id}">Sửa</button>
          <button class="btn btn-ghost btn-small" type="button" data-act="adjust" data-id="${p.id}">Sửa phiếu</button>
          <button class="btn btn-ghost btn-small" type="button" data-act="link" data-id="${p.id}">Chép link bình chọn</button>
          <button class="btn btn-ghost btn-small" type="button" data-act="stage-link" data-id="${p.id}">Chép link màn hình</button>
          <button class="btn btn-ghost btn-small" type="button" data-act="csv" data-id="${p.id}">Xuất CSV</button>
          <button class="btn btn-ghost btn-small" type="button" data-act="reset" data-id="${p.id}">Xoá phiếu</button>
          <button class="btn btn-ghost btn-small" type="button" data-act="del" data-id="${p.id}">Xoá cuộc</button>
        </td>
      </tr>`;
    }).join('') : '<tr><td colspan="9">Chưa có cuộc bình chọn nào.</td></tr>';
    $('#poll-table').hidden = false;
  }

  /**
   * Cuộc chưa đóng: theo dõi phiếu realtime và ghi kết quả công khai.
   * Cuộc đã đóng: chỉ đồng bộ lại một lần nếu kết quả công khai lệch số phiếu thật (vd. lúc bầu không có máy admin nào mở).
   */
  function syncTallies(results) {
    const keep = new Set();
    polls.forEach((p, i) => {
      if (phaseOf(p) !== 'closed') {
        keep.add(p.id);
        if (!tallies.has(p.id)) tallies.set(p.id, startTally(p.id, (e) => console.warn('tally', p.id, e)));
      } else if (typeof p.votes === 'number' && (results[i]?.real ?? 0) !== p.votes) {
        syncOnce(p.id).catch((e) => console.warn('sync', p.id, e));
      }
    });
    for (const [id, stop] of tallies) if (!keep.has(id)) { stop(); tallies.delete(id); }
  }

  function stopAll() {
    for (const stop of tallies.values()) stop();
    tallies.clear();
  }

  $('#btn-poll-load').addEventListener('click', () => load().catch((e) => toast(e.message)));

  tbody.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const p = polls.find((x) => x.id === btn.dataset.id);
    try {
      btn.disabled = true;
      const act = btn.dataset.act;
      if (act === 'edit') return openForm(p);
      if (act === 'adjust') return openAdjust(p);
      if (act === 'link') {
        await navigator.clipboard.writeText(voteUrl(p.id));
        return toast('Đã chép link bình chọn (cho điện thoại).');
      }
      if (act === 'stage-link') {
        await navigator.clipboard.writeText(stageUrl(p.id));
        return toast('Đã chép link màn hình chính (ai cũng xem được).');
      }
      if (act === 'open') await openNow(p);
      else if (act === 'close') await closeNow(p);
      else if (act === 'csv') await exportCsv(p);
      else if (act === 'reset') await clearVotes(p, false);
      else if (act === 'del') await clearVotes(p, true);
      await load();
    } catch (err) {
      console.warn(err);
      toast(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  /** Mở ngay: giờ mở = giờ máy chủ, giờ đóng = sau N phút (hỏi admin). */
  async function openNow(p) {
    const left = p.closeAt && p.closeAt > Date.now() ? Math.ceil((p.closeAt - Date.now()) / 60000) : 5;
    const ans = prompt(`Mở cổng "${p.title.vi}" ngay bây giờ, trong bao nhiêu phút?`, String(left));
    if (ans === null) return;
    const m = Number(ans);
    if (!(m > 0 && m <= 24 * 60)) { toast('Số phút không hợp lệ.'); return; }
    await updateDoc(doc(db, 'polls', p.id), { openAt: serverTimestamp(), closeAt: Timestamp.fromMillis(Date.now() + m * 60000) });
    toast(`Đã mở cổng trong ${m} phút.`);
  }

  async function closeNow(p) {
    if (!confirm(`Đóng cổng "${p.title.vi}" ngay? Màn hình chính sẽ chuyển sang bảng vinh danh.`)) return;
    await updateDoc(doc(db, 'polls', p.id), { closeAt: serverTimestamp() });
    toast('Đã đóng cổng bình chọn.');
  }

  async function exportCsv(p) {
    const [snap, res] = await Promise.all([
      getDocs(collection(db, 'polls', p.id, 'votes')),
      getDoc(doc(db, 'polls', p.id, 'media', 'results')),
    ]);
    const fill = res.data()?.fill ?? null;   // chỉ có khi cuộc bật tự bù và đã bù
    const names = new Map(p.candidates.map((c) => [c.id, c.name]));
    const counts = new Map(p.candidates.map((c) => [c.id, 0]));
    const rows = snap.docs.map((d) => {
      const v = d.data();
      for (const id of v.picks ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
      return [d.id, (v.picks ?? []).map((id) => names.get(id) ?? id).join(' | '), v.at?.toDate ? v.at.toDate().toLocaleString('vi-VN') : ''];
    }).sort((a, b) => a[0].localeCompare(b[0], 'vi', { numeric: true }));
    // số hiển thị = phiếu thật + phần admin chỉnh tay (+ phần tự bù nếu có), như trên màn hình chính
    const adjOf = (id, n) => Math.max(0, n + (Number(p.adjust[id]) || 0)) - n;
    const fillOf = (id) => (fill ? Number(fill[id]) || 0 : 0);
    const result = [...counts]
      .map(([id, n]) => [id, n, n + adjOf(id, n) + fillOf(id)])
      .sort((a, b) => b[2] - a[2])
      .map(([id, n, s], i) => [i + 1, names.get(id) ?? id, s, n, adjOf(id, n) || '', ...(fill ? [fillOf(id) || ''] : [])]);
    const slug = p.title.vi.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    downloadCsv(`binh-chon-${slug}-${new Date().toISOString().slice(0, 10)}.csv`,
      [['KẾT QUẢ', p.title.vi, `${snap.size} phiếu thật`, ...(p.maxBallots ? [`tối đa ${p.maxBallots}`] : [])],
        ['Hạng', 'Ứng viên', 'Số phiếu hiển thị', 'Phiếu thật', 'Chỉnh tay', ...(fill ? ['Bù tự động'] : [])], ...result, [],
        [p.requireMsnv ? 'MSNV' : 'MSNV / mã máy', 'Đã chọn', 'Lúc'], ...rows]);
  }

  /** Xoá toàn bộ phiếu + phần chỉnh tay (để chạy thử lại); `all` = xoá luôn cuộc bình chọn và ảnh. */
  async function clearVotes(p, all) {
    const msg = all
      ? `Xoá hẳn cuộc "${p.title.vi}" cùng ${p.votes} phiếu và ảnh? Không khôi phục được.`
      : `Xoá ${p.votes} phiếu (và phần chỉnh tay) của "${p.title.vi}" để bình chọn lại từ đầu? Không khôi phục được.`;
    if (!confirm(msg)) return;
    if (all) { tallies.get(p.id)?.(); tallies.delete(p.id); }
    const [votes, voters] = await Promise.all([
      getDocs(collection(db, 'polls', p.id, 'votes')),
      getDocs(collection(db, 'polls', p.id, 'voters')),
    ]);
    const refs = [...votes.docs, ...voters.docs].map((d) => d.ref);
    if (all) {
      const media = await getDocs(collection(db, 'polls', p.id, 'media'));
      refs.push(...media.docs.map((d) => d.ref), doc(db, 'polls', p.id));
    }
    for (let i = 0; i < refs.length; i += 450) {
      const batch = writeBatch(db);
      refs.slice(i, i + 450).forEach((r) => batch.delete(r));
      await batch.commit();
    }
    if (!all) {
      await updateDoc(doc(db, 'polls', p.id), { adjust: {} });
      await syncOnce(p.id);
    }
    toast(all ? 'Đã xoá cuộc bình chọn.' : 'Đã xoá toàn bộ phiếu.');
    if (all && editing === p.id) closeForm();
    if (adjusting === p.id) closeAdjust();
  }

  /* ── chỉnh tay số phiếu ── */
  // Lưu dạng chênh lệch so với phiếu thật (poll.adjust = { id: +/-n }) → phiếu mới vẫn cộng tiếp khi cổng còn mở.
  const adj = $('#poll-adjust');
  const adjBody = $('#pa-rows');
  let adjusting = null;          // id cuộc đang chỉnh
  let adjReal = {};              // phiếu thật lúc mở bảng chỉnh

  async function openAdjust(p) {
    closeForm();
    const data = await syncOnce(p.id);
    if (!data) { toast('Không tìm thấy cuộc bình chọn này.'); return; }
    adjusting = p.id;
    adjReal = data.real;
    $('#pa-heading').textContent = `Sửa phiếu: ${data.poll.title.vi}`;
    $('#pa-note').textContent = `${data.realBallots} phiếu thật. Nhập số phiếu muốn hiển thị cho từng người; màn hình chính đổi ngay sau khi lưu.`
      + (phaseOf(data.poll) === 'open' ? ' Cổng đang mở: phiếu mới vẫn được cộng tiếp vào số đã chỉnh.' : '')
      + (data.result.fill ? ' Cuộc này đã tự bù phiếu: ô "Hiển thị" là số TRƯỚC khi bù, phần bù được tính lại sau khi lưu.' : '');
    adjBody.innerHTML = data.poll.candidates.map((c, i) => {
      const real = data.real[c.id] ?? 0;
      return `
      <tr style="--c:${colorOf(i)}">
        <td><span class="pa-dot"></span>${esc(c.name)}</td>
        <td>${real}</td>
        <td><input class="pa-input" type="number" min="0" max="100000" step="1" data-id="${esc(c.id)}" data-real="${real}" value="${(data.result.from ?? data.result.counts)[c.id] ?? real}" /></td>
        <td class="pa-diff"></td>
      </tr>`;
    }).join('');
    adjBody.querySelectorAll('.pa-input').forEach(showDiff);
    adj.hidden = false;
    adj.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function closeAdjust() {
    adj.hidden = true;
    adjusting = null;
    adjReal = {};
  }

  function showDiff(input) {
    const d = Math.floor(Number(input.value)) - Number(input.dataset.real);
    const cell = input.closest('tr').querySelector('.pa-diff');
    cell.textContent = Number.isFinite(d) && d ? (d > 0 ? `+${d}` : String(d)) : '';
    cell.classList.toggle('is-minus', d < 0);
  }

  adjBody.addEventListener('input', (e) => { if (e.target.matches('.pa-input')) showDiff(e.target); });
  $('#pa-cancel').addEventListener('click', closeAdjust);

  async function saveAdjust(reset) {
    const pid = adjusting;
    if (!pid) return;
    const adjust = {};
    if (!reset) {
      for (const input of adjBody.querySelectorAll('.pa-input')) {
        const n = Math.floor(Number(input.value));
        if (!(n >= 0)) { toast('Số phiếu phải là số nguyên ≥ 0.'); input.focus(); return; }
        const d = n - (adjReal[input.dataset.id] ?? 0);
        if (d) adjust[input.dataset.id] = d;
      }
    } else if (!confirm('Bỏ mọi chỉnh tay, hiện lại đúng số phiếu thật?')) return;
    await updateDoc(doc(db, 'polls', pid), { adjust });
    await syncOnce(pid);
    toast(reset ? 'Đã về số phiếu thật.' : 'Đã lưu số phiếu. Màn hình chính đã cập nhật.');
    closeAdjust();
    await load();
  }

  adj.addEventListener('submit', (e) => {
    e.preventDefault();
    const btn = e.submitter;
    if (btn) btn.disabled = true;
    saveAdjust(false).catch((err) => toast('Lưu thất bại: ' + err.message)).finally(() => { if (btn) btn.disabled = false; });
  });
  $('#pa-reset').addEventListener('click', () => saveAdjust(true).catch((err) => toast('Lưu thất bại: ' + err.message)));

  /* ── form tạo / sửa ── */
  const form = $('#poll-form');
  const list = $('#pf-cands');
  const toInput = (ms) => {
    if (!ms) return '';
    const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 16);
  };
  const newId = () => `c${Math.random().toString(36).slice(2, 8)}`;

  async function openForm(p = null) {
    closeAdjust();
    editing = p?.id ?? null;
    $('#pf-heading').textContent = p ? `Sửa: ${p.title.vi}` : 'Tạo cuộc bình chọn';
    $('#pf-title-vi').value = p?.title.vi ?? '';
    $('#pf-title-en').value = p?.title.en ?? '';
    $('#pf-max').value = p?.maxPicks ?? 1;
    $('#pf-top').value = p?.topN ?? 3;
    $('#pf-bars').value = p ? Math.min(p.barN, p.topN) : 3;
    $('#pf-open').value = toInput(p?.openAt);
    $('#pf-close').value = toInput(p?.closeAt);
    $('#pf-msnv').checked = p ? p.requireMsnv : true;
    $('#pf-maxballots').value = p?.maxBallots || '';
    $('#pf-autofill').checked = Boolean(p?.autoFill);   // tuỳ chọn, mặc định tắt
    syncAutoFill();
    $('#pf-theme-from').innerHTML = '<option value="">— Chép nền từ cuộc khác —</option>'
      + polls.filter((x) => x.id !== p?.id).map((x) => `<option value="${esc(x.id)}">${esc(x.title.vi)}</option>`).join('');
    let imgs = {};
    theme = { ...EMPTY_THEME };
    themeDirty = false;
    if (p) [imgs, theme] = await Promise.all([getImages(p.id), getTheme(p.id).catch(() => ({ ...EMPTY_THEME }))]);
    renderTheme();
    cands = p ? p.candidates.map((c) => ({ id: c.id, name: c.name, img: imgs[c.id] ?? '' })) : [{ id: newId(), name: '', img: '' }, { id: newId(), name: '', img: '' }];
    renderCands();
    form.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function closeForm() {
    form.hidden = true;
    editing = null;
    cands = [];
    theme = { ...EMPTY_THEME };
    themeDirty = false;
  }

  /* ── trần tổng số phiếu + tự bù (tuỳ chọn) ── */
  // Tự bù chỉ bật được khi có trần; xoá trần thì tự bỏ chọn → cuộc chạy như bình thường.
  function syncAutoFill() {
    const has = Math.floor(Number($('#pf-maxballots').value)) >= 1;
    const box = $('#pf-autofill');
    box.disabled = !has;
    if (!has) box.checked = false;
  }
  $('#pf-maxballots').addEventListener('input', syncAutoFill);
  $('#pf-count-emp').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const n = (await getCountFromServer(collection(db, 'employees'))).data().count;
      if (!n) { toast('Danh sách nhân viên đang trống.'); return; }
      $('#pf-maxballots').value = String(n);
      syncAutoFill();
      toast(`Đã điền ${n} (số nhân viên trong danh sách).`);
    } catch (err) {
      toast('Không đếm được nhân viên: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  /* ── nền màn hình chính (media/theme) ── */
  let theme = { ...EMPTY_THEME };
  let themeDirty = false;      // chỉ ghi media/theme khi có thay đổi (ảnh nền có thể gần 1 MiB)

  function renderTheme() {
    const img = $('#pf-kv-img');
    img.hidden = !theme.bg;
    if (theme.bg) img.src = theme.bg; else img.removeAttribute('src');
    $('#pf-kv-empty').hidden = Boolean(theme.bg);
    $('#pf-kv-del').disabled = !theme.bg;
    $('#pf-kv-fit').value = theme.fit;
    $('#pf-kv-dim').value = String(theme.dim);
    $('#pf-kv-dim-val').textContent = `${Math.round(theme.dim * 100)}%`;
    $('#pf-css').value = theme.css;
  }

  $('#pf-kv').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      theme.bg = await shrinkTo(file, { side: KV_SIDE, square: false, maxChars: KV_MAX_CHARS });
      themeDirty = true;
      renderTheme();
    } catch (err) {
      console.warn(err);
      toast(err.message === 'too-big' ? 'Ảnh nền quá nặng, thử ảnh khác (JPG, ít chi tiết hơn).' : 'Không đọc được ảnh này. Thử ảnh JPG/PNG khác.');
    }
  });
  $('#pf-kv-del').addEventListener('click', () => { theme.bg = ''; themeDirty = true; renderTheme(); });
  $('#pf-kv-fit').addEventListener('change', (e) => { theme.fit = e.target.value === 'contain' ? 'contain' : 'cover'; themeDirty = true; });
  $('#pf-kv-dim').addEventListener('input', (e) => {
    theme.dim = Math.min(0.8, Math.max(0, Number(e.target.value) || 0));
    themeDirty = true;
    $('#pf-kv-dim-val').textContent = `${Math.round(theme.dim * 100)}%`;
  });
  $('#pf-css').addEventListener('input', (e) => { theme.css = e.target.value; themeDirty = true; });
  $('#pf-theme-copy').addEventListener('click', async (e) => {
    const from = $('#pf-theme-from').value;
    if (!from) { toast('Chọn cuộc muốn chép nền.'); return; }
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const th = await getTheme(from);
      if (!th.bg && !th.css) { toast('Cuộc đó chưa có nền / CSS.'); return; }
      theme = { ...th };
      themeDirty = true;
      renderTheme();
      toast('Đã chép nền. Bấm Lưu để áp dụng.');
    } catch (err) {
      toast('Không chép được: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  function renderCands() {
    list.innerHTML = cands.map((c, i) => `
      <li data-i="${i}" style="--c:${colorOf(i)}">
        <label class="pc-img" title="Chọn ảnh">
          ${c.img ? `<img src="${c.img}" alt="" />` : '<span>+ Ảnh</span>'}
          <input type="file" accept="image/*" data-i="${i}" />
        </label>
        <input class="pc-name" data-i="${i}" value="${esc(c.name)}" maxlength="40" placeholder="Tên / nickname" required />
        <span class="pc-tools">
          <button class="btn btn-ghost btn-small" type="button" data-move="-1" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Lên">↑</button>
          <button class="btn btn-ghost btn-small" type="button" data-move="1" data-i="${i}" ${i === cands.length - 1 ? 'disabled' : ''} aria-label="Xuống">↓</button>
          <button class="btn btn-ghost btn-small" type="button" data-del="${i}" aria-label="Xoá">✕</button>
        </span>
      </li>`).join('');
    $('#pf-count').textContent = `${cands.length} người`;
  }

  list.addEventListener('input', (e) => {
    if (e.target.matches('.pc-name')) cands[e.target.dataset.i].name = e.target.value;
  });
  list.addEventListener('change', async (e) => {
    if (!e.target.matches('input[type=file]')) return;
    const file = e.target.files[0];
    if (!file) return;
    try {
      cands[e.target.dataset.i].img = await shrink(file);
      renderCands();
    } catch (err) {
      console.warn(err);
      toast('Không đọc được ảnh này. Thử ảnh JPG/PNG khác.');
    }
  });
  list.addEventListener('click', (e) => {
    const mv = e.target.closest('[data-move]');
    const del = e.target.closest('[data-del]');
    if (mv) {
      const i = Number(mv.dataset.i);
      const j = i + Number(mv.dataset.move);
      [cands[i], cands[j]] = [cands[j], cands[i]];
      renderCands();
    } else if (del) {
      cands.splice(Number(del.dataset.del), 1);
      renderCands();
    }
  });

  $('#btn-poll-new').addEventListener('click', () => openForm().catch((e) => toast(e.message)));
  $('#pf-add').addEventListener('click', () => {
    cands.push({ id: newId(), name: '', img: '' });
    renderCands();
    list.querySelector('li:last-child .pc-name')?.focus();
  });
  $('#pf-cancel').addEventListener('click', closeForm);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter;
    const vi = $('#pf-title-vi').value.trim();
    const en = $('#pf-title-en').value.trim();
    const maxPicks = Math.floor(Number($('#pf-max').value));
    const topN = Math.floor(Number($('#pf-top').value));
    const barN = Math.floor(Number($('#pf-bars').value));
    const openAt = $('#pf-open').value ? new Date($('#pf-open').value).getTime() : null;
    const closeAt = $('#pf-close').value ? new Date($('#pf-close').value).getTime() : null;
    const clean = cands.map((c) => ({ ...c, name: c.name.trim() }));

    if (!vi) return toast('Nhập tên cuộc bình chọn.');
    if (!clean.length) return toast('Cần ít nhất 1 người.');
    if (clean.some((c) => !c.name)) return toast('Còn người chưa có tên / nickname.');
    if (!(maxPicks >= 1 && maxPicks <= clean.length)) return toast(`Số người được chọn phải từ 1 đến ${clean.length}.`);
    if (!(topN >= 1 && topN <= clean.length)) return toast(`Top N phải từ 1 đến ${clean.length}.`);
    if (!(barN >= 1 && barN <= topN)) return toast(`"Trên bục" phải từ 1 đến ${topN} (không vượt Top N).`);
    if ((openAt === null) !== (closeAt === null)) return toast('Nhập đủ cả giờ mở và giờ đóng (hoặc để trống cả hai).');
    if (openAt !== null && closeAt <= openAt) return toast('Giờ đóng phải sau giờ mở.');
    const capText = $('#pf-maxballots').value.trim();
    const maxBallots = capText ? Math.floor(Number(capText)) : 0;
    if (capText && !(maxBallots >= 1)) return toast('Tổng số phiếu tối đa phải là số nguyên ≥ 1 (hoặc để trống).');
    const autoFill = maxBallots > 0 && $('#pf-autofill').checked;
    if (autoFill && openAt !== null && closeAt - openAt <= LOCK_MS * 2) return toast('Bật tự bù thì cổng phải mở lâu hơn 10 giây.');
    if (theme.css.length > CSS_MAX_CHARS) return toast(`CSS tuỳ chỉnh tối đa ${CSS_MAX_CHARS} ký tự.`);

    const old = editing ? polls.find((p) => p.id === editing) : null;
    if (old?.votes > 0) {
      const gone = old.candidates.filter((c) => !clean.some((x) => x.id === c.id));
      if (gone.length && !confirm(`Cuộc này đã có ${old.votes} phiếu. Xoá ${gone.map((c) => c.name).join(', ')} sẽ làm mất phiếu của họ trên màn hình. Tiếp tục?`)) return;
    }

    if (btn) btn.disabled = true;
    try {
      const ref = editing ? doc(db, 'polls', editing) : doc(collection(db, 'polls'));
      const batch = writeBatch(db);
      batch.set(ref, {
        title: { vi, en: en || vi },
        candidates: clean.map(({ id, name }) => ({ id, name })),
        ids: clean.map((c) => c.id),
        maxPicks,
        topN,
        barN,
        requireMsnv: $('#pf-msnv').checked,
        maxBallots,
        autoFill,
        openAt: openAt === null ? null : Timestamp.fromMillis(openAt),
        closeAt: closeAt === null ? null : Timestamp.fromMillis(closeAt),
        ...(editing ? {} : { createdAt: serverTimestamp() }),
      }, { merge: true });
      // ảnh: chia thành nhiều doc, xoá doc ảnh cũ thừa (khi bớt người / bớt ảnh)
      const chunks = chunkImages(clean.filter((c) => c.img));
      const names = chunks.map((_, i) => (i ? `images-${i}` : 'images'));
      chunks.forEach((imgs, i) => batch.set(doc(db, 'polls', ref.id, 'media', names[i]), { imgs }));
      if (editing) {
        const media = await getDocs(collection(db, 'polls', ref.id, 'media'));
        media.docs.filter((d) => d.id.startsWith('images') && !names.includes(d.id)).forEach((d) => batch.delete(d.ref));
      }
      // nền màn hình chính: chỉ ghi khi có đổi (doc riêng, màn hình chính đổi nền ngay)
      if (themeDirty) {
        const th = doc(db, 'polls', ref.id, 'media', 'theme');
        if (theme.bg || theme.css.trim() || theme.dim) batch.set(th, { bg: theme.bg, css: theme.css, dim: theme.dim, fit: theme.fit });
        else batch.delete(th);
      }
      await batch.commit();
      await syncOnce(ref.id).catch((err) => console.warn('sync', err));
      toast(editing ? 'Đã lưu thay đổi.' : 'Đã tạo cuộc bình chọn.');
      closeForm();
      await load();
    } catch (err) {
      console.warn(err);
      toast('Lưu thất bại: ' + err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  return { load, stopAll };
}

/** Chia ảnh thành các nhóm, mỗi nhóm ≤ CHUNK_CHARS (luôn có ít nhất 1 nhóm để ghi đè doc images cũ). */
function chunkImages(list) {
  const out = [{}];
  let size = 0;
  for (const c of list) {
    if (size + c.img.length > CHUNK_CHARS && size > 0) { out.push({}); size = 0; }
    out[out.length - 1][c.id] = c.img;
    size += c.img.length;
  }
  return out;
}

/** Ảnh ứng viên: cắt vuông ở giữa, IMG_SIDE px. */
const shrink = (file) => shrinkTo(file, { side: IMG_SIDE, square: true, maxChars: IMG_MAX_CHARS });

/**
 * Thu ảnh về JPEG: `square` = cắt vuông ở giữa cạnh `side`, không thì giữ tỉ lệ, cạnh dài ≤ `side`.
 * Giảm chất lượng (rồi kích thước) tới khi dataURL ≤ maxChars; vẫn quá thì báo lỗi 'too-big'.
 */
async function shrinkTo(file, { side, square, maxChars }) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = url;
    });
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const s = Math.min(iw, ih);
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d');
    for (const scale of [1, 0.8, 0.64]) {
      if (square) {
        cv.width = cv.height = Math.round(side * scale);
      } else {
        const k = Math.min(1, (side * scale) / Math.max(iw, ih));
        cv.width = Math.round(iw * k);
        cv.height = Math.round(ih * k);
      }
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, cv.width, cv.height);
      if (square) ctx.drawImage(img, (iw - s) / 2, (ih - s) / 2, s, s, 0, 0, cv.width, cv.height);
      else ctx.drawImage(img, 0, 0, cv.width, cv.height);
      for (const q of [0.82, 0.72, 0.6, 0.5]) {
        const out = cv.toDataURL('image/jpeg', q);
        if (out.length <= maxChars) return out;
      }
      if (square) return cv.toDataURL('image/jpeg', 0.5);   // ảnh ứng viên: như trước, chấp nhận chất lượng thấp nhất
    }
    throw new Error('too-big');
  } finally {
    URL.revokeObjectURL(url);
  }
}
