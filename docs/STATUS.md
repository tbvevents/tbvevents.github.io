# Trạng thái dự án

_Cập nhật lần cuối: 2026-12-05_

## Đang làm dở
- (không có) — vừa đổi toàn bộ trang sang concept **Turn Up The Colors · Góp Sắc Thành Xuân**.

## Hiện trạng
- Landing page 3D 8 điểm dừng (hero, 4 chương Bản Sắc / Hoà Sắc / Tỏa Sắc / Sắc Xuân, chương trình, mini game, hẹn gặp), Top 10 realtime, nhạc nền, pháo hoa chạm bầu trời.
- Phân hạng thiết bị `tier-full` / `tier-low` / `lite` (bản `lite` không 3D, nền KV tĩnh); `?lite`, `?3d` để thử.
- Mini game: 4 game (Hứng sắc màu 64đ [id `lixi`], Đố vui Sắc Xuân 100đ – 3 lượt/ngày, Lật thẻ 100đ, Bắn cung 50đ), đăng nhập Gmail + nhận MSNV.
- Admin: nạp CSV, sửa/xoá nhân viên, gỡ liên kết, loại kết quả, xuất CSV, duyệt kho câu hỏi, quản lý admin (chỉ admin gốc thêm/xoá).
- Song ngữ VI/EN cho landing + mini game.

## Việc gần đây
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
- Composite index `scores (total desc, updatedAt asc)` cần có cho Top 10.
