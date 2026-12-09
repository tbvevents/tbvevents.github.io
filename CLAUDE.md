# tbvevents.github.io — ghi chú cho Claude

Trang sự kiện **Year End Party 2026 · Terumo BCT Việt Nam** (concept *Turn Up The Colors · Góp Sắc Thành Xuân*): landing page 3D + mini game có bảng xếp hạng + trang admin.
Hướng dẫn cho người dùng/BTC nằm ở `README.md`; file này chỉ ghi những gì cần để sửa code đúng.

## Chạy & triển khai
- Trang tĩnh, **không có build, không có npm**. ES modules + import map; thư viện tải từ CDN, phiên bản cố định (three 0.170.0, GSAP 3.13.0, Firebase JS 11.0.2).
- Chạy thử: `python -m http.server 8000` → http://localhost:8000 (không mở file trực tiếp). `?debug` → `window.__yep`; `?lang=en|vi` ép ngôn ngữ.
- Deploy: push `main` → GitHub Pages. Không có test tự động: kiểm tra bằng trình duyệt (cả điện thoại).
- Backend: Firebase Spark (Auth Google + Firestore), **không có server**. Mọi kiểm tra chống gian lận nằm trong `firestore.rules`, phải **dán tay vào Firebase Console → Publish** mỗi khi sửa.

## Bản đồ code
| Khu vực | File |
| --- | --- |
| Landing 3D | `index.html` (script phân hạng `lite`/`tier-low`/`tier-full` trong `<head>`), `assets/js/main.js` (nội dung + UI, tải động `scene.js`), `assets/js/scene.js` (mảng `STOPS` ↔ `<section data-step>`), `assets/js/world/*` (chapters, chibi [người chibi GLB `assets/models/chibi/` + `POSES` ghi đè xương], characters [`makePerson` → chibi; người dựng bằng code chỉ là dự phòng khi tải GLB lỗi], walkers [lang thang, diễn, robot tuần tra, người đi trên đường], plants [cây cỏ + gió shader], decor [bệ đảo, con đường], fireworks, palette, sfx, toon), `sky-tap.js`, `music.js` |
| Nội dung sự kiện | `assets/js/config.js`: `EVENT`, `FIREBASE`, `GAMES`, `AGENDA` |
| i18n VI/EN | `assets/js/i18n.js` (`t`, `tn`, `L`, `onLangChange`), `assets/js/i18n-strings.js` (`'key': [vi, en]`) |
| Firestore dùng chung | `assets/js/firebase.js` (Top 10), `leaderboard.js` |
| Mini game | `minigame.html`, `minigame/app.js` (luồng màn hình) → `minigame/api.js` (auth, claim MSNV, session, nộp điểm) |
| Từng game | `minigame/lixi.js`, `quiz.js` (+ `quiz-bank.js`), `memory.js`, `archery.js`; âm thanh `minigame/sounds.js` (Web Audio, không file) |
| Admin | `admin.html`, `assets/js/admin.js` (chỉ tiếng Việt), mục Bình chọn `assets/js/vote/admin-polls.js` |
| Bình chọn | `vote.html` + `vote/voter.js` (điện thoại), `stage.html` + `vote/stage.js` (màn hình chính, công khai, đọc `media/results`), `vote/tally.js` (máy admin đếm phiếu + `adjust` → `media/results`), `vote/api.js`, `vote/qr.js`, `assets/css/vote.css` |
| Bảo mật | `firestore.rules` |

**Hợp đồng module game**: `export function play(stage, hud, signal)` → Promise trả điểm (int) khi xong, `null` khi bị huỷ (`signal` abort). Gọi `hud.time()`, `hud.score()`; tự dọn listener/canvas khi xong hoặc abort.

Luồng chơi: popup luật → `api.startSession()` (server ghi `startedAt`) → đếm ngược → `play()` → `api.submitScore()` chỉ khi phá kỷ lục game đó.

Dữ liệu Firestore: `employees/{msnv}`, `users/{uid}`, `scores/{uid}` (`lixi, quiz, memory, archery?, total, session, quizDay, quizPlays, banned?`), `admins/{email}` (không có `addedBy` = admin gốc), `polls/{pid}` (`candidates`, `ids` phải khớp nhau, `maxPicks`, `topN`, `openAt/closeAt`, `adjust?`, `requireMsnv?` — thiếu = true; false thì khoá phiếu `votes/{uid}`, `barN?` — số người "Trên bục", thiếu = 3; `maxBallots?` — trần tổng phiếu, thiếu/0 = không giới hạn; `autoFill?` — tự bù phiếu, thiếu = tắt, khoá 5s cuối = `LOCK_MS` trong `vote/api.js` ↔ `voteEnd()` trong rules; không giới hạn số ứng viên) + `media/images`, `images-1`… (ảnh chia nhiều doc ≤ 1 MiB, đọc bằng `getImages`), `media/results` (`from?`/`fill?` khi đã tự bù, tính trong `tally.js` `fillOf`), `media/theme` (nền KV + CSS của stage), `votes/{msnv}`, `voters/{uid}`.
Bình chọn dùng Anonymous Auth; `minigame/api.js` `onUser` lọc bỏ user ẩn danh.

## Bất biến phải giữ đồng bộ
- `GAMES` trong `config.js` ↔ `firestore.rules`: `gameOpen()` (openAt/closeAt), `maxScore()`, `minSeconds()`, `quizDailyPlays()`. Sửa một bên là phải sửa bên kia + nhắc publish rules.
- Điểm tối đa của từng game trong code phải đúng bằng `max` trong config và `maxScore()` trong rules (lì xì 64, đố vui 100, lật thẻ 100, bắn cung 50).
- `vnToday()` trong `api.js` phải cùng định dạng với rules (`2026-11-5`, không thêm số 0).
- **Thêm game mới** cần sửa: `config.js` (`GAMES.list`), `app.js` (`loaders`), `api.js` (`claimMsnv` + công thức `total`), `firestore.rules` (keys khi create, `isStart` game list, `total`, `maxScore`, `minSeconds`), `admin.js` + `admin.html` (cột điểm, CSV, công thức khôi phục total), `i18n-strings.js`, README, CHANGELOG. Doc cũ thiếu field game mới phải được coi là 0 ở cả code lẫn rules.
- Chữ mới hiển thị cho người chơi: thêm key vào `i18n-strings.js` (đủ vi + en), dùng `data-i18n*` trong HTML hoặc `t()` trong JS; chữ do JS vẽ phải vẽ lại trong `onLangChange`. Giá trị trong config dùng `{ vi, en }` + `L()`.
- Câu đố mới trong `quiz-bank.js`: đáp án đúng đứng đầu `o`, có `en: { q, o }`, tránh tên tỉnh (sáp nhập 2025).
- Thêm điểm dừng landing: `<section data-step>` trong `index.html` + phần tử trong `STOPS` ở `scene.js` + nút trong `.journey-nav`.
- Màu: `--c-*` trong `style.css` ↔ `palette.js`. `main.js` không được import `three` hay dùng top-level await (bản `lite` cho trình duyệt cũ phải chạy được).
- Module tải động (`import('./…')`): lỗi phải đi qua `recoverStale(err)` trong `assets/js/fresh.js` (tự làm mới cache sau deploy); gọi `markFresh()` khi đã chạy ổn.
- Mini game giữ `id` cũ (`lixi` = Hứng sắc màu) để không phải sửa rules / dữ liệu.

## Quy ước
- Comment và chữ giao diện bằng tiếng Việt; tên biến tiếng Anh. Giữ phong cách code hiện có (hàm nhỏ, không framework, không thêm thư viện).
- Commit message tiếng Việt dạng `Khu vực: mô tả` (vd. `Bắn cung: …`, `Admin: …`).
- Mỗi thay đổi đáng kể: thêm dòng vào `CHANGELOG.md` dưới ngày hiện tại (mục mới nhất ở trên, nhóm Thêm / Sửa / Tài liệu); ghi rõ nếu **cần Publish lại rules**.
- Cập nhật `README.md` khi đổi cách dùng / cài đặt.

@docs/STATUS.md
