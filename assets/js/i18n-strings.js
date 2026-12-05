// Toàn bộ chữ hiển thị cho giao diện, mỗi dòng là một cặp [Tiếng Việt, English].
// Sửa nội dung: tìm đúng key, sửa phần tương ứng. Có thể dùng {tên} làm chỗ điền giá trị.
// Chữ trong HTML (index.html, minigame.html) chỉ là bản dự phòng khi JS chưa chạy — bản chính thức nằm ở đây.
// Nội dung sự kiện (ngày giờ, địa điểm, chương trình, luật chơi) nằm trong config.js dưới dạng { vi, en }.
// Họ tên người chơi, MSNV và email lấy từ dữ liệu nên không bao giờ bị dịch.
export const S = {
  /* ───────── dùng chung ───────── */
  'music.on': ['Bật nhạc nền', 'Turn background music on'],
  'music.off': ['Tắt nhạc nền', 'Turn background music off'],
  'music.toggle': ['Bật/tắt nhạc nền', 'Toggle background music'],
  'sky.hint': ['Chạm vào bầu trời (nửa trên màn hình) để bắn pháo hoa ✦', 'Tap the sky (top half of the screen) to launch fireworks ✦'],

  /* ───────── landing page (index.html) ───────── */
  'meta.title': ['Turn Up The Colors · Year End Party 2026 · Terumo BCT Việt Nam', 'Turn Up The Colors · Year End Party 2026 · Terumo BCT Vietnam'],
  'meta.desc': [
    'Year End Party 2026 của Terumo BCT Việt Nam — TURN UP THE COLORS · Góp Sắc Thành Xuân. Một đêm gala ngoài trời, nơi 1.400 thành viên cùng bật sắc.',
    'Year End Party 2026 of Terumo BCT Vietnam — TURN UP THE COLORS. An open-air gala night where 1,400 colleagues show their true colors.',
  ],
  'meta.ogDesc': ['TURN UP THE COLORS · Góp Sắc Thành Xuân — mỗi người một sắc màu, cùng nhau bùng nổ.', 'TURN UP THE COLORS — everyone brings a color, together we light up the night.'],
  'loader': ['Đang pha màu, chuẩn bị bùng nổ…', 'Mixing the colors, getting ready to light up…'],
  'brand.company': ['Terumo BCT Việt Nam', 'Terumo BCT Vietnam'],
  'brand.register': ['Đăng ký', 'Register'],
  'register.full': ['Đăng ký tham dự', 'Register to attend'],
  'register.soon': ['Form đăng ký sẽ được mở sớm', 'The registration form will open soon'],

  'nav.label': ['Hành trình', 'Journey'],
  'nav.0': ['Turn Up The Colors', 'Turn Up The Colors'],
  'nav.1': ['Bản Sắc', 'True Colors'],
  'nav.2': ['Hoà Sắc', 'Colors Unite'],
  'nav.3': ['Tỏa Sắc', 'Colors Shine'],
  'nav.4': ['Sắc Xuân', 'Colors of Spring'],
  'nav.5': ['Chương trình', 'Agenda'],
  'nav.6': ['Mini game', 'Mini games'],
  'nav.7': ['Hẹn gặp', 'See you'],

  'hero.invite': ['trân trọng kính mời', 'cordially invites you'],
  'hero.tagline': ['Year End Party 2026', 'Year End Party 2026'],
  'hero.lead': [
    'Mỗi người mang một màu sắc riêng, một cá tính riêng. Khi tất cả cùng hội tụ, những sắc màu ấy cộng hưởng thành nguồn năng lượng bùng nổ — một đêm gala ngoài trời, nơi 1.400 thành viên cùng bật sắc.',
    'Everyone brings their own color and personality. When we all come together, those colors add up to an explosion of energy — an open-air gala night where 1,400 colleagues show their true colors.',
  ],
  'chip.time': ['Thời gian', 'Date & time'],
  'chip.venue': ['Địa điểm', 'Venue'],
  'hero.start': ['Bắt đầu hành trình', 'Start the journey'],
  'hero.scroll': ['Cuộn để bật sắc', 'Scroll to turn it up'],

  'ch1.wish': ['01', '01'],
  'ch1.kicker': ['Chương 01', 'Chapter 01'],
  'ch1.title': ['Bản Sắc', 'True Colors'],
  'ch1.sub': ['Mỗi người bước vào đêm tiệc với màu của chính mình', 'Everyone walks in wearing their own color'],
  'ch1.p': [
    'Một cá tính, một dấu ấn không thể thay thế. Nhận vòng tay phát sáng tại cổng check-in, ghé 5 điểm chạm và chọn sắc màu nói lên con người bạn.',
    'One personality, one mark nobody else can leave. Pick up your glow bracelet at check-in, visit the 5 photo spots and choose the color that tells your story.',
  ],
  'ch1.swatches': [
    'Tiên Phong|Lạc Quan|Hòa Hợp|Kiến Tạo|Thấu Cảm',
    'Pioneer|Optimist|Harmony|Creator|Empathy',
  ],

  'ch2.wish': ['02', '02'],
  'ch2.kicker': ['Chương 02', 'Chapter 02'],
  'ch2.title': ['Hoà Sắc', 'Colors Unite'],
  'ch2.sub': ['Các sắc màu đứng cạnh nhau, hội tụ thành một nhà', 'Side by side, our colors become one home'],
  'ch2.p': [
    'Từ màu riêng, mỗi người hòa vào bức tranh chung T-E-R-U-M-O. Opening Show mở màn, cùng nhìn lại hành trình 2026 và lắng nghe thông điệp từ Ban Lãnh đạo.',
    'From our own colors, we blend into one big T-E-R-U-M-O picture. The opening show kicks things off, we look back on 2026 and hear from the Board of Directors.',
  ],
  'ch2.tags': ['Opening Show|Lookback 2026|BOD Speech', 'Opening show|Lookback 2026|BOD speech'],

  'ch3.wish': ['03', '03'],
  'ch3.kicker': ['Chương 03', 'Chapter 03'],
  'ch3.title': ['Tỏa Sắc', 'Colors Shine'],
  'ch3.sub': ['Có những sắc màu bùng nổ nhờ sự cống hiến xuất sắc', 'Some colors burst into light through outstanding work'],
  'ch3.p': [
    'Đêm nay là lúc ghi nhận: vinh danh “Sắc Màu Tỏa Sáng”, tri ân những người đã đồng hành, và Key Moment — chạm vân tay để kích hoạt hành trình 2027.',
    'Tonight is the night to recognise: the “Shining Colors” awards, thanks to those who walked with us, and the key moment — one fingerprint touch to activate 2027.',
  ],
  'ch3.tags': ['Vinh danh|Tri ân|Key Moment', 'Awards|Thank-yous|Key moment'],

  'ch4.wish': ['04', '04'],
  'ch4.kicker': ['Chương 04', 'Chapter 04'],
  'ch4.title': ['Sắc Xuân', 'Colors of Spring'],
  'ch4.sub': ['Cùng nhau xây một mùa xuân tươi sắc màu', 'Together we build a spring full of color'],
  'ch4.p': [
    'Lạc quan, phát triển, chinh phục mục tiêu 2027. Nâng ly, quẩy cùng ca sĩ & DJ, Lucky Draw và video “Bản sắc Terumo 2027” do chính chúng ta kể.',
    'Optimistic, growing, ready to win in 2027. Raise a glass, dance with the singers & DJ, try your luck in the draw and watch the “Terumo 2027” video told in our own words.',
  ],
  'ch4.tags': ['Party|Lucky Draw|Ca sĩ & DJ|READY FOR 2027', 'Party|Lucky draw|Singers & DJ|READY FOR 2027'],

  'prog.kicker': ['05 · Đêm tiệc', '05 · Party night'],
  'prog.title': ['Chương trình', 'Agenda'],
  'prog.sub': ['4 chương — một đêm bùng nổ sắc màu', '4 chapters — one night of exploding colors'],

  'mgs.wish': ['Vui', 'Fun'],
  'mgs.kicker': ['06 · Mini game', '06 · Mini games'],
  'mgs.title': ['Bảng vàng', 'Hall of Fame'],
  'mgs.sub': ['Top 10 cao thủ sắc màu', 'Top 10 color champions'],
  'mgs.play': ['Chơi ngay', 'Play now'],
  'lb.loading': ['Đang tải bảng xếp hạng…', 'Loading the leaderboard…'],
  'lb.note': ['Hạn chót tính điểm: {label}', 'Scoring deadline: {label}'],
  'lb.soon': ['Mini game sẽ mở sớm — hãy quay lại nhé!', 'The mini games will open soon — please come back!'],
  'lb.unavailable': ['Chưa tải được bảng xếp hạng.', 'The leaderboard could not be loaded.'],
  'lb.empty': ['Chưa có ai ghi điểm — hãy là người đầu tiên!', 'No scores yet — be the first!'],

  'rsvp.kicker': ['07 · Hẹn gặp bạn', '07 · See you there'],
  'rsvp.title': ['Đếm ngược đến đêm tiệc', 'Countdown to the party'],
  'cd.d': ['Ngày', 'Days'],
  'cd.h': ['Giờ', 'Hours'],
  'cd.m': ['Phút', 'Minutes'],
  'cd.s': ['Giây', 'Seconds'],
  'dt.time': ['Thời gian', 'Date & time'],
  'dt.venue': ['Địa điểm', 'Venue'],
  'dt.dress': ['Dress code', 'Dress code'],
  'dt.theme': ['Chủ đề', 'Theme'],
  'btn.calendar': ['Thêm vào lịch', 'Add to calendar'],
  'rsvp.wishline': ['Đêm nay bạn sẽ là Sắc nào?', 'Which color will you be tonight?'],
  'footer.hint': ['Chạm / nhấp vào bầu trời (nửa trên màn hình) để bắn pháo hoa ✦', 'Tap / click the sky (top half of the screen) to launch fireworks ✦'],
  'ics.dress': ['Dress code', 'Dress code'],

  /* ───────── chữ trong cảnh 3D ───────── */
  'scene.sign': ['CHÀO MỪNG ĐẾN ĐÊM TIỆC SẮC MÀU', 'WELCOME TO THE NIGHT OF COLORS'],
  'scene.ready': ['TERUMO – READY FOR 2027', 'TERUMO – READY FOR 2027'],

  /* ───────── trang mini game (minigame.html) ───────── */
  'mg.meta.title': ['Mini game · YEP 2026 · Terumo BCT Việt Nam', 'Mini games · YEP 2026 · Terumo BCT Vietnam'],
  'mg.meta.desc': [
    'Mini game Year End Party 2026 · Turn Up The Colors — chơi, ghi điểm và lọt Top 10 cao thủ sắc màu.',
    'Year End Party 2026 mini games · Turn Up The Colors — play, score and make the Top 10 color champions.',
  ],
  'mg.logout': ['Đăng xuất', 'Log out'],
  'mg.login': ['Đăng nhập', 'Log in'],

  'mg.cfg.kicker': ['Mini game', 'Mini games'],
  'mg.cfg.title': ['Sắp mở', 'Opening soon'],
  'mg.cfg.p': ['Mini game đang được chuẩn bị. Hẹn bạn quay lại sớm!', 'The mini games are being prepared. See you back soon!'],
  'mg.cfg.back': ['Về trang sự kiện', 'Back to the event page'],

  'mg.login.kicker': ['Mini game · Turn Up The Colors', 'Mini games · Turn Up The Colors'],
  'mg.login.title': ['Chơi game, bật sắc màu', 'Play games, turn up your colors'],
  'mg.login.intro': [
    '4 trò chơi nhỏ, mỗi trò tính lượt có điểm cao nhất. Tổng điểm cao nhất lọt <b>Top 10</b> trên trang sự kiện.',
    '4 little games, each keeping your best score. The highest totals make the <b>Top 10</b> on the event page.',
  ],
  'mg.login.deadline': ['Hạn chót tính điểm:', 'Scoring deadline:'],
  'mg.login.inapp': [
    'Bạn đang mở trang trong ứng dụng (Zalo, Messenger…). Google không cho đăng nhập ở đây — hãy bấm <b>⋯</b> và chọn <b>Mở bằng trình duyệt</b> (Chrome/Safari).',
    'You’re viewing this page inside an app (Zalo, Messenger…). Google doesn’t allow sign-in here — tap <b>⋯</b> and choose <b>Open in browser</b> (Chrome/Safari).',
  ],
  'mg.login.google': ['Đăng nhập bằng Google', 'Sign in with Google'],
  'mg.login.fine': [
    'Khi tham gia, bạn đồng ý để <b>họ tên và mã số nhân viên</b> của mình hiển thị trên bảng xếp hạng công khai của sự kiện. Gmail chỉ dùng để đăng nhập và không hiển thị.',
    'By taking part, you agree that your <b>name and employee ID</b> are shown on the event’s public leaderboard. Your Gmail is used only to sign in and is never displayed.',
  ],

  'mg.claim.step': ['Bước 2 / 2', 'Step 2 / 2'],
  'mg.claim.title': ['Mã số nhân viên', 'Employee ID'],
  'mg.claim.label': ['Nhập MSNV của bạn (chỉ cần làm một lần)', 'Enter your employee ID (one-time step)'],
  'mg.claim.placeholder': ['VD: 12345', 'e.g. 12345'],
  'mg.claim.check': ['Kiểm tra', 'Check'],
  'mg.claim.youAre': ['Bạn là', 'You are'],
  'mg.claim.id': ['MSNV', 'ID'],
  'mg.claim.fine': [
    'Mỗi MSNV chỉ liên kết được với một Gmail và không đổi lại được (trừ khi BTC hỗ trợ).',
    'Each employee ID can be linked to only one Gmail account and can’t be changed back (unless the organizers help).',
  ],
  'mg.claim.yes': ['Đúng, đó là tôi', 'Yes, that’s me'],
  'mg.claim.no': ['Không phải', 'Not me'],

  'mg.lobby.hello': ['Xin chào', 'Hello'],
  'mg.lobby.id': ['MSNV', 'ID'],
  'mg.lobby.total': ['Tổng điểm', 'Total score'],
  'mg.lobby.rank': ['Hạng', 'Rank'],
  'mg.lobby.choose': ['Chọn trò chơi', 'Choose a game'],
  'mg.lobby.board': ['Xem bảng xếp hạng Top 10 →', 'View the Top 10 leaderboard →'],

  'mg.play.exit': ['✕ Thoát', '✕ Exit'],
  'mg.res.record': ['🎉 Kỷ lục mới!', '🎉 New record!'],
  'mg.res.saving': ['Đang lưu điểm…', 'Saving your score…'],
  'mg.res.best': ['Kỷ lục của bạn:', 'Your best:'],
  'mg.res.again': ['Chơi lại', 'Play again'],
  'mg.res.out': ['Hết lượt hôm nay', 'No plays left today'],
  'mg.res.lobby': ['Về sảnh', 'Back to lobby'],

  'mg.rules.closeAria': ['Đóng và bắt đầu chơi', 'Close and start playing'],
  'mg.rules.kicker': ['Luật chơi', 'How to play'],
  'mg.rules.start': ['Bắt đầu ngay', 'Start now'],

  'mg.closed.notOpen': ['Mini game chưa mở. Hẹn bạn quay lại sớm!', 'The mini games haven’t opened yet. See you back soon!'],
  'mg.closed.ended': ['Đã hết thời gian tính điểm. Cảm ơn bạn đã tham gia!', 'Scoring has ended. Thank you for taking part!'],
  'mg.closed.banned': ['Kết quả của bạn đang được BTC xem xét. Vui lòng liên hệ BTC.', 'Your results are being reviewed by the organizers. Please contact them.'],
  'mg.quiz.left': ['Còn {n} lượt hôm nay', '{n} plays left today'],
  'mg.quiz.left.1': ['Còn {n} lượt hôm nay', '{n} play left today'],
  'mg.quiz.out': ['Hết lượt — mai quay lại', 'No plays left — come back tomorrow'],
  'mg.tile.aria': ['{title} — kỷ lục {best} trên {max}', '{title} — best score {best} out of {max}'],

  'mg.toast.popup': ['Trình duyệt chặn cửa sổ đăng nhập. Hãy cho phép popup rồi thử lại.', 'Your browser blocked the sign-in window. Please allow pop-ups and try again.'],
  'mg.toast.domain': ['Tên miền chưa được cấp phép trong Firebase Authentication.', 'This domain isn’t authorised in Firebase Authentication.'],
  'mg.toast.loginFail': ['Đăng nhập không thành công. Vui lòng thử lại.', 'Sign-in failed. Please try again.'],
  'mg.toast.profile': ['Không tải được hồ sơ. Kiểm tra kết nối mạng.', 'Couldn’t load your profile. Check your network connection.'],
  'mg.toast.msnvNotFound': ['Không tìm thấy MSNV {msnv} trong danh sách. Kiểm tra lại hoặc liên hệ BTC.', 'Employee ID {msnv} wasn’t found in the list. Please check it or contact the organizers.'],
  'mg.toast.msnvClaimed': ['MSNV {msnv} đã được liên kết với một Gmail khác. Vui lòng liên hệ BTC.', 'Employee ID {msnv} is already linked to another Gmail account. Please contact the organizers.'],
  'mg.toast.msnvCheckFail': ['Không kiểm tra được MSNV. Vui lòng thử lại.', 'Couldn’t verify the employee ID. Please try again.'],
  'mg.toast.claimFail': ['Không liên kết được MSNV (có thể vừa có người khác nhận). Vui lòng liên hệ BTC.', 'Couldn’t link the employee ID (someone else may have just claimed it). Please contact the organizers.'],
  'mg.toast.quizOut': ['Bạn đã hết lượt Đố vui hôm nay. Hẹn bạn ngày mai!', 'You’ve used all of today’s Quiz plays. See you tomorrow!'],
  'mg.toast.connect': ['Có lỗi kết nối. Vui lòng thử lại.', 'Connection error. Please try again.'],
  'mg.toast.quizDenied': ['Bạn đã hết lượt Đố vui hôm nay, hoặc vừa bắt đầu lượt khác. Thử lại sau vài giây.', 'You’ve used all of today’s Quiz plays, or another play has just started. Try again in a few seconds.'],
  'mg.toast.sessionDenied': ['Lượt chơi chưa được ghi nhận (bắt đầu quá nhanh hoặc ngoài giờ mở game). Thử lại sau vài giây.', 'Your play wasn’t registered (started too fast or outside opening hours). Try again in a few seconds.'],
  'mg.toast.scoreInvalid': ['Điểm không được ghi nhận vì không hợp lệ hoặc đã hết giờ tính điểm.', 'Your score wasn’t recorded because it was invalid or scoring has ended.'],
  'mg.toast.scoreFail': ['Không lưu được điểm. Kiểm tra kết nối mạng.', 'Couldn’t save your score. Check your network connection.'],

  /* ───────── trong game ───────── */
  'quiz.count': ['Câu {i}/{n}', 'Question {i}/{n}'],
  'mem.down': ['Thẻ {i}, úp', 'Card {i}, face down'],
  'mem.up': ['Thẻ {i}, {label}', 'Card {i}, {label}'],
  'lixi.aria': [
    'Khu vực chơi Hứng sắc màu: kéo ngón tay hoặc dùng phím mũi tên để di chuyển thùng sơn',
    'Catch the Colors play area: drag your finger or use the arrow keys to move the paint bucket',
  ],
  'archery.aria': [
    'Khu vực chơi Bắn cung: chạm và kéo để di chuyển tâm ngắm, thả tay để bắn; hoặc dùng phím mũi tên để nhắm và phím cách để bắn',
    'Archery play area: touch and drag to move the crosshair, release to shoot; or use the arrow keys to aim and Space to shoot',
  ],
  'archery.wind': ['Gió', 'Wind'],
  'archery.miss': ['Trượt!', 'Miss!'],
  'archery.bull': ['Hồng tâm!', 'Bullseye!'],
  'archery.hint': ['Chạm và kéo để nhắm', 'Touch and drag to aim'],
};
