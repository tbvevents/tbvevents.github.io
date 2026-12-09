# tbvevents.github.io

Landing page 3D cho **Year End Party 2026 · Terumo BCT Việt Nam** — concept *TURN UP THE COLORS · Góp Sắc Thành Xuân*.

Cuộn trang để đi theo con đường cầu vồng qua 4 chương **Bản Sắc → Hoà Sắc → Tỏa Sắc → Sắc Xuân**, tới cổng chào đêm tiệc.

## Chạy thử

Trang tĩnh, không cần build. ES modules phải chạy qua HTTP (không mở file trực tiếp):

```bash
python -m http.server 8000
# mở http://localhost:8000
```

GitHub Pages phục vụ trực tiếp từ nhánh `main` (file `.nojekyll` đã có). Trình duyệt giữ file 10 phút; nếu vừa deploy mà máy còn file cũ làm 3D/game lỗi, trang tự làm mới cache và tải lại một lần ([`assets/js/fresh.js`](assets/js/fresh.js)).

## Thiết bị cũ / cấu hình yếu

Một đoạn script nhỏ trong `<head>` của `index.html` chia máy thành 3 mức (gắn class lên `<html>`):

| Mức | Khi nào | Hiển thị |
| --- | --- | --- |
| `tier-full` | Máy bình thường | 3D đầy đủ + bloom |
| `tier-low` | Điện thoại ≤ 4 nhân hoặc ≤ 4 GB RAM | 3D rút gọn: không bloom, ít hạt, độ phân giải 1× |
| `lite` | Trình duyệt không có import map (iOS < 16.4, Chrome < 89), không có WebGL2, RAM ≤ 2 GB, ≤ 2 nhân, hoặc bật *giảm chuyển động* | Không 3D: nền key visual tĩnh (ảnh hoặc CSS), nội dung đầy đủ |

Ngoài ra, nếu 3D đang chạy mà dưới 24 FPS liên tục, trang tự tắt bloom và hạ độ phân giải. Nếu tải 3D lỗi, trang tự chuyển sang nền tĩnh.
Thử nhanh: `?lite` ép bản không 3D, `?3d` ép bật 3D.

## Ảnh key visual

Canva khoá xuất ảnh nên BTC tự xuất rồi đặt vào `assets/img/` (thư mục chưa có, tạo mới):

| File | Dùng cho | Gợi ý |
| --- | --- | --- |
| `assets/img/kv.jpg` | Nền tĩnh ở bản `lite` | Ảnh KV ngang ~1920×1080, JPG < 400 KB |
| `assets/img/kv-title.png` | Logo chữ "Turn Up The Colors" ở hero | PNG nền trong suốt, rộng ~1200 px |

Chưa có file thì trang tự dùng chữ gradient cầu vồng và nền vẽ bằng CSS, không báo lỗi.

## Màu sắc

Bảng màu 5 sắc nằm ở hai chỗ, **phải giữ khớp nhau**: biến `--c-*` trong [`assets/css/style.css`](assets/css/style.css) (giao diện) và [`assets/js/world/palette.js`](assets/js/world/palette.js) (3D, canvas mini game, pháo hoa).
Sắc thứ 5 *Thấu Cảm* đang tạm dùng tím `#9b4dff` vì Canva ghi trùng mã `#ff3131` với *Tiên Phong*; chờ BTC xác nhận.

## Sửa nội dung

Tất cả thông tin sự kiện nằm trong [`assets/js/config.js`](assets/js/config.js): ngày giờ, địa điểm, dress code, link form đăng ký, chương trình, và (tuỳ chọn) URL scene Spline.
Các giá trị đánh dấu `TODO` là giá trị tạm, cần thay bằng thông tin chính thức.

## Ngôn ngữ Tiếng Việt / English

Nút **VI | EN** nhỏ, mờ ở góc dưới bên phải (cả landing page lẫn trang mini game). Lựa chọn được nhớ trên máy người dùng (`localStorage`), dùng chung hai trang; thêm `?lang=en` hoặc `?lang=vi` vào URL để ép ngôn ngữ (ví dụ link gửi khách nước ngoài). Mặc định là Tiếng Việt. Họ tên người chơi, MSNV, email luôn giữ nguyên. Trang `admin.html` chỉ có Tiếng Việt.

| Chỗ cần sửa chữ | Ở đâu |
| --- | --- |
| Thông tin sự kiện, chương trình, luật chơi (config) | [`assets/js/config.js`](assets/js/config.js): các giá trị dạng `{ vi: '…', en: '…' }` (chuỗi thường thì dùng cho cả hai ngôn ngữ) |
| Mọi chữ khác trên giao diện (thẻ, nút, thông báo, 3D...) | [`assets/js/i18n-strings.js`](assets/js/i18n-strings.js): `'khoá': ['Tiếng Việt', 'English']`, `{tên}` là chỗ điền giá trị |
| Câu hỏi Đố vui | [`assets/js/minigame/quiz-bank.js`](assets/js/minigame/quiz-bank.js): mỗi câu có thêm `en: { q, o }` (đáp án đúng cũng ở đầu); thiếu `en` thì bản EN hiện tiếng Việt |
| Tên biểu tượng game Lật thẻ | `SYMBOLS` trong `assets/js/minigame/memory.js` (`[icon, vi, en]`) |

Trong HTML dùng `data-i18n="khoá"` (văn bản), `data-i18n-html` (có thẻ `<b>`), `data-i18n-list` (`a|b|c` thành danh sách) và `data-i18n-attr="aria-label:khoá"`. Trong JS dùng `t('khoá')`, `L(giá trị {vi,en})` và `onLangChange(cb)` để vẽ lại chữ do JS tạo ra. Chữ vẽ lên canvas 3D tự vẽ lại khi đổi ngôn ngữ. Khoá thiếu bản dịch sẽ báo trong console (`[i18n] thiếu key`).

## Cấu trúc

| File | Nội dung |
| --- | --- |
| `index.html` | Các section nội dung (mỗi `data-step` = một điểm dừng camera) |
| `assets/css/style.css` | Giao diện thẻ, typography, responsive |
| `assets/js/i18n.js`, `i18n-strings.js` | Chuyển ngôn ngữ VI/EN, kho chuỗi dịch |
| `assets/js/main.js` | Điền nội dung, menu, đếm ngược, GSAP; tải `scene.js` động (lỗi thì chuyển nền tĩnh) |
| `assets/js/scene.js` | Renderer, bloom, camera chạy theo scroll (mảng `STOPS`), pháo hoa, tự hạ cấu hình khi FPS thấp |
| `assets/js/world/palette.js` | Bảng màu dùng chung cho 3D và canvas |
| `assets/js/world/chapters.js` | Cảnh 3D: hero, 4 chương (bục 5 sắc, khối chữ TERUMO, sân khấu LED, robot vân tay), cổng chào |
| `assets/js/world/chibi.js`, `assets/models/chibi/` | Nhân vật chibi GLB (Kenney *Mini Characters*, CC0): tải model, clip idle/walk, động tác tiệc |
| `assets/js/world/characters.js` | `makePerson` (trả về chibi khi đã tải; người dựng bằng code nếu tải GLB lỗi), robot vân tay, cúp |
| `assets/js/world/decor.js` | Bầu trời ban ngày, tia cầu vồng, đảo nền, vân tay, cổng cầu vồng, cây nhiều màu, confetti, bóng bay |
| `assets/js/world/fireworks.js` | Hệ hạt pháo hoa 5 sắc (hiện rõ cả trên nền trời sáng) |
| `assets/js/firebase.js`, `leaderboard.js` | Kết nối Firestore, Top 10 realtime trên landing page |
| `minigame.html`, `assets/js/minigame/` | Trang mini game: đăng nhập, nhận MSNV, 4 game |
| `admin.html`, `assets/js/admin.js` | Nạp / sửa / xoá nhân viên, gỡ liên kết, loại kết quả, xuất CSV, mục Bình chọn (`assets/js/vote/admin-polls.js`) |
| `vote.html`, `assets/js/vote/voter.js` | Trang bình chọn trên điện thoại (quét QR, nhập MSNV, chọn) |
| `stage.html`, `assets/js/vote/stage.js` | Màn hình bình chọn trên sân khấu (công khai): ảnh + QR → cột liquid realtime → bảng vinh danh |
| `assets/js/vote/tally.js` | Máy admin đếm phiếu + phần chỉnh tay → ghi bảng tổng công khai cho màn hình chính |
| `assets/js/vote/api.js`, `qr.js`, `assets/css/vote.css` | Dữ liệu bình chọn dùng chung, sinh mã QR, giao diện |
| `firestore.rules` | Luật bảo mật & chống gian lận (dán vào Firebase Console) |

Thêm điểm dừng mới: thêm một `<section data-step>` trong HTML, một phần tử tương ứng trong mảng `STOPS` ở `scene.js` và một nút trong `.journey-nav`.

Thư viện (CDN, phiên bản cố định): three.js 0.170.0, GSAP 3.13.0, @splinetool/viewer 2.0.64 (chỉ tải khi có `splineScene`), qrcode-generator 2.0.4 (mã QR trang bình chọn).

Thêm `?debug` vào URL để truy cập scene qua `window.__yep` trong DevTools.

### Nhân vật chibi (GLB)

Model người lấy từ [Kenney – Mini Characters](https://kenney.nl/assets/mini-characters) (CC0, không bắt buộc ghi công; giấy phép ở `assets/models/chibi/License.txt`). Mỗi file nhân vật đã bỏ animation; hai clip dùng chung (`idle`, `walk`) nằm trong `anims.glb`.
Đổi / thêm model: đặt file `.glb` cùng khung xương Kenney (xương `root`, `torso`, `head`, `arm-left`, `arm-right`, `leg-left`, `leg-right`) vào `assets/models/chibi/` rồi thêm tên vào `FEMALE` / `MALE` (và `*_LOW` cho máy yếu) trong [`assets/js/world/chibi.js`](assets/js/world/chibi.js). Động tác tiệc (vẫy, reo, vỗ tay…) là bảng `POSES` trong cùng file.

## Mini game & bảng xếp hạng (Firebase miễn phí)

Nhân viên đăng nhập Gmail ở `minigame.html`, nhập MSNV (phải có trong danh sách nhân viên), rồi chơi 4 game:
Hứng sắc màu, Đố vui Sắc Xuân, Lật thẻ ghép đôi, Bắn cung. Mỗi game giữ lượt cao nhất; tổng 4 game quyết định Top 10,
hiển thị realtime ở section "Mini game" của landing page. `admin.html` dành cho BTC.

Dùng Firebase gói **Spark** (miễn phí, không cần thẻ): Authentication (Google) + Cloud Firestore.
Không có server riêng: mọi kiểm tra (1 Gmail ↔ 1 MSNV, trần điểm, thời gian chơi tối thiểu, khung giờ mở game)
nằm trong [`firestore.rules`](firestore.rules).

### Cài đặt (một lần, ~15 phút)

1. [console.firebase.google.com](https://console.firebase.google.com) → **Add project** (tắt Google Analytics cũng được). Giữ gói Spark.
2. **Build → Authentication → Get started → Google → Enable**. Vào tab **Settings → Authorized domains**, thêm `tbvevents.github.io`.
3. **Build → Firestore Database → Create database**, chọn location `asia-southeast1`, chế độ production.
   Tab **Rules**: dán toàn bộ nội dung `firestore.rules` → **Publish**.
4. Tab **Indexes → Composite → Create index**: collection `scores`, field `total` *Descending*, field `updatedAt` *Ascending*, query scope *Collection*.
   (Hoặc mở landing page, bấm link tạo index trong lỗi ở DevTools Console.)
5. **Project settings → Your apps → Web (`</>`)** → đăng ký app → copy `apiKey`, `authDomain`, `projectId`, `appId` vào `FIREBASE` trong [`assets/js/config.js`](assets/js/config.js).
6. Firestore → **Start collection** `admins` → Document ID = email Google của bạn (không cần field nào). Chỉ cần tạo tay admin đầu tiên; các thành viên BTC khác thêm ngay trong `admin.html` (mục *Quản trị viên*).
7. Mở `/admin.html`, đăng nhập, nạp file CSV danh sách nhân viên (`MSNV,Họ tên`).

### Quản lý nhân viên

- **Thêm người mới:** nạp CSV chỉ gồm nhân viên mới, không cần gộp danh sách cũ. Nếu MSNV đã có thì chỉ cập nhật họ tên, liên kết Gmail và điểm vẫn giữ nguyên.
- **Sửa họ tên / xoá:** trong `admin.html`, tra cứu theo MSNV (mục 2), hoặc bấm *Tải danh sách nhân viên* rồi lọc và bấm *Sửa* / *Xoá* trên từng dòng. Sửa tên sẽ cập nhật luôn tên trên bảng điểm.
- Nếu xoá một nhân viên đã liên kết Gmail, liên kết và **điểm của người đó cũng bị xoá**. Muốn giữ nhân viên nhưng cho nhận lại bằng Gmail khác thì dùng *Gỡ liên kết*.

### Quản trị viên

- Trong `admin.html` → mục *Quản trị viên*: nhập Gmail rồi bấm *Thêm admin*. Người đó đăng nhập `admin.html` bằng đúng Gmail này là dùng được.
- *Tải danh sách admin* để xem ai đang có quyền, ai thêm và thêm lúc nào.
- Chỉ admin gốc (document tạo tay trong Console, không có field `addedBy`) mới *Thêm admin* và *Xoá quyền* admin khác. Admin được thêm qua `admin.html` có mọi quyền khác nhưng không thêm / xoá được admin nào.
- Không thể tự xoá quyền của chính mình, nên luôn còn ít nhất một admin. Firestore rules cũng chặn việc này.
- Chức năng này cần bản `firestore.rules` mới. Sau khi cập nhật file, nhớ dán lại vào Firebase Console → Firestore → Rules → **Publish**.

### Đổi thời gian / trần điểm / số lượt

Sửa `GAMES` trong `config.js` **và** các hàm `gameOpen()`, `maxScore()`, `minSeconds()`, `quizDailyPlays()` trong `firestore.rules` (publish lại rules).

### Hứng sắc màu

- 30 giây, kéo thùng sơn để hứng: giọt màu +1, giọt cầu vồng +3, vệt mực xám −2. Tối đa 64 điểm (như game Hứng lì xì cũ).
- `id` trong code và Firestore vẫn là `lixi` để giữ điểm cũ và không phải sửa rules. Code: [`assets/js/minigame/lixi.js`](assets/js/minigame/lixi.js).

### Bắn cung

- 5 mũi tên, mỗi mũi 10 giây. Bia 10 vòng: hồng tâm 10 điểm, mỗi vòng ra ngoài bớt 1; ngoài bia hoặc hết giờ chưa bắn: 0. Tối đa 50.
- Gió đổi ngẫu nhiên mỗi mũi (cấp 0–5, hiện ở góc trên bên trái), đẩy lệch mũi tên theo chiều ngang. Code: [`assets/js/minigame/archery.js`](assets/js/minigame/archery.js).
- Người chơi cũ (doc `scores` chưa có field `archery`) không cần chuyển dữ liệu: rules và code đều coi thiếu là 0.

### Đố vui: kho câu hỏi và giới hạn lượt

- Kho ~155 câu chia 10 chủ đề nằm trong [`assets/js/minigame/quiz-bank.js`](assets/js/minigame/quiz-bank.js) (đáp án đúng luôn ở vị trí đầu tiên).
  Mỗi lượt bốc 10 câu, mỗi chủ đề một câu, ưu tiên câu người chơi chưa gặp trên máy đó. Mỗi câu có sẵn bản tiếng Anh (`en`); khi thêm câu mới nên thêm luôn `en`.
- BTC duyệt toàn bộ kho ở `admin.html` → mục *Ngân hàng câu hỏi* (đáp án đúng tô xanh, xuất CSV được). Sửa câu thì sửa file trên rồi push.
- Mỗi người chơi Đố vui tối đa **3 lượt/ngày** (giờ VN). Máy chủ (Firestore rules) đếm, lượt được tính ngay khi bắt đầu.

## Bình chọn trên sân khấu

Kiểu Kahoot: BTC tạo cuộc bình chọn (không giới hạn số người, mỗi người có ảnh + tên/nickname), chiếu **Màn hình chính** lên sân khấu, khán giả quét QR bằng điện thoại để bầu.

**Cài đặt thêm (một lần):**
1. Firebase Console → **Authentication → Sign-in method → Anonymous → Enable** (khán giả không cần Gmail).
2. Dán lại `firestore.rules` → **Publish**.

**Cách dùng:**
1. `admin.html` (trang **Quản trị**, menu bên trái) → mục *Bình chọn* → **+ Tạo cuộc bình chọn**: tên (VI, EN tuỳ chọn), số người mỗi khán giả được chọn (1 = chọn 1 người), Top N của bảng vinh danh, **Trên bục** (bao nhiêu người đầu của Top N đứng trên bục có cột, mặc định 3; hạng 1 ở giữa, toả ra hai bên, cột cao theo số phiếu; số còn lại hiện dạng danh sách), giờ mở/đóng (để trống = chưa lên lịch), danh sách người + ảnh (tự cắt vuông, thu nhỏ). Màu mỗi người theo thứ tự trong danh sách.
   - **Yêu cầu nhập MSNV** (mặc định bật): bật thì phải nhập đúng MSNV có trong danh sách, mỗi MSNV 1 phiếu. Tắt thì ai có link / QR cũng bầu được, mỗi máy (trình duyệt) 1 phiếu: tab ẩn danh / trình duyệt khác vẫn bầu thêm được, chỉ nên dùng cho bình chọn vui.
   - **Tổng số phiếu tối đa** (trống = không giới hạn): đủ số thì điện thoại báo "Đã đủ số phiếu" và rules từ chối phiếu mới. Nút *Lấy số nhân viên* điền số người trong danh sách nhân viên. Chặn theo bảng tổng do máy admin cập nhật (~1,2 giây/lần) nên lúc nhiều người bầu dồn có thể lố vài phiếu.
   - **Tự bù phiếu 5 giây cuối** (tuỳ chọn, **mặc định tắt**, cần nhập tổng tối đa): còn 5 giây thì điện thoại ngừng nhận phiếu, đồng hồ màn hình chính vẫn đếm tới giờ đóng. Máy admin lấy *tổng tối đa − số phiếu đang hiện* chia đều cho mọi người (phần dư chia theo nhóm bằng phiếu từ hạng cao xuống, không đủ thì bỏ) nên **thứ tự và người hoà không đổi**; số trên màn hình chính chạy dần trong 5 giây cuối, mỗi người một nhịp. Cần có máy admin đang mở lúc đó. Tắt thì mọi thứ như bình thường.
   - **Nền màn hình chính** (không bắt buộc, theo từng cuộc): tải ảnh KV (tự thu về ≤ 1920px), chọn *Phủ kín* / *Hiện trọn ảnh*, thanh *Làm tối ảnh* cho chữ dễ đọc, ô **CSS tuỳ chỉnh** áp dụng cho `stage.html` (vd. `.st-title { color: #fff }`). *Chép nền từ cuộc khác* để khỏi tải lại. Màn hình chính đổi nền ngay sau khi Lưu.
2. Bấm **Màn hình chính** → mở `stage.html` trên máy chiếu, bấm ⛶ (góc dưới trái) để toàn màn hình. **Không cần đăng nhập**: ai có link (*Chép link màn hình*) cũng xem được.
   - Số phiếu trên màn hình do **máy admin tổng hợp**: trong lúc bình chọn phải có ít nhất một máy đang mở trang Quản trị (hoặc mở màn hình chính trên trình duyệt đã đăng nhập Gmail admin). Không có máy nào thì màn hình đứng ở số cũ; mở lại trang Quản trị là tự đồng bộ.
   - Trước giờ mở: lưới ảnh + tên, QR ở góc dưới phải. **Bấm vào QR để phóng to**; trong đó có *Tải ảnh QR* và *Chia sẻ*.
   - Đang mở: mỗi người một cột màu dạng chất lỏng, tăng ngay khi có phiếu; số phiếu và % số người đã bầu.
   - Hết giờ: tự chuyển sang **Bảng vinh danh Top N** (bằng phiếu thì cùng hạng).
3. Trên sân khấu có thể bấm **Mở ngay** (nhập số phút) / **Đóng ngay** trong danh sách ở admin; màn hình tự đổi theo.
4. **Sửa phiếu**: nhập số phiếu muốn hiển thị cho từng người (bên cạnh là số phiếu thật). Lưu dạng cộng / trừ so với phiếu thật, nên khi cổng còn mở phiếu mới vẫn cộng tiếp. *Về số phiếu thật* để bỏ chỉnh. Danh sách ghi "✎ đã chỉnh" cho cuộc có chỉnh tay.
5. *Xuất CSV*: kết quả (số hiển thị, phiếu thật, phần chỉnh tay, phần bù tự động nếu có) + từng phiếu (MSNV, đã chọn ai, lúc nào). *Xoá phiếu*: chạy thử lại từ đầu (xoá cả phần chỉnh tay). *Xoá cuộc*: xoá cả ảnh và phiếu.

**Luật (kiểm tra trong `firestore.rules`):** chỉ nhận phiếu trong giờ mở cổng (theo giờ máy chủ; bật tự bù thì tới 5 giây trước giờ đóng) và khi chưa đủ tổng số phiếu tối đa; MSNV phải có trong danh sách nhân viên (cuộc tắt MSNV: khoá phiếu là mã máy ẩn danh); mỗi MSNV bầu **1 lần**, không sửa / xoá được; mỗi máy chỉ bầu bằng 1 MSNV cho mỗi cuộc; số người chọn 1..giới hạn, không trùng. Ai bầu ai chỉ admin xem được; màn hình chính chỉ đọc bảng tổng (`polls/{id}/media/results`).

**Lưu ý:**
- Chỉ dùng MSNV nên người biết MSNV của đồng nghiệp có thể bầu thay; tab ẩn danh / máy khác vẫn bầu thêm được bằng MSNV khác. Phù hợp bình chọn vui, không đủ chặt cho giải thưởng lớn.
- Hạn mức: mỗi phiếu ~4 lượt đọc + 2 lượt ghi; máy admin tổng hợp đọc 1 lượt / phiếu và ghi bảng tổng tối đa ~1 lần / 1,2 giây; mỗi người xem màn hình chính đọc 1 lượt mỗi lần bảng tổng đổi (nhiều người cùng mở màn hình chính trên điện thoại sẽ tốn thêm lượt đọc). 1.500 người × 5 cuộc ≈ 30.000 đọc + 15.000 ghi, cộng mini game cùng ngày là sát hạn mức Spark (50k đọc / 20k ghi, reset ~15:00 giờ VN). Theo dõi *Usage* trong Console; cần thì chuyển gói Blaze và đặt budget alert.
- Ảnh lưu thẳng trong Firestore (`polls/{id}/media/images`, `images-1`… mỗi doc ~11 ảnh, ~30–60KB/ảnh), không dùng Firebase Storage. Nhiều người thì màn hình chính tự thu nhỏ ảnh; trên ~15 người các hàng cột liquid sẽ khá thấp.

### Giới hạn cần biết

- Không có server nên không thể chặn tuyệt đối gian lận: người rành kỹ thuật vẫn có thể gửi điểm sát trần.
  Rules chặn điểm vượt trần, nộp quá nhanh, sửa tên/MSNV. **BTC nên xác minh Top 10 trước khi trao giải**
  (dùng nút *Loại* trong admin nếu thấy bất thường).
- Đáp án Đố vui nằm trong code phía trình duyệt nên người rành kỹ thuật vẫn đọc được; giới hạn 3 lượt/ngày và trần điểm hạn chế điều này.
- Google chặn đăng nhập trong trình duyệt nhúng của Zalo/Messenger (Firebase báo lỗi "missing initial state"). Mini game và trang Quản trị sẽ nhắc mở bằng Chrome/Safari (nút *Mở bằng Chrome* trên Android, *Chép link*). Gửi link admin cho BTC thì nên mở bằng trình duyệt ngay từ đầu. Trang bình chọn và màn hình chính không cần Gmail nên chạy được trong Zalo.
- Hạn mức miễn phí: 50.000 lượt đọc, 20.000 lượt ghi mỗi ngày; một lượt chơi tốn 1–2 lượt ghi.
- Họ tên + MSNV hiển thị công khai trên Top 10 (có thông báo khi đăng nhập). Đặt `GAMES.maskMsnv: true` để che bớt MSNV.
