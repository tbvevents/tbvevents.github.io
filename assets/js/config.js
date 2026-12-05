// ⚙️ Event details — edit here, the page fills itself from these values.
// Values marked TODO are placeholders: replace them with the confirmed information.
// 🌐 Chữ hiển thị viết dạng { vi: 'Tiếng Việt', en: 'English' } để người dùng chuyển ngôn ngữ được.
//    Một chuỗi thường (không có vi/en) vẫn dùng được: nó sẽ hiện giống nhau ở cả hai ngôn ngữ.
export const EVENT = {
  name: 'Year End Party 2026',
  company: { vi: 'Terumo BCT Việt Nam', en: 'Terumo BCT Vietnam' },
  // Concept của đêm tiệc (theo bộ KV "TURN UP THE COLORS")
  theme: { vi: 'Góp Sắc Thành Xuân', en: 'Colors Together, Spring Forever' },

  // Theo đề xuất của agency (bộ Canva) — BTC xác nhận lại trước khi công bố
  partyDate: '2027-01-15T16:30:00+07:00',
  partyDateLabel: { vi: 'Thứ Sáu, 15.01.2027 · 16:30 – 20:30', en: 'Friday, 15 Jan 2027 · 4:30 – 8:30 PM' },

  venue: { vi: 'Sân ngoài trời, nhà máy Terumo BCT Việt Nam', en: 'Outdoor grounds, Terumo BCT Vietnam factory' },
  address: { vi: 'KCN Long Đức, Long Thành, Đồng Nai', en: 'Long Duc Industrial Park, Long Thanh, Dong Nai' },

  dressCode: {
    vi: 'Trang phục sắc màu — tự do chọn màu & phong cách; BTC bình chọn bộ đẹp và độc lạ nhất',
    en: 'Wear your colors — any color, any style; the organisers will pick the best and most original outfit',
  },

  // TODO: link to the registration form (Microsoft Forms, Google Forms…). Leave '' to hide the button.
  rsvpUrl: '',

  // Optional: public URL of a Spline scene (Spline → Export → Code → "scene.splinecode").
  // When set, it is shown in the "Chương trình" section. Leave '' to hide.
  splineScene: '',
};

// 🎮 Mini game — Firebase (gói Spark miễn phí). Xem hướng dẫn cài đặt trong README.md.
// Config web app của Firebase là thông tin công khai; bảo mật nằm ở firestore.rules.
// TODO: dán config từ Firebase Console → Project settings → Your apps → Web app. Để trống thì mini game tự ẩn.
export const FIREBASE = {
  apiKey: 'AIzaSyBihIVni2Sz_zJ9DF9wSvXpdm7sKTHjtis',
  authDomain: 'tbv-mini-games.firebaseapp.com',
  projectId: 'tbv-mini-games',
  appId: '1:211721936171:web:2a1f1ab70a9f83b1dc396e',
};

// ⚠️ Thời gian và trần điểm cũng được ghi cứng trong firestore.rules — sửa ở đây thì sửa cả bên đó.
export const GAMES = {
  openAt: '2026-10-28T00:00:00+07:00',
  closeAt: '2027-01-15T00:00:00+07:00',
  closeLabel: { vi: '23:59 ngày 14.01.2027', en: '23:59 on 14 Jan 2027' },
  // true: hiện MSNV dạng 12***8 trên bảng xếp hạng
  maskMsnv: false,
  // số lượt Đố vui mỗi ngày (giờ VN) — giữ khớp với quizDailyPlays() trong firestore.rules
  quizDailyPlays: 3,
  list: [
    {
      // id 'lixi' giữ nguyên vì là tên trường điểm trong Firestore
      id: 'lixi', icon: '🎨', max: 64,
      title: { vi: 'Hứng sắc màu', en: 'Catch the Colors' },
      short: { vi: 'Sắc màu', en: 'Colors' },
      rules: {
        vi: [
          'Kéo/chạm ngón tay (hoặc phím ← →) để di chuyển thùng sơn.',
          'Giọt màu +1 điểm, giọt cầu vồng +3 điểm.',
          'Né vệt mực xám: hứng trúng bị −2 điểm.',
          'Thời gian 30 giây, tối đa 64 điểm.',
        ],
        en: [
          'Drag your finger (or use the ← → keys) to move the paint bucket.',
          'A color drop is +1 point, a rainbow drop is +3 points.',
          'Dodge the grey ink blots: catching one costs −2 points.',
          '30 seconds on the clock, 64 points maximum.',
        ],
      },
    },
    {
      id: 'quiz', icon: '💡', max: 100,
      title: { vi: 'Đố vui Sắc Xuân', en: 'Spring Colors Quiz' },
      short: { vi: 'Đố vui', en: 'Quiz' },
      rules: {
        vi: [
          '10 câu hỏi ngẫu nhiên, mỗi câu 15 giây.',
          'Trả lời đúng được 5 điểm.',
          'Thưởng tốc độ tối đa 5 điểm: trả lời càng nhanh càng nhiều. Tối đa 100 điểm.',
          'Mỗi ngày 3 lượt; thoát giữa chừng vẫn tính 1 lượt.',
        ],
        en: [
          '10 random questions, 15 seconds each.',
          'A correct answer scores 5 points.',
          'Speed bonus of up to 5 points: the faster you answer, the more you get. 100 points maximum.',
          '3 plays per day; quitting midway still counts as 1 play.',
        ],
      },
    },
    {
      id: 'memory', icon: '🌈', max: 100,
      title: { vi: 'Lật thẻ ghép đôi', en: 'Memory Match' },
      short: { vi: 'Lật thẻ', en: 'Memory' },
      rules: {
        vi: [
          'Lật 2 thẻ mỗi lượt, ghép đủ 8 cặp biểu tượng sắc màu.',
          'Càng ít lượt lật, càng nhanh thì càng nhiều điểm.',
          'Giới hạn 90 giây; hết giờ được 4 điểm mỗi cặp đã ghép.',
          'Tối đa 100 điểm.',
        ],
        en: [
          'Flip 2 cards per turn and match all 8 pairs of color symbols.',
          'The fewer flips and the faster you are, the more points you earn.',
          '90 seconds limit; when time runs out you get 4 points per matched pair.',
          '100 points maximum.',
        ],
      },
    },
    {
      id: 'archery', icon: '🎯', max: 50,
      title: { vi: 'Bắn cung', en: 'Archery' },
      short: { vi: 'Bắn cung', en: 'Archery' },
      rules: {
        vi: [
          'Bạn có 5 lượt bắn, mỗi lượt 10 giây.',
          'Chạm vào màn hình, kéo để di chuyển tâm ngắm và thả tay để bắn.',
          'Hồng tâm 10 điểm, giảm dần ra các vòng ngoài. Ra ngoài bia hoặc trượt: 0 điểm.',
          'Cẩn thận với gió: đổi hướng và tốc độ sau mỗi lượt, có thể thổi từ mọi phía! Tối đa 50 điểm.',
        ],
        en: [
          'You have 5 shots, 10 seconds each.',
          'Touch the screen, drag to move the crosshair and release to shoot.',
          'The bullseye is 10 points, fewer for each ring outward. Outside the target or a miss: 0 points.',
          'Watch out for the wind: its direction and speed change after every shot, and it can blow from any side! 50 points maximum.',
        ],
      },
    },
  ],
};

// Chương trình theo 4 chương của concept (đề xuất của agency — BTC xác nhận lại).
// tone: màu của mốc trên timeline (red | yellow | green | blue | purple | pink).
export const AGENDA = [
  {
    time: '16:30', tone: 'blue',
    chapter: { vi: 'Chương 1 · Bản Sắc', en: 'Chapter 1 · True Colors' },
    title: { vi: 'Chào đón sắc màu', en: 'Welcome to the colors' },
    desc: { vi: 'Check-in nhận vòng tay phát sáng, 5 điểm chạm chụp ảnh, hội chợ game welcome', en: 'Check in for your glow bracelet, 5 photo spots and the welcome game fair' },
  },
  {
    time: '17:30', tone: 'green',
    chapter: { vi: 'Chương 2 · Hoà Sắc', en: 'Chapter 2 · Colors Unite' },
    title: { vi: 'Khởi động sắc màu', en: 'Colors on stage' },
    desc: { vi: 'Opening Show, Lookback 2026 và thông điệp từ Ban Lãnh đạo', en: 'Opening show, Lookback 2026 and a message from the Board of Directors' },
  },
  {
    time: '18:40', tone: 'yellow',
    chapter: { vi: 'Chương 3 · Tỏa Sắc', en: 'Chapter 3 · Colors Shine' },
    title: { vi: 'Vinh danh "Sắc Màu Tỏa Sáng"', en: '"Shining Colors" awards' },
    desc: { vi: 'Tri ân và vinh danh cá nhân xuất sắc, Key Moment "Chạm để kích hoạt 2027"', en: 'Honouring outstanding colleagues and the key moment "Touch to activate 2027"' },
  },
  {
    time: '19:35', tone: 'red',
    chapter: { vi: 'Chương 4 · Sắc Xuân', en: 'Chapter 4 · Colors of Spring' },
    title: { vi: 'Bùng nổ sắc màu', en: 'Colors explode' },
    desc: { vi: 'Nâng ly, ca sĩ & DJ, Lucky Draw và video "Bản sắc Terumo 2027". Kết thúc 20:30', en: 'A toast, live music & DJ, the lucky draw and the "Terumo 2027" video. Ends at 8:30 PM' },
  },
];
