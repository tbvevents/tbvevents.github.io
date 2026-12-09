# Trạng thái dự án

_Cập nhật lần cuối: 2026-12-09_

## Đang làm dở
- **Trang bình chọn**: code xong, đã thử giao diện bằng dữ liệu giả. **Chưa chạy thật với Firebase**: chờ bật Anonymous Auth + Publish rules, rồi thử đầu-cuối (tạo cuộc → stage không đăng nhập → bầu từ 2–3 điện thoại → số trên stage tăng khi trang Quản trị đang mở → Sửa phiếu → đóng → Top N).

## Hiện trạng
- Landing page 3D 8 điểm dừng (hero, 4 chương Bản Sắc / Hoà Sắc / Tỏa Sắc / Sắc Xuân, chương trình, mini game, hẹn gặp), Top 10 realtime, nhạc nền, pháo hoa chạm bầu trời.
- Phân hạng thiết bị `tier-full` / `tier-low` / `lite` (bản `lite` không 3D, nền KV tĩnh); `?lite`, `?3d` để thử.
- Mini game: 4 game (Hứng sắc màu 64đ [id `lixi`], Đố vui Sắc Xuân 100đ – 3 lượt/ngày, Lật thẻ 100đ, Bắn cung 50đ), đăng nhập Gmail + nhận MSNV.
- Bình chọn sân khấu: `admin.html` (mục Bình chọn) → `stage.html` (màn hình chính) + `vote.html` (điện thoại, MSNV, đăng nhập ẩn danh).
- Admin: nạp CSV, sửa/xoá nhân viên, gỡ liên kết, loại kết quả, xuất CSV, duyệt kho câu hỏi, quản lý admin (chỉ admin gốc thêm/xoá).
- Song ngữ VI/EN cho landing + mini game.

## Việc gần đây
- 2026-12-09 Bình chọn: Tổng số phiếu tối đa, Tự bù phiếu 5s cuối (tuỳ chọn, mặc định tắt), nền KV + CSS tuỳ chỉnh cho màn hình chính. **Cần Publish lại rules.** Đã thử thuật toán chia phiếu bù bằng Node; **chưa thử đầu-cuối với Firebase** (gộp vào lần thử bình chọn thật).
- 2026-12-09 Bảng vinh danh: bục bên trái 70%, người ngoài bục danh sách dọc bên phải 30% (nhiều người thì cuộn); điện thoại dọc cuộn xuống; nút VI | EN trên điện thoại xuống góc dưới trái. Rules không đổi.
- 2026-12-09 Nhân vật người đổi sang chibi GLB (Kenney Mini Characters, CC0, ~1 MB, `chibi.js`); tải lỗi thì dùng người dựng bằng code. Rules không đổi. Thử Chrome desktop 114–144 FPS; **chưa thử điện thoại thật**.
- 2026-12-08 Nhân vật người phong cách tả thực theo ảnh mẫu (áo thun / caro / blouse + jean, váy, boot, sneaker; mặt + tóc người thật; dáng đan tay, đút túi). Rules không đổi. Thử Chrome desktop 100–145 FPS.
- 2026-12-08 Nhân vật người chi tiết hơn (mặt hoạt hình 3D, tóc lọn, ngón tay; bản chi tiết chỉ khi gần camera) + chuyển động mượt (lò xo, tăng/giảm tốc, chớp mắt, nhìn camera). Rules không đổi. Thử trên Chrome desktop (105–144 FPS).
- 2026-12-08 Cảnh 3D làm lại asset: người có khung xương đi lại (lang thang trên đảo, đi dạo trên đường), robot lăn quanh, cây cỏ có gió, con đường lát gạch + cột đèn, bệ sân khấu / truss / loa. Rules không đổi. Đã thử trên Chrome desktop (110–145 FPS); **chưa thử điện thoại thật**.
- 2026-12-06 Bình chọn không giới hạn số người, ô "Trên bục" (số cột bảng vinh danh); trang Quản trị toàn màn hình. Rules chỉ đổi comment.
- 2026-12-06 Bình chọn: bật/tắt yêu cầu MSNV cho từng cuộc (tắt = mỗi máy 1 phiếu). **Cần Publish lại rules.**
- 2026-12-06 Bình chọn: stage công khai (máy admin tổng hợp phiếu → `media/results`), admin sửa tay số phiếu (`adjust`); trang Quản trị dạng menu trái / nội dung phải. Rules chỉ đổi comment.
- 2026-12-06 Thêm bình chọn sân khấu (`vote.html`, `stage.html`, `assets/js/vote/*`, rules `polls`). Cần bật Anonymous + Publish rules.
- 2026-12-05 Đổi concept Turn Up The Colors: hệ màu/font, cảnh 3D 4 chương (`chapters.js`), tách `scene.js` + bản `lite`, giao diện mini game. Rules không đổi.
- 2026-10-30 Bắn cung: âm thanh, camera đuổi mũi tên, giao diện góc nhìn người bắn; thêm game.
- 2026-10-30 Admin: sửa lỗi `data.has()` → `'addedBy' in data` trong rules (`8d9c656`).

## Việc tiếp theo
1. BTC xuất ảnh KV từ Canva → `assets/img/kv.jpg`, `assets/img/kv-title.png`.
2. BTC xác nhận số liệu agency (ngày giờ, địa điểm, chương trình, dress code) và mã màu sắc Thấu Cảm (Canva ghi trùng `#ff3131`, đang tạm `#9b4dff`).
3. Thử trên một iPhone/Android cũ thật (bản `lite`, `tier-low`).
4. Xử lý các mục trong "Vấn đề đã biết" (chờ người dùng quyết).

## Vấn đề đã biết
- **Lệch giờ mở game** (từ 2026-10-30): `GAMES.openAt` = `2026-10-28T00:00+07:00` nhưng `gameOpen()` trong `firestore.rules` mở từ **01/11/2026 00:00 giờ VN**. Hiện đã qua mốc nên không còn ảnh hưởng, nhưng nên thống nhất.
- Nhạc nền landing vẫn là "Xuân ơi xuân đã về" (`assets/audio/xuan-oi-xuan-da-ve.mp3`), có thể không hợp concept mới.
- Kho câu hỏi Đố vui vẫn theo chủ đề Tết/ba miền (giữ theo lựa chọn).
- `quiz.js` dùng `||=` nên Đố vui cần iOS 14+.

## Lưu ý triển khai
- Rules có trần điểm Bắn cung (50) + `minSeconds` 6s: phải **Publish rules trên Firebase Console** nếu chưa làm. (Chưa xác nhận đã publish.) Lần đổi concept này không sửa rules.
- TODO trong `config.js`: `rsvpUrl` (đang trống → nút đăng ký bị tắt).
- Bình chọn: bật **Authentication → Anonymous**; publish rules có `polls`. Hạn mức Spark sát nếu 1.500 người × nhiều cuộc cùng ngày mini game.
- Composite index `scores (total desc, updatedAt asc)` cần có cho Top 10.
