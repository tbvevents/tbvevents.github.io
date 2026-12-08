// Cảnh 3D cuộn theo trang: hành trình 4 chương "TURN UP THE COLORS".
// main.js chỉ tải file này (import động) khi máy đủ sức chạy 3D; lỗi ở đây thì trang tự chuyển sang nền tĩnh.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import * as Chapter from './world/chapters.js';
import { FOG_COLOR, createSky, createGround, createHorizonHaze, Petals, SkyLanterns, createJourneyPath } from './world/decor.js';
import { Fireworks } from './world/fireworks.js';
import { setCharacterDetail, CHAR_CAM } from './world/characters.js';
import { loadChibi } from './world/chibi.js';
import { setPlantDetail, tickPlants } from './world/plants.js';
import { PathWalkers } from './world/walkers.js';
import { initSkyTap } from './sky-tap.js';
import { toon, rand } from './world/toon.js';
import { FIVE } from './world/palette.js';

const { gsap, ScrollTrigger } = window;

/**
 * Mỗi <section data-step> một điểm dừng. `shift` đẩy chủ thể 3D sang ngang để chừa chỗ cho card chữ:
 * +1 đẩy chủ thể sang trái (card bên phải), -1 sang phải.
 */
const STOPS = [
  { build: Chapter.buildHero, at: [0, 0, 18], cam: [0, 5, 37], look: [0, 6.2, 14], shift: -0.55 },
  { build: Chapter.buildBanSac, at: [-16, 0, -34], cam: [-2, 9, -12], look: [-16, 3.5, -36], shift: 0.5 },
  { build: Chapter.buildHoaSac, at: [14, 0, -84], cam: [1, 9, -61], look: [14, 4, -86], shift: -0.5 },
  { build: Chapter.buildToaSac, at: [12, 0, -132], cam: [5, 8, -107], look: [12, 5, -134], shift: 0.5 },
  { build: Chapter.buildSacXuan, at: [-10, 0, -178], cam: [3, 7.5, -157], look: [-10, 4, -180], shift: -0.5 },
  // chương trình: cổng chào + booth check-in
  { build: Chapter.buildWelcome, at: [-14, 0, -228], cam: [3, 9, -200], look: [-14, 4.5, -230], shift: 0.5 },
  // mini game: cổng chào nhìn chéo từ trên cao, pháo hoa dày hơn
  { build: null, at: [-14, 0, -228], cam: [26, 20, -206], look: [-14, 6, -232], shift: -0.5 },
  // kết: nhìn từ trên cao toàn bộ con đường cầu vồng
  { build: null, at: [0, 0, -105], cam: [160, 115, -105], look: [0, -10, -105], shift: 0 },
];

/**
 * @param {object} o
 * @param {boolean} o.reduceMotion
 * @param {boolean} o.isMobile
 * @param {boolean} o.low  máy yếu: bỏ bloom/MSAA, pixel ratio 1, ít hạt hơn
 * @param {() => void} o.onFirstFrame  gọi khi khung hình đầu tiên đã vẽ (ẩn loader, chạy chữ)
 */
export async function start(o) {
  // tải nhân vật chibi (GLB) trước khi dựng các chương; lỗi thì dùng người dựng bằng code
  await loadChibi({ low: o.low }).catch((err) => console.warn('[YEP] Không tải được nhân vật GLB, dùng bản dựng bằng code.', err));
  run(o);
}

function run({ reduceMotion, isMobile, low, onFirstFrame }) {
  const canvas = document.getElementById('webgl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: low ? 'default' : 'high-performance' });
  renderer.setPixelRatio(low ? 1 : Math.min(devicePixelRatio, isMobile ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;

  const scene = new THREE.Scene();
  const FOG_NEAR = 0.0032;
  scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_NEAR);
  const camera = new THREE.PerspectiveCamera(isMobile ? 62 : 48, innerWidth / innerHeight, 0.1, 2000);

  scene.add(new THREE.HemisphereLight('#ffffff', '#8ec9ff', 1.05));
  const sun = new THREE.DirectionalLight('#fff4e0', 1.4);
  sun.position.set(30, 60, 25);
  scene.add(sun);
  const haze = createHorizonHaze();
  scene.add(createSky(), createGround(), haze);

  const fireworks = new Fireworks(low ? 3000 : isMobile ? 5000 : 9000);
  scene.add(fireworks.points);

  // máy yếu: bỏ viền nhân vật, bỏ gió cây cỏ
  setCharacterDetail({ outline: !low, lod: low ? 'lo' : 'auto' });
  setPlantDetail({ wind: !low });

  // dựng các chương, mỗi chương quay về camera của nó
  const stops = STOPS.map((s) => {
    if (!s.build) return null;
    const g = s.build({ fireworks, low, isMobile });
    g.position.set(...s.at);
    g.lookAt(s.cam[0], 0, s.cam[2]);
    scene.add(g);
    const updaters = [];
    g.traverse((o) => o.userData.update && updaters.push(o.userData.update));
    return { g, updaters };
  });

  // con đường: đi qua phía trước từng chương, lượn vòng ngoài mép đảo
  const islands = stops.filter(Boolean).map((c) => ({ x: c.g.position.x, z: c.g.position.z, r: c.g.userData.radius ?? 16 }));
  const pathPts = STOPS.filter((s) => s.build).map((s) => new THREE.Vector3(...s.at).lerp(new THREE.Vector3(s.cam[0], 0, s.cam[2]), 0.62).setY(0));
  pathPts.unshift(new THREE.Vector3(0, 0, 60));
  const road = roadCurve(pathPts, islands);
  const path = createJourneyPath(road, { low, avoid: islands });
  scene.add(path);
  const walkers = new PathWalkers(road, low ? 6 : isMobile ? 12 : 20);
  scene.add(walkers.group);

  const petals = new Petals(reduceMotion ? 120 : low ? 150 : isMobile ? 250 : 450);
  scene.add(petals.points);
  const balloons = new SkyLanterns(low ? 50 : isMobile ? 90 : 160, -260, 40);
  scene.add(balloons.mesh);

  // chữ "2027" khổng lồ, mỗi chữ số một sắc
  const year = new THREE.Group();
  year.position.set(0, 10.5, 9);
  year.visible = !isMobile; // màn hình hẹp đã có chữ trong HTML
  year.scale.setScalar(0.001);
  scene.add(year);
  new FontLoader().load('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/fonts/helvetiker_bold.typeface.json', (font) => {
    const opts = { font, size: 3.6, depth: 0.9, curveSegments: 8, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.1, bevelSegments: 3 };
    const digits = [...'2027'].map((d, i) => {
      const geo = new TextGeometry(d, opts);
      geo.computeBoundingBox();
      const col = FIVE[i % FIVE.length];
      return { geo, w: geo.boundingBox.max.x - geo.boundingBox.min.x, m: new THREE.Mesh(geo, toon(col, { emissive: col, emissiveIntensity: 0.35 })) };
    });
    const gap = 0.35;
    const total = digits.reduce((s, d) => s + d.w, 0) + gap * (digits.length - 1);
    let x = -total / 2;
    for (const d of digits) {
      d.geo.translate(-d.geo.boundingBox.min.x, -1.8, -0.45);
      d.m.position.x = x;
      x += d.w + gap;
      year.add(d.m);
    }
  });

  // đường ray camera
  const camCurve = new THREE.CatmullRomCurve3(STOPS.map((s) => new THREE.Vector3(...s.cam)), false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3(STOPS.map((s) => new THREE.Vector3(...s.look)), false, 'centripetal');
  const last = STOPS.length - 1;

  // hậu kỳ: bloom nhẹ (trời sáng, bloom mạnh sẽ cháy trắng). Máy yếu bỏ hẳn.
  let composer = null;
  let bloom = null;
  if (!low) {
    const target = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: isMobile ? 0 : 4 });
    composer = new EffectComposer(renderer, target);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.4, 0.5, 0.92);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  // cuộn trang → tiến độ camera (ScrollTrigger, scrub cho mượt)
  const sections = [...document.querySelectorAll('[data-step]')];
  const state = { p: 0 };
  let stopScroll = [];
  const measure = () => {
    const max = ScrollTrigger.maxScroll(window) || 1;
    stopScroll = sections.map((s) => THREE.MathUtils.clamp((s.offsetTop + s.offsetHeight / 2 - innerHeight / 2) / max, 0, 1));
  };
  ScrollTrigger.addEventListener('refresh', measure);
  gsap.to(state, { p: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: reduceMotion ? true : 1.1 } });
  measure();

  // tiến độ (0..1) → chỉ số điểm dừng (0..last): tới điểm dừng khi section của nó nằm giữa màn hình
  const toStop = (p) => {
    for (let i = 0; i < last; i++) {
      if (p <= stopScroll[i + 1]) {
        const span = stopScroll[i + 1] - stopScroll[i] || 1;
        return i + THREE.MathUtils.clamp((p - stopScroll[i]) / span, 0, 1);
      }
    }
    return last;
  };

  // bay vào lúc mở trang
  const intro = { k: reduceMotion ? 0 : 1 };
  const introOffset = new THREE.Vector3(0, 22, 55);

  // rê chuột để camera lệch nhẹ + chạm bầu trời để bắn pháo hoa
  const pointer = new THREE.Vector2();
  const smoothPointer = new THREE.Vector2();
  addEventListener('pointermove', (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  const ray = new THREE.Raycaster();
  // Chạm/nhấp vào nửa trên màn hình (bầu trời) mới bắn pháo hoa — xem sky-tap.js
  initSkyTap({
    onSky: (x, y) => {
      if (fireworks.rockets.length >= (isMobile ? 6 : 10)) return; // giữ FPS khi bấm dồn dập
      ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
      const to = ray.ray.at(40, new THREE.Vector3());
      to.y = Math.max(to.y, 8);
      fireworks.launch(new THREE.Vector3(to.x + rand(-2, 2), 0, to.z), to, undefined, true); // true = có tiếng pháo
    },
  });

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    composer?.setSize(innerWidth, innerHeight);
    bloom?.resolution.set(innerWidth / 2, innerHeight / 2);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);

  /** Máy chạy không nổi (FPS thấp kéo dài): tự hạ xuống mức giảm. */
  let degraded = low;
  const degrade = () => {
    if (degraded) return;
    degraded = true;
    composer = null;
    bloom = null;
    renderer.setPixelRatio(1);
    resize();
    document.documentElement.classList.add('tier-low');
    console.info('[YEP] FPS thấp: tắt bloom, giảm độ phân giải.');
  };

  if (new URLSearchParams(location.search).has('debug')) window.__yep = { THREE, scene, camera, renderer, fireworks, walkers, state, degrade, get fps() { return fps; } };

  const camPos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const right = new THREE.Vector3();
  const clock = new THREE.Clock();
  let nextShow = 1.5;
  let first = true;
  let fps = 60;
  let slowFor = 0;

  renderer.setAnimationLoop(() => {
    const raw = clock.getDelta();
    const dt = Math.min(raw, 0.05);
    const t = clock.elapsedTime;

    // đo FPS (bỏ qua 4 giây đầu khi còn tải font/chữ); dưới 24 FPS suốt 3 giây thì hạ cấp
    if (raw > 0) fps += (1 / raw - fps) * 0.05;
    if (t > 4 && !degraded) {
      slowFor = fps < 24 ? slowFor + raw : 0;
      if (slowFor > 3) degrade();
    }

    const u = toStop(state.p);
    camCurve.getPoint(u / last, camPos);
    lookCurve.getPoint(u / last, look);
    // điện thoại dọc thấy hẹp hơn nhiều: lùi camera theo hướng nhìn
    if (isMobile) camPos.sub(look).multiplyScalar(1.65).add(look);
    camPos.addScaledVector(introOffset, intro.k);

    smoothPointer.lerp(pointer, 0.05);
    right.subVectors(look, camPos).cross(camera.up).normalize();
    camPos.addScaledVector(right, smoothPointer.x * 1.4).add(new THREE.Vector3(0, smoothPointer.y * 0.8, 0));
    camera.position.copy(camPos);
    CHAR_CAM.copy(camPos);
    camera.lookAt(look);
    haze.position.set(camPos.x, 50, camPos.z);

    // lệch khung hình ngang để chủ thể và card chữ cùng nằm trên màn hình
    const i0 = Math.floor(u);
    const i1 = Math.min(i0 + 1, last);
    const shift = isMobile ? 0 : THREE.MathUtils.lerp(STOPS[i0].shift, STOPS[i1].shift, u - i0);
    // điện thoại: card chữ nằm dưới nên đẩy cảnh lên nửa trên
    const vy = isMobile ? 0.2 * THREE.MathUtils.smoothstep(u, 0, 1) : 0;
    camera.setViewOffset(innerWidth, innerHeight, shift * innerWidth * 0.2, vy * innerHeight, innerWidth, innerHeight);

    // sương mỏng hơn ở cảnh nhìn từ trên cao cuối cùng
    scene.fog.density = THREE.MathUtils.lerp(FOG_NEAR, 0.0015, THREE.MathUtils.smoothstep(u, last - 1, last));

    // chỉ chạy hoạt cảnh của chương gần camera
    stops.forEach((c) => {
      if (!c) return;
      if (camPos.distanceTo(c.g.position) < 120) for (const up of c.updaters) up(t, dt);
    });

    year.rotation.y = Math.sin(t * 0.6) * 0.25;
    year.position.y = 10.5 + Math.sin(t * 1.2) * 0.3;

    // pháo hoa tự động quanh điểm dừng hiện tại; dày hơn ở phần cuối
    nextShow -= dt;
    if (nextShow <= 0) {
      const party = u > last - 2.5;
      nextShow = reduceMotion ? 3.5 : party ? rand(0.35, 0.8) : rand(0.9, 1.9);
      if (degraded) nextShow *= 1.6;
      const base = party && u > last - 0.5 ? new THREE.Vector3(rand(-30, 30), 0, rand(-230, 0)) : look.clone();
      const from = new THREE.Vector3(base.x + rand(-22, 22), 0, base.z + rand(-14, 2));
      fireworks.launch(from, from.clone().add(new THREE.Vector3(rand(-3, 3), rand(16, party ? 34 : 26), 0)));
    }

    tickPlants(t);
    path.userData.update(t);
    walkers.update(t, dt, camPos);
    fireworks.update(dt);
    petals.update(dt, t, camPos);
    balloons.update(dt, t);
    if (composer) composer.render(dt);
    else renderer.render(scene, camera);

    if (first) {
      first = false;
      onFirstFrame();
      playIntro(intro, year, fireworks, reduceMotion);
    }
  });
}

/**
 * Đường cong con đường: nối các điểm trước mỗi chương, rồi đẩy mọi đoạn đi xuyên đảo ra ngoài mép
 * (bán kính đảo + 4,6: đủ nửa mặt đường + bó vỉa + bậc lên), làm mượt vài lượt.
 */
function roadCurve(pts, islands) {
  const P = new THREE.CatmullRomCurve3(pts).getSpacedPoints(300);
  const push = () => P.forEach((p) => islands.forEach((is) => {
    const dx = p.x - is.x;
    const dz = p.z - is.z;
    const d = Math.hypot(dx, dz) || 1;
    const R = is.r + 4.6;
    if (d < R) p.set(is.x + (dx / d) * R, 0, is.z + (dz / d) * R);
  }));
  for (let k = 0; k < 4; k++) {
    push();
    for (let i = 1; i < P.length - 1; i++) P[i].lerp(P[i - 1].clone().add(P[i + 1]).multiplyScalar(0.5), 0.5);
  }
  push();
  return new THREE.CatmullRomCurve3(P.filter((_, i) => i % 3 === 0 || i === P.length - 1));
}

function playIntro(intro, year, fireworks, reduceMotion) {
  const tl = gsap.timeline();
  tl.to(intro, { k: 0, duration: reduceMotion ? 0 : 3.2, ease: 'power3.inOut' }, 0);
  tl.to(year.scale, { x: 1, y: 1, z: 1, duration: 1.6, ease: 'elastic.out(1, 0.5)' }, reduceMotion ? 0 : 2.2);
  if (!reduceMotion) {
    tl.call(() => {
      for (let i = 0; i < 5; i++) {
        const x = -24 + i * 12;
        setTimeout(() => fireworks.launch(new THREE.Vector3(x, 0, 0), new THREE.Vector3(x, rand(20, 26), rand(-6, 2))), i * 160);
      }
    }, null, 2.4);
  }
}
