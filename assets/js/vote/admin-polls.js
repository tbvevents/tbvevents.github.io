// Admin · Bình chọn: tạo / sửa cuộc bình chọn (≤ 10 người, ảnh + tên), đặt giờ mở/đóng, mở/đóng ngay,
// mở màn hình chính, chép link, xuất CSV, xoá phiếu. Quyền admin do firestore.rules kiểm tra.
import {
  doc, getDoc, getDocs, writeBatch, updateDoc, collection, query, orderBy, serverTimestamp, Timestamp, getCountFromServer,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { db } from '../firebase.js';
import { normPoll, phaseOf, voteUrl, colorOf } from './api.js';

const MAX_CANDS = 10;
const IMG_SIDE = 360;          // ảnh vuông 360px: đủ nét cho màn hình lớn, ~30–60KB
const IMG_MAX_CHARS = 80000;   // ~60KB mỗi ảnh → 10 ảnh vẫn dưới giới hạn 1 MiB của một document
const PHASE = { draft: 'Chưa lên lịch', waiting: 'Chờ mở', open: '🔴 Đang mở', closed: 'Đã đóng' };

const $ = (s) => document.querySelector(s);

export function initPolls({ toast, esc, downloadCsv }) {
  let polls = [];
  let editing = null;            // id cuộc đang sửa (null = tạo mới)
  let cands = [];                // [{ id, name, img }]
  const tbody = $('#poll-table tbody');
  const fmtMs = (ms) => (ms ? new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');

  /* ── danh sách ── */
  async function load() {
    const snap = await getDocs(query(collection(db, 'polls'), orderBy('createdAt', 'desc')));
    polls = snap.docs.map((d) => normPoll(d.id, d.data()));
    const counts = await Promise.all(polls.map((p) => getCountFromServer(collection(db, 'polls', p.id, 'votes')).then((c) => c.data().count).catch(() => '?')));
    polls.forEach((p, i) => { p.votes = counts[i]; });
    tbody.innerHTML = polls.length ? polls.map((p) => {
      const ph = phaseOf(p);
      return `
      <tr>
        <td><b>${esc(p.title.vi)}</b><br><small>${p.candidates.length} người</small></td>
        <td>${PHASE[ph]}</td><td>${fmtMs(p.openAt)}</td><td>${fmtMs(p.closeAt)}</td>
        <td>${p.maxPicks}</td><td>${p.topN}</td><td><b>${p.votes}</b></td>
        <td class="poll-acts">
          <a class="btn btn-small" href="stage.html?p=${encodeURIComponent(p.id)}" target="_blank" rel="noopener">Màn hình chính</a>
          ${ph === 'open'
            ? `<button class="btn btn-ghost btn-small" type="button" data-act="close" data-id="${p.id}">Đóng ngay</button>`
            : `<button class="btn btn-ghost btn-small" type="button" data-act="open" data-id="${p.id}">Mở ngay</button>`}
          <button class="btn btn-ghost btn-small" type="button" data-act="edit" data-id="${p.id}">Sửa</button>
          <button class="btn btn-ghost btn-small" type="button" data-act="link" data-id="${p.id}">Chép link</button>
          <button class="btn btn-ghost btn-small" type="button" data-act="csv" data-id="${p.id}">Xuất CSV</button>
          <button class="btn btn-ghost btn-small" type="button" data-act="reset" data-id="${p.id}">Xoá phiếu</button>
          <button class="btn btn-ghost btn-small" type="button" data-act="del" data-id="${p.id}">Xoá cuộc</button>
        </td>
      </tr>`;
    }).join('') : '<tr><td colspan="8">Chưa có cuộc bình chọn nào.</td></tr>';
    $('#poll-table').hidden = false;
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
      if (act === 'link') {
        await navigator.clipboard.writeText(voteUrl(p.id));
        return toast('Đã chép link bình chọn.');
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
    const snap = await getDocs(collection(db, 'polls', p.id, 'votes'));
    const names = new Map(p.candidates.map((c) => [c.id, c.name]));
    const counts = new Map(p.candidates.map((c) => [c.id, 0]));
    const rows = snap.docs.map((d) => {
      const v = d.data();
      for (const id of v.picks ?? []) counts.set(id, (counts.get(id) ?? 0) + 1);
      return [d.id, (v.picks ?? []).map((id) => names.get(id) ?? id).join(' | '), v.at?.toDate ? v.at.toDate().toLocaleString('vi-VN') : ''];
    }).sort((a, b) => a[0].localeCompare(b[0], 'vi', { numeric: true }));
    const result = [...counts].sort((a, b) => b[1] - a[1]).map(([id, n], i) => [i + 1, names.get(id) ?? id, n]);
    const slug = p.title.vi.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    downloadCsv(`binh-chon-${slug}-${new Date().toISOString().slice(0, 10)}.csv`,
      [['KẾT QUẢ', p.title.vi, `${snap.size} phiếu`], ['Hạng', 'Ứng viên', 'Số phiếu'], ...result, [], ['MSNV', 'Đã chọn', 'Lúc'], ...rows]);
  }

  /** Xoá toàn bộ phiếu (để chạy thử lại); `all` = xoá luôn cuộc bình chọn và ảnh. */
  async function clearVotes(p, all) {
    const msg = all
      ? `Xoá hẳn cuộc "${p.title.vi}" cùng ${p.votes} phiếu và ảnh? Không khôi phục được.`
      : `Xoá ${p.votes} phiếu của "${p.title.vi}" để bình chọn lại từ đầu? Không khôi phục được.`;
    if (!confirm(msg)) return;
    const [votes, voters] = await Promise.all([
      getDocs(collection(db, 'polls', p.id, 'votes')),
      getDocs(collection(db, 'polls', p.id, 'voters')),
    ]);
    const refs = [...votes.docs, ...voters.docs].map((d) => d.ref);
    if (all) refs.push(doc(db, 'polls', p.id, 'media', 'images'), doc(db, 'polls', p.id));
    for (let i = 0; i < refs.length; i += 450) {
      const batch = writeBatch(db);
      refs.slice(i, i + 450).forEach((r) => batch.delete(r));
      await batch.commit();
    }
    toast(all ? 'Đã xoá cuộc bình chọn.' : 'Đã xoá toàn bộ phiếu.');
    if (all && editing === p.id) closeForm();
  }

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
    editing = p?.id ?? null;
    $('#pf-heading').textContent = p ? `Sửa: ${p.title.vi}` : 'Tạo cuộc bình chọn';
    $('#pf-title-vi').value = p?.title.vi ?? '';
    $('#pf-title-en').value = p?.title.en ?? '';
    $('#pf-max').value = p?.maxPicks ?? 1;
    $('#pf-top').value = p?.topN ?? 3;
    $('#pf-open').value = toInput(p?.openAt);
    $('#pf-close').value = toInput(p?.closeAt);
    let imgs = {};
    if (p) imgs = (await getDoc(doc(db, 'polls', p.id, 'media', 'images'))).data()?.imgs ?? {};
    cands = p ? p.candidates.map((c) => ({ id: c.id, name: c.name, img: imgs[c.id] ?? '' })) : [{ id: newId(), name: '', img: '' }, { id: newId(), name: '', img: '' }];
    renderCands();
    form.hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function closeForm() {
    form.hidden = true;
    editing = null;
    cands = [];
  }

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
    $('#pf-add').disabled = cands.length >= MAX_CANDS;
    $('#pf-count').textContent = `${cands.length} / ${MAX_CANDS} người`;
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
    if (cands.length >= MAX_CANDS) return;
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
    const openAt = $('#pf-open').value ? new Date($('#pf-open').value).getTime() : null;
    const closeAt = $('#pf-close').value ? new Date($('#pf-close').value).getTime() : null;
    const clean = cands.map((c) => ({ ...c, name: c.name.trim() }));

    if (!vi) return toast('Nhập tên cuộc bình chọn.');
    if (!clean.length) return toast('Cần ít nhất 1 người.');
    if (clean.some((c) => !c.name)) return toast('Còn người chưa có tên / nickname.');
    if (!(maxPicks >= 1 && maxPicks <= clean.length)) return toast(`Số người được chọn phải từ 1 đến ${clean.length}.`);
    if (!(topN >= 1 && topN <= clean.length)) return toast(`Top N phải từ 1 đến ${clean.length}.`);
    if ((openAt === null) !== (closeAt === null)) return toast('Nhập đủ cả giờ mở và giờ đóng (hoặc để trống cả hai).');
    if (openAt !== null && closeAt <= openAt) return toast('Giờ đóng phải sau giờ mở.');
    const size = clean.reduce((s, c) => s + c.img.length, 0);
    if (size > 950000) return toast('Tổng dung lượng ảnh quá lớn. Thử ảnh khác hoặc bớt người.');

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
        openAt: openAt === null ? null : Timestamp.fromMillis(openAt),
        closeAt: closeAt === null ? null : Timestamp.fromMillis(closeAt),
        ...(editing ? {} : { createdAt: serverTimestamp() }),
      }, { merge: true });
      batch.set(doc(db, 'polls', ref.id, 'media', 'images'), { imgs: Object.fromEntries(clean.filter((c) => c.img).map((c) => [c.id, c.img])) });
      await batch.commit();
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
}

/** Cắt ảnh vuông ở giữa, thu về IMG_SIDE px, JPEG; giảm chất lượng tới khi đủ nhỏ. */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = url;
    });
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const cv = document.createElement('canvas');
    cv.width = cv.height = IMG_SIDE;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, IMG_SIDE, IMG_SIDE);
    ctx.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, IMG_SIDE, IMG_SIDE);
    let out = '';
    for (const q of [0.82, 0.72, 0.6, 0.5]) {
      out = cv.toDataURL('image/jpeg', q);
      if (out.length <= IMG_MAX_CHARS) break;
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
