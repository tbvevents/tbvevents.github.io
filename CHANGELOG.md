# Changelog

Ghi lại các thay đổi đáng chú ý của trang YEP 2026. Mục mới nhất ở trên cùng.

## 2026-12-09

### Thêm
- **Bình chọn – Tổng số phiếu tối đa** (`maxBallots`, trống = không giới hạn): đủ số thì điện thoại báo "Đã đủ số phiếu", rules từ chối phiếu mới (chặn mềm theo `media/results.real`, có thể lố vài phiếu khi dồn). Nút *Lấy số nhân viên*.
- **Bình chọn – Tự bù phiếu 5 giây cuối** (`autoFill`, tuỳ chọn, mặc định tắt): điện thoại ngừng nhận phiếu khi còn 5s, màn hình chính vẫn đếm tới giờ đóng; máy admin chia đều số phiếu còn thiếu tới trần cho mọi người, không đổi thứ tự / hoà; số trên màn hình chính chạy dần trong 5s cuối. Kết quả có thêm `from` / `fill`; CSV thêm cột *Bù tự động*.
- **Bình chọn – Nền màn hình chính**: tải ảnh KV, cách đặt ảnh, làm tối, CSS tuỳ chỉnh cho từng cuộc (`polls/{id}/media/theme`), chép nền từ cuộc khác.
- **Cần Publish lại rules** (`voteOk`: giờ ngừng nhận phiếu khi bật tự bù + trần tổng số phiếu). Cuộc cũ không có field mới → chạy như trước.

- **Cảnh 3D: nhân vật chibi từ file GLB** thay cho người dựng bằng code. Dùng pack *Mini Characters* của Kenney (CC0, miễn phí cả mục đích thương mại): 11 nhân vật (6 nữ, 5 nam; bỏ cảnh sát và cướp biển), một ảnh màu 10 KB, tổng ~1 MB trong `assets/models/chibi/`. File GLB đã bỏ animation trùng lặp; clip `idle` / `walk` dùng chung trong `anims.glb`.
- Module mới `assets/js/world/chibi.js`: tải model trước khi dựng cảnh, mỗi người một bản clone + AnimationMixer. Đi bộ theo quãng đường nên chân không trượt; vẫy tay, giơ tay reo, vỗ tay, nhảy, cầm mic, vẫy cờ, nắm tay vòng tròn ghi đè lên xương bằng code; vẫn nhìn camera, nghiêng khi rẽ, cầm bóng bay / vòng tay phát sáng.
- Tải GLB lỗi → tự dùng người dựng bằng code như cũ (`characters.js`), cảnh vẫn chạy.

### Sửa
- Máy yếu (`tier-low`): chỉ tải 6 model, ít người hơn (hệ số đám đông 0,45 → 0,35, người đi trên đường 8 → 6).
- Vòng tròn nắm tay (Hoà Sắc) rộng hơn cho vừa dáng chibi.
- **Bình chọn – bảng vinh danh** (`stage.html`): người trong Top N nhưng không lên bục giờ hiện thành danh sách dọc bên phải (bục 70% : danh sách 30%) thay vì dàn ngang dưới bục (tên bị cắt). Hàng giữ cỡ cố định, nhiều người thì khung bên phải có thanh cuộn; điện thoại dọc: bục giữ nguyên chiều cao, danh sách bên dưới, cuộn xuống.
- **Màn hình bình chọn trên điện thoại**: nút VI | EN chuyển xuống góc dưới trái, cạnh nút toàn màn hình (trước ở góc trên phải, đè lên KV).
- Các mục Sửa ở trên không đổi rules (nhưng mục Thêm về bình chọn cùng ngày **cần Publish lại rules**).

## 2026-12-08

### Thêm
- **Cảnh 3D: nhân vật mới biết đi lại.** Người tỉ lệ cân đối (nam/nữ, sơ mi, vest, váy, áo dài, nhiều kiểu tóc, kính, nhiều màu da) có khung xương; động tác đi, vẫy, giơ tay reo, vỗ tay, nhảy, nắm tay, cầm mic, vẫy cờ. Mỗi người chỉ 2 draw call (SkinnedMesh + viền).
- Người **lang thang trên mỗi đảo** (né bục, sân khấu, cây, né nhau), người **đi dạo theo nhóm trên con đường** (`PathWalkers`), **robot Key Moment lăn quanh** đảo Sắc Xuân và dừng chào mỗi vòng (mắt LED chớp / cười). File mới `assets/js/world/walkers.js`.
- **Cây cỏ** (`assets/js/world/plants.js`): cây hoa đa sắc làm lại, cây tán tròn, cây thông gắn đèn, bụi cây, luống hoa, cỏ; lá và cỏ đung đưa theo gió bằng shader.

### Sửa
- **Nhân vật người phong cách tả thực** (theo ảnh mẫu): tỉ lệ ~7,5 đầu, mặt người thật (mắt hạnh, nếp mí, mũi, môi tự nhiên), tóc tỉa sát hai bên / tóc dài thẳng không còn khối hoạt hình. Đồ thường ngày: áo thun, sơ mi caro, blouse + quần jean (vân denim, gấu xắn, túi sau), váy liền, áo thun + chân váy midi; giữ sơ mi, vest, váy dạ tiệc, áo dài. Giày boot da, sneaker trắng, giày da, búp bê, gót thấp. Chất liệu denim / caro / vải thun vẽ bằng shader (không thêm file ảnh). Dáng đứng riêng: đan tay trước bụng, đút tay túi quần; tay đánh nhẹ hơn khi đi. Bản ở xa dùng chung tỉ lệ + chất liệu nên không "nhảy" khi đổi.
- **Nhân vật người chi tiết hơn** (khi ở gần camera; ở xa vẫn dùng bản đơn giản để giữ FPS): đầu nắn có cằm, gò má; mặt kiểu hoạt hình 3D (mắt có lòng trắng, tròng, đồng tử, chấm sáng, viền mi, lông mày cong, mũi, môi); tóc chia lọn có vệt sáng, mái, đuôi tóc; bàn tay có ngón; tay chân liền một khối gập mềm ở khuỷu, gối.
- **Chuyển động mượt hơn**: chuyển động tác bằng lò xo, đi ↔ đứng hoà theo tốc độ (tăng / giảm tốc dần, quay người mượt, nghiêng khi rẽ), dáng đi có gót chạm – đẩy mũi; chớp mắt, nhìn về camera, mở miệng khi reo / nói, đuôi tóc lắc theo quán tính, cử chỉ vặt khi đứng (xem đồng hồ, vuốt tóc, nhìn quanh).
- **Con đường**: mặt lát gạch, 6 làn cầu vồng có mũi tên chạy, bó vỉa đèn chấm, dải cỏ hoa, cột đèn treo cờ đuôi nheo; đường tự lượn vòng ngoài các đảo.
- **Sân khấu**: đảo thành bệ cao có mặt sàn hoa văn, đèn chấm quanh thân, bậc lên; bục lục giác (Bản Sắc), bệ chữ TERUMO (Hoà Sắc), truss lưới + loa line-array + đèn moving-head (Tỏa Sắc), chân đế cổng chào + lễ tân (cổng chào).
- Máy yếu (`tier-low`): bỏ viền nhân vật, tắt gió, ít người và ít cỏ hơn.
- Rules không đổi, không cần Publish.

## 2026-12-06

### Thêm
- **Bình chọn không giới hạn số người** (bỏ giới hạn 10). Ảnh chia nhiều doc `media/images`, `images-1`…; lưới chờ trên màn hình chính tự thu nhỏ theo số hàng.
- **"Trên bục"**: admin chọn bao nhiêu người đầu của Top N đứng trên bục có cột ở bảng vinh danh (`barN`, mặc định 3). Hạng 1 ở giữa, toả ra hai bên; cột cao theo số phiếu; hạng từ 4 có huy chương trắng. Không cần publish rules (chỉ sửa comment).
- **Bình chọn: bật / tắt yêu cầu MSNV** cho từng cuộc (`requireMsnv`, mặc định bật; cuộc cũ coi như bật). Tắt: ai có link / QR cũng bầu được, không có màn nhập MSNV, mỗi máy (uid ẩn danh) 1 phiếu; CSV ghi mã máy. **Cần Publish lại `firestore.rules`** (`voteOk`).
- **Sửa phiếu bình chọn**: admin chỉnh tay số phiếu hiển thị của từng người (lưu dạng cộng/trừ `adjust` trong `polls/{id}`, phiếu mới vẫn cộng tiếp), có nút *Về số phiếu thật*; CSV ghi cả số hiển thị, phiếu thật, phần chỉnh.
- **Màn hình chính (`stage.html`) công khai**, không cần đăng nhập. Máy admin (trang Quản trị đang mở, hoặc stage trên trình duyệt đã đăng nhập admin) tổng hợp phiếu vào `polls/{id}/media/results` (`assets/js/vote/tally.js`); màn hình chỉ đọc doc này, phiếu từng người vẫn chỉ admin đọc. Thêm nút *Chép link màn hình*. Không cần publish lại rules (chỉ sửa comment).
- **Trang Quản trị** (đổi tên từ "Quản trị mini game"): menu thiết lập bên trái (Nhân viên, Bảng điểm, Câu hỏi Đố vui, Bình chọn, Quản trị viên), nội dung hiện bên phải, nhớ mục bằng `#hash`; trên điện thoại menu thành thanh cuộn ngang. Danh sách bình chọn tự tải khi đăng nhập.
- **Bình chọn trên sân khấu** (kiểu Kahoot). **Cần bật Authentication → Anonymous và Publish lại `firestore.rules`.**
  - `admin.html` → mục *Bình chọn*: tạo / sửa nhiều cuộc (≤ 10 người, ảnh + tên/nickname, chọn 1..N người, Top N, giờ mở/đóng), Mở ngay / Đóng ngay, chép link, xuất CSV, xoá phiếu, xoá cuộc. Ảnh tự cắt vuông 360px, lưu trong Firestore.
  - `stage.html` (màn hình chính, cần Gmail admin): lưới ảnh + QR góc dưới (bấm phóng to, tải PNG, chia sẻ) → cột liquid realtime mỗi người một màu → bảng vinh danh Top N.
  - `vote.html` (điện thoại, VI/EN): quét QR, nhập MSNV, chọn, xác nhận; gửi rồi không đổi được.
  - Rules mới: `polls/{id}` (+ `media`, `votes/{msnv}`, `voters/{uid}`): chỉ nhận phiếu trong giờ mở, MSNV có thật, 1 phiếu / MSNV, 1 MSNV / máy / cuộc.
  - Thư viện mới: qrcode-generator 2.0.4 (CDN).

### Sửa
- Trang Quản trị chiếm toàn bộ bề ngang màn hình; ô chữ trong các bảng được xuống dòng nên không còn thanh cuộn ngang trên laptop/PC.
- Đăng nhập trang Quản trị / mini game trên điện thoại khi mở link từ **Zalo, Messenger…** báo lỗi Firebase "missing initial state" (trình duyệt nhúng chặn cửa sổ đăng nhập Google). Nay hai trang nhận biết trình duyệt nhúng (`assets/js/inapp.js`), hiện hướng dẫn mở bằng Chrome/Safari kèm nút **Mở bằng Chrome** (Android) và **Chép link**, khoá nút đăng nhập Google. Trang Quản trị báo lỗi đăng nhập bằng tiếng Việt. Không cần publish rules.
- Mini game / admin coi phiên đăng nhập ẩn danh (của trang bình chọn) là chưa đăng nhập.

## 2026-12-05

### Thêm
- **Đổi toàn bộ trang sang concept "TURN UP THE COLORS · Góp Sắc Thành Xuân"** (theo bộ Canva của agency), thay chủ đề Tết Đinh Mùi.
  - Hệ màu sáng: trời xanh, dải cầu vồng, 5 sắc (Tiên Phong `#ff3131`, Lạc Quan `#ffd447`, Hoà Hợp `#2eb34a`, Kiến Tạo `#1e88e5`, Thấu Cảm `#9b4dff`); font tiêu đề Montserrat 900 italic. Bảng màu JS dùng chung ở `assets/js/world/palette.js`.
  - Landing: 8 điểm dừng (hero, 4 chương Bản Sắc / Hoà Sắc / Tỏa Sắc / Sắc Xuân, chương trình, mini game, hẹn gặp). Cảnh 3D mới trong `assets/js/world/chapters.js` (thay `cities.js`): đường cầu vồng, vân tay đa sắc, bục 5 sắc, khối chữ TERUMO, sân khấu LED + cúp, robot vân tay "READY FOR 2027", cổng chào. Pháo hoa 5 sắc hiện rõ trên nền trời sáng.
  - Thông tin sự kiện và chương trình theo 4 chương (16:30–20:30, 15/01/2027, sân ngoài trời nhà máy, KCN Long Đức). Bỏ đếm ngược Tết.
  - Chỗ đặt ảnh key visual: `assets/img/kv.jpg`, `assets/img/kv-title.png` (chưa có thì dùng chữ/nền CSS).
- **Phương án cho thiết bị/OS cũ**: phân 3 mức `tier-full` / `tier-low` / `lite` ngay trong `<head>`. Bản `lite` (trình duyệt thiếu import map hoặc WebGL2, máy yếu, bật giảm chuyển động, hoặc `?lite`) bỏ 3D, hiện nền KV tĩnh và đủ nội dung. 3D tách sang `assets/js/scene.js`, tải động; tải lỗi thì tự về nền tĩnh; FPS thấp thì tự tắt bloom. `?3d` ép bật 3D.

### Sửa
- Sau khi deploy, máy còn file cũ trong cache (GitHub Pages giữ 10 phút, Ctrl+F5 không làm mới module tải động) thì 3D không chạy hoặc game không mở. Nay trang tự làm mới cache và tải lại 1 lần (`assets/js/fresh.js`). Không cần publish lại rules.
- Mini game: nạp xong file game rồi mới mở phiên chơi, để lỗi tải file không làm mất lượt Đố vui.
- Mini game đổi giao diện theo concept mới, **giữ nguyên `id`, điểm tối đa, luật chấm: không cần Publish lại rules.**
  - *Hứng lì xì* → **Hứng sắc màu** 🎨 (giọt màu +1, giọt cầu vồng +3, vệt mực −2; vẫn 30 giây, tối đa 64).
  - *Đố vui* → **Đố vui Sắc Xuân** (giữ kho câu hỏi).
  - *Lật thẻ*: 8 biểu tượng sắc màu/sự kiện, mặt lưng cầu vồng, viền theo sắc.
  - *Bắn cung*: bia vòng 5 sắc, trời sáng, bóng bay và confetti thay đèn lồng, hoa đào.
  - Trang mini game và admin dùng màu/font mới.
- `index.html`: bỏ thẻ `</ul></li></ul>` thừa ở danh sách tags; `minigame.html`: chữ dự phòng "3 trò chơi" → 4.

### Tài liệu
- README: mục *Thiết bị cũ*, *Ảnh key visual*, *Màu sắc*, *Hứng sắc màu*; cập nhật bảng cấu trúc.
- **Cần BTC xác nhận**: các số liệu lấy từ Canva là bản đề xuất của agency (ngày giờ, địa điểm, chương trình, dress code); mã màu sắc Thấu Cảm (Canva ghi trùng `#ff3131`, đang tạm dùng tím). Nhạc nền "Xuân ơi xuân đã về" chưa đổi.

## 2026-10-30

### Thêm
- **Game thứ 4: Bắn cung 🏹** (`assets/js/minigame/archery.js`). 5 mũi tên, chạm-kéo để nhắm, thả để bắn; hồng tâm 10 điểm giảm dần ra ngoài, trượt 0; gió ngẫu nhiên mỗi mũi; tối đa 50 điểm, cộng vào tổng điểm Top 10.
  - `firestore.rules`: trần 50 điểm, chơi tối thiểu 6 giây, tổng điểm tính thêm `archery` (doc cũ thiếu field coi như 0). **Cần Publish lại rules trên Firebase Console trước khi đưa code lên**, nếu không lượt Bắn cung sẽ bị từ chối.
  - Trang quản trị: thêm cột *Bắn cung* ở bảng điểm và file CSV.
  - Giao diện Bắn cung làm lại: góc nhìn người bắn, cảnh trời–núi–cây–bãi cỏ phong cách flat (thêm hoa đào, đèn lồng), camera tiến vào bia khi nhắm (phối cảnh 3D, parallax), mũi tên bay xa dần, huy hiệu gió, ô điểm từng mũi, hiệu ứng hồng tâm. Kéo tương đối để di chuyển tâm ngắm. Chạy trên điện thoại, tablet (cả xoay ngang) và máy tính. Không đổi luật, không cần publish lại rules.
  - Bắn cung, cảm giác bắn: lúc kéo dây cây cung trượt ra khỏi khung hình, chỉ còn đầu mũi tên và tâm ngắm, bia giữ nguyên cỡ; khi thả, camera đuổi theo mũi tên tới bia (bia to dần). Mũi tên bay ~1 giây, cong theo gió, vồng lên, thân rung, lông đuôi xoay, có vệt gió; cắm vào thì giá bia giật và đuôi rung. Gió thổi từ mọi hướng (0–360°), đổi hướng ≥ 45° và tốc độ ≥ 1 sau mỗi lượt; huy hiệu gió xoay theo hướng mới. Không cần publish lại rules.
  - Bắn cung, âm thanh (tổng hợp bằng Web Audio, không cần file): tiếng gió nền to/nhỏ theo tốc độ gió và cơn gió giật khi gió đổi, dây căng + gỗ kẽo kẹt suốt lúc kéo, tiếng "tưng" khi thả, tiếng vút theo đường bay (lệch trái/phải), tiếng phập khi cắm + đuôi rung "boing", gõ gỗ khi trúng giá ngoài vòng, "ồ…" khi trượt, chuông + vỗ tay khi trúng hồng tâm, tiếng lắp tên khi sang lượt mới.
- **Trang quản trị: cấp / thu hồi quyền admin** (mục *Quản trị viên*), không cần vào Firebase Console.
  - Thêm admin bằng Gmail, xem danh sách admin (ai thêm, lúc nào), xoá quyền.
  - Không tự xoá quyền của chính mình được, nên luôn còn ít nhất một admin.
  - Chỉ admin gốc (tạo tay trong Console, không có `addedBy`) mới thêm / xoá được admin. Admin thêm qua trang quản trị có đầy đủ quyền khác nhưng không thêm / xoá được admin.
  - `firestore.rules`: admin được `list` trong `admins`; chỉ admin gốc được `create` / `delete`. **Cần Publish lại rules trên Firebase Console.**
- **Trang quản trị: sửa / xoá nhân viên**, không cần vào Firebase Console.
  - Tra cứu MSNV: sửa họ tên tại chỗ, nút *Xoá nhân viên* (dùng cho cả người chưa liên kết Gmail).
  - Mục mới *Danh sách nhân viên*: tải toàn bộ, lọc theo MSNV/họ tên, xem Gmail đã liên kết, nút *Sửa* / *Xoá* từng dòng.
  - Sửa tên sẽ cập nhật luôn tên trên bảng điểm. Xoá người đã liên kết thì xoá luôn tài khoản liên kết và điểm (có hộp xác nhận).
- Chuyển ngôn ngữ **Tiếng Việt / English** (nút VI | EN góc dưới bên phải) cho landing page và mini game, kèm bản tiếng Anh của kho câu hỏi Đố vui (`85291b6`).
- Nhạc nền cho mini game `assets/audio/nhac-nen-games.mp3` (`6ab7db3`).

### Sửa
- Admin gốc thấy nút *Xoá quyền* nhưng không xoá được: `firestore.rules` gọi `data.has('addedBy')`, mà Map trong Rules không có `has()` nên rule luôn từ chối. Đổi sang `'addedBy' in data`.

### Tài liệu
- README: thêm mục *Quản lý nhân viên* (nạp CSV chỉ cần người mới, sửa/xoá trong admin).

## Trước đó

- `8132b88` Sửa màn hình mini game: ẩn khung game cho đến khi bắt đầu chơi, hiện nút đăng nhập khi chưa đăng nhập.
- `498be2e` Làm lại mini game: sảnh gọn hơn, popup luật chơi, âm thanh, kho 155 câu Đố vui với giới hạn lượt mỗi ngày.
- `5d8330c` Cấu hình Firebase web app.
- `685f0b3` Pháo hoa: chạm vào nửa trên màn hình (bầu trời), chạy ổn trên cả cảm ứng và chuột.
