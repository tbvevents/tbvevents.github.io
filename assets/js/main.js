// Year End Party 2026 · Terumo BCT Việt Nam — "TURN UP THE COLORS · Góp Sắc Thành Xuân".
// File này chỉ lo nội dung + giao diện và KHÔNG import three.js, để máy cũ (không có import map,
// không chạy được WebGL2) vẫn xem được đầy đủ trang. Cảnh 3D nằm ở scene.js, chỉ tải khi máy đủ sức.
import { EVENT, AGENDA } from './config.js';
import { L, t, getLang, onLangChange } from './i18n.js';
import { RAINBOW } from './world/palette.js';
import { recoverStale, markFresh } from './fresh.js';

const { gsap, ScrollTrigger } = window;
gsap.registerPlugin(ScrollTrigger);

const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = matchMedia('(max-width: 820px)').matches;

fillContent();
setupUI();
boot3D();

/**
 * Mức hiển thị do script nhỏ trong <head> của index.html chọn:
 * html.lite = không 3D (nền tĩnh) · html.tier-low = 3D rút gọn · còn lại = 3D đầy đủ.
 */
function boot3D() {
  if (root.classList.contains('lite')) return showStatic();
  const fontsReady = Promise.race([
    Promise.all(['italic 900 40px "Montserrat"', '800 40px "Be Vietnam Pro"'].map((f) => document.fonts.load(f, 'ĐẠÊ'))),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  fontsReady
    .then(() => import('./scene.js'))
    .then((m) => m.start({ reduceMotion, isMobile, low: root.classList.contains('tier-low'), onFirstFrame: () => { hideLoader(); playIntroText(); markFresh(); } }))
    .catch(async (err) => {
      // vừa deploy mà máy còn file cũ trong cache → làm mới và tải lại 1 lần (xem fresh.js)
      if (await recoverStale(err)) return;
      console.warn('[YEP] Không chạy được 3D, chuyển sang nền tĩnh.', err);
      showStatic();
    });
}

/** Nền tĩnh (ảnh KV hoặc tia màu CSS) cho máy cũ / máy yếu. */
function showStatic() {
  root.classList.add('lite');
  document.body.classList.add('no-webgl');
  hideLoader();
  playIntroText();
}

/* ═══════════════════════════════ UI ═══════════════════════════════ */
function hideLoader() {
  gsap.to('#loader', { autoAlpha: 0, duration: 0.8, delay: 0.2, onComplete: () => document.getElementById('loader')?.remove() });
}

function playIntroText() {
  gsap.from('.hero [data-anim]', { y: 40, autoAlpha: 0, duration: 1.1, stagger: 0.12, ease: 'power3.out', delay: 0.3 });
  gsap.from('.hero-title .char', { yPercent: 110, rotate: 8, autoAlpha: 0, duration: 1, stagger: 0.035, ease: 'back.out(1.6)', delay: 0.5 });
}

/** Chữ lấy từ config.js (theo ngôn ngữ hiện tại). Gọi lại mỗi khi đổi ngôn ngữ. Danh sách chương trình chỉ cập nhật chữ, không dựng lại thẻ, để giữ hiệu ứng cuộn. */
function bindContent() {
  document.querySelectorAll('[data-bind]').forEach((el) => (el.textContent = L(EVENT[el.dataset.bind]) ?? ''));

  const list = document.getElementById('agenda-list');
  if (list.children.length !== AGENDA.length) {
    list.innerHTML = AGENDA.map((a) => `<li data-anim data-tone="${a.tone || 'blue'}"><time></time><div><h3><small></small><span></span></h3><p></p></div></li>`).join('');
  }
  AGENDA.forEach((a, i) => {
    const li = list.children[i];
    li.querySelector('time').textContent = a.time;
    li.querySelector('h3 small').textContent = a.chapter ? L(a.chapter) : '';
    li.querySelector('h3 span').textContent = L(a.title);
    li.querySelector('p').textContent = L(a.desc);
  });

  if (!EVENT.rsvpUrl) document.querySelectorAll('[data-rsvp]').forEach((a) => { a.title = t('register.soon'); });

  const ics = document.getElementById('add-calendar');
  if (ics) ics.href = icsLink();
}

function fillContent() {
  bindContent();
  onLangChange(bindContent);

  document.querySelectorAll('[data-rsvp]').forEach((a) => {
    if (EVENT.rsvpUrl) {
      a.href = EVENT.rsvpUrl;
      a.target = '_blank';
      a.rel = 'noopener';
    } else {
      a.removeAttribute('href');
      a.classList.add('is-disabled');
      a.setAttribute('aria-disabled', 'true');
    }
  });

  if (EVENT.splineScene) {
    const s = document.createElement('script');
    s.type = 'module';
    s.src = 'https://unpkg.com/@splinetool/viewer@2.0.64/build/spline-viewer.js';
    document.head.appendChild(s);
    const slot = document.getElementById('spline-slot');
    slot.innerHTML = `<spline-viewer url="${EVENT.splineScene}" loading-anim-type="spinner-small-light"></spline-viewer>`;
    slot.hidden = false;
  }

  // tách tiêu đề hero thành từng ký tự cho hiệu ứng GSAP; dòng cầu vồng tô mỗi ký tự một sắc
  let n = 0;
  document.querySelectorAll('.hero-title .line').forEach((line) => {
    const rainbow = line.classList.contains('line-rainbow');
    line.innerHTML = line.textContent.normalize('NFC').trim().split(/\s+/)
      .map((word) => `<span class="word">${[...word].map((ch) => `<span class="char"${rainbow ? ` style="color:${RAINBOW[n++ % RAINBOW.length]}"` : ''}>${ch}</span>`).join('')}</span>`)
      .join(' ');
  });

  startCountdown();
}

function icsLink() {
  const start = new Date(EVENT.partyDate);
  const end = new Date(start.getTime() + 4 * 3600 * 1000); // 16:30–20:30
  const fmt = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const body = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//Terumo BCT Viet Nam//YEP 2026//${getLang().toUpperCase()}`, 'BEGIN:VEVENT',
    `UID:yep2026-${fmt(start)}@tbvevents.github.io`, `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`, `DTEND:${fmt(end)}`,
    `SUMMARY:${EVENT.name} · ${L(EVENT.company)}`, `LOCATION:${L(EVENT.venue)} - ${L(EVENT.address)}`,
    `DESCRIPTION:${L(EVENT.theme)}. ${t('ics.dress')}: ${L(EVENT.dressCode)}`, 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(body);
}

function startCountdown() {
  const party = new Date(EVENT.partyDate).getTime();
  const els = Object.fromEntries(['d', 'h', 'm', 's'].map((k) => [k, document.querySelector(`[data-cd="${k}"]`)]));
  const tick = () => {
    const now = Date.now();
    const left = Math.max(0, party - now);
    const pad = (n) => String(n).padStart(2, '0');
    els.d.textContent = pad(Math.floor(left / 864e5));
    els.h.textContent = pad(Math.floor(left / 36e5) % 24);
    els.m.textContent = pad(Math.floor(left / 6e4) % 60);
    els.s.textContent = pad(Math.floor(left / 1e3) % 60);
    if (left === 0) document.querySelector('.countdown')?.classList.add('is-live');
  };
  tick();
  setInterval(tick, 1000);
}

function setupUI() {
  const sections = [...document.querySelectorAll('[data-step]')];
  const dots = [...document.querySelectorAll('.journey-nav button')];

  dots.forEach((d) => d.addEventListener('click', () => {
    sections[+d.dataset.go].scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  }));
  document.querySelectorAll('[data-scroll-to]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    document.querySelector(a.dataset.scrollTo).scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
  }));

  sections.forEach((sec, i) => {
    ScrollTrigger.create({
      trigger: sec,
      start: 'top center',
      end: 'bottom center',
      onToggle: (self) => self.isActive && dots.forEach((d, k) => d.classList.toggle('is-active', k === i)),
    });
    if (i === 0) return;
    gsap.from(sec.querySelectorAll('[data-anim]'), {
      y: 50,
      autoAlpha: 0,
      duration: 0.9,
      stagger: 0.08,
      ease: 'power3.out',
      scrollTrigger: { trigger: sec, start: 'top 72%', toggleActions: 'play none none reverse' },
    });
    const word = sec.querySelector('.wish');
    if (word) gsap.fromTo(word, { yPercent: 30, rotate: -8 }, { yPercent: -30, rotate: 4, ease: 'none', scrollTrigger: { trigger: sec, scrub: true } });
  });

  gsap.to('.scroll-hint', { autoAlpha: 0, scrollTrigger: { start: 10, end: 200, scrub: true } });
  gsap.to('.progress-bar', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
}
