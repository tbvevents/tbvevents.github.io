// Bảng màu concept "TURN UP THE COLORS" dùng chung cho three.js và canvas (mini game).
// Giữ khớp với các biến --c-* trong assets/css/style.css.

/** 5 sắc tính cách của nhân sự Terumo, theo bộ key visual. */
export const SAC = {
  tienPhong: '#ff3131', // Dám nghĩ – dám làm
  lacQuan: '#ffd447',   // Tích cực – lạc quan
  hoaHop: '#2eb34a',    // Tận tâm – thấu hiểu
  kienTao: '#1e88e5',   // Sáng tạo – chính xác
  thauCam: '#9b4dff',   // Truyền cảm hứng (Canva ghi trùng #ff3131 — tạm dùng tím, chờ BTC xác nhận)
};
export const FIVE = [SAC.tienPhong, SAC.lacQuan, SAC.hoaHop, SAC.kienTao, SAC.thauCam];

/** Dải cầu vồng 6 màu của KV (đỏ → tím). */
export const RAINBOW = ['#ff3131', '#ff8a1f', '#ffd447', '#2eb34a', '#1e88e5', '#9b4dff'];
/** Thêm hồng + xanh ngọc cho những thứ cần nhiều màu (confetti, bóng bay…). */
export const PARTY = [...RAINBOW, '#ff3d9a', '#22d3ee'];
/** 10 màu cho 10 ứng viên trang bình chọn (mỗi người một màu, theo thứ tự admin nhập). */
export const VOTE = [...PARTY, '#14b8a6', '#6366f1'];

export const INK = '#142850';
export const WHITE = '#ffffff';
export const SKIN = '#ffd9b8';

/** Bầu trời ban ngày, sáng dần xuống chân trời. */
export const SKY = { top: '#1668e8', mid: '#5cb8ff', horizon: '#e9f6ff' };
export const FOG = '#bfe4ff';
export const GROUND = '#dff0ff';
