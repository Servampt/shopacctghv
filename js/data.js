// =========================================================
// shopacctghv — Dữ liệu mẫu (Seed Data)
// Khi nối Database thật (PostgreSQL/Prisma), dữ liệu này sẽ
// được lấy trực tiếp từ API backend.
// =========================================================

window.TGHV_SEED = {
  categories: [
    { id: 'vip', name: 'Acc VIP Cao', emoji: '👑', desc: 'VIP 6+, nhiều đặc quyền' },
    { id: 'outfit', name: 'Trang Phục Hiếm', emoji: '🌸', desc: 'Full bộ hoa giới hạn' },
    { id: 'clean', name: 'Trắng Thông Tin', emoji: '🛡️', desc: 'An toàn đổi mail/SĐT' },
    { id: 'starter', name: 'Acc Tân Thủ', emoji: '🌱', desc: 'Giá mềm, khởi đầu đẹp' },
    { id: 'clearance', name: 'Thanh Lý Giá Rẻ', emoji: '✨', desc: 'Cơ hội săn deal hời' }
  ],

  servers: ['S1 - Anh Đào', 'S2 - Cẩm Tú Cầu', 'S3 - Hướng Dương', 'S4 - Oải Hương', 'S5 - Bạch Trà'],

  coupons: [
    { code: 'HOAVIEN10', discountType: 'PERCENT', value: 10, maxDiscount: 100000, label: 'Giảm 10% (tối đa 100k)' },
    { code: 'TANTHU30K', discountType: 'FIXED', value: 30000, maxDiscount: 30000, label: 'Giảm ngay 30.000đ' },
    { code: 'VIP50K', discountType: 'FIXED', value: 50000, maxDiscount: 50000, label: 'Giảm 50.000đ cho đơn từ 300k' }
  ],

  accounts: [
    {
      id: 'acc-1',
      code: 'TGHV-001',
      slug: 'tghv-001-vip-8-vuon-sen-vang-trang-thong-tin',
      title: 'VIP 8 Khu Vườn Sen Vàng • 24 Bộ Trang Phục Hoa Hiếm',
      categoryId: 'vip',
      price: 1250000,
      originalPrice: 1550000,
      status: 'AVAILABLE',
      server: 'S1 - Anh Đào',
      level: 68,
      vipLevel: 8,
      outfitCount: 24,
      rareFlowers: 'Sen Vàng, Bạch Liên, Anh Đào Đêm (Lv.12)',
      gems: 18500,
      bindType: 'Trắng thông tin',
      featured: true,
      views: 412,
      images: [
        'assets/acc-vip-garden.svg',
        'assets/acc-outfit-collection.svg',
        'assets/hero-garden.svg'
      ],
      description: 'Tài khoản tâm huyết S1, đã mở tối đa ô đất khu vườn chính và nhà kính phụ. Sở hữu 24 bộ trang phục hoa sự kiện giới hạn, trong đó có set Liên Hoa Hoàng Kim và Vũ Điệu Anh Đào. Còn sẵn 18.500 kim nguyên bảo và thẻ vĩnh viễn.',
      credentials: {
        username: 's1_senvang_vip8',
        password: 'HoaVien@2026#Vip',
        email: 'Chưa liên kết (Trắng TT)',
        emailPassword: '—',
        note: 'Sau khi nhận acc, vui lòng vào mục Cài đặt game để gắn email/SĐT chính chủ ngay.'
      }
    },
    {
      id: 'acc-2',
      code: 'TGHV-002',
      slug: 'tghv-002-full-tu-do-hoa-dao-su-kien',
      title: 'Full Tủ Đồ Hoa Sự Kiện • Vườn Lv.54 Đẹp Lung Linh',
      categoryId: 'outfit',
      price: 690000,
      originalPrice: 850000,
      status: 'AVAILABLE',
      server: 'S2 - Cẩm Tú Cầu',
      level: 54,
      vipLevel: 5,
      outfitCount: 19,
      rareFlowers: 'Cẩm Tú Cầu Xanh, Hồng Phấn Hoàng Gia',
      gems: 7400,
      bindType: 'Full Gmail phụ',
      featured: true,
      views: 289,
      images: [
        'assets/acc-outfit-collection.svg',
        'assets/hero-garden.svg',
        'assets/acc-vip-garden.svg'
      ],
      description: 'Chuyên sưu tầm trang phục và phụ kiện tóc/cánh hoa. Tủ đồ cực xinh, có sẵn 19 bộ hiếm và nhiều đồ trang trí đài phun nước, xích đu pha lê. Giao kèm toàn bộ Gmail phụ sạch.',
      credentials: {
        username: 'tghv_tudohoa_02',
        password: 'CamTuCau#882',
        email: 'tudohoa02.shop@example.com',
        emailPassword: 'MailPass@0299',
        note: 'Đổi mật khẩu Gmail phụ và bật xác minh 2 bước sau khi nhận bàn giao.'
      }
    },
    {
      id: 'acc-3',
      code: 'TGHV-003',
      slug: 'tghv-003-acc-tan-thu-s3-nhieu-kim-nguyen-bao',
      title: 'Acc Tân Thủ S3 Khởi Đầu Đẹp • Sẵn 12.000 KNB & Thẻ Tháng',
      categoryId: 'starter',
      price: 180000,
      originalPrice: 240000,
      status: 'AVAILABLE',
      server: 'S3 - Hướng Dương',
      level: 28,
      vipLevel: 3,
      outfitCount: 6,
      rareFlowers: 'Hướng Dương Vàng, Tulip Hồng',
      gems: 12000,
      bindType: 'Trắng thông tin',
      featured: true,
      views: 195,
      images: [
        'assets/hero-garden.svg',
        'assets/acc-outfit-collection.svg'
      ],
      description: 'Lựa chọn cực ổn cho bạn mới chơi muốn bỏ qua giai đoạn đầu vất vả. Có sẵn 12.000 kim nguyên bảo, còn 22 ngày thẻ tháng và 6 bộ trang phục tân thủ/sự kiện.',
      credentials: {
        username: 'huongduong_s3_03',
        password: 'SunFlower!2026',
        email: 'Chưa liên kết (Trắng TT)',
        emailPassword: '—',
        note: 'Trắng thông tin hoàn toàn, có thể liên kết tài khoản cá nhân.'
      }
    },
    {
      id: 'acc-4',
      code: 'TGHV-004',
      slug: 'tghv-004-vip-7-oai-huong-decor-dep',
      title: 'VIP 7 Vườn Oải Hương • Decor Châu Âu + 16 Bộ Hoa',
      categoryId: 'vip',
      price: 890000,
      originalPrice: 1100000,
      status: 'AVAILABLE',
      server: 'S4 - Oải Hương',
      level: 61,
      vipLevel: 7,
      outfitCount: 16,
      rareFlowers: 'Oải Hương Tím, Mẫu Đơn Trắng, Cúc Họa Mi',
      gems: 9200,
      bindType: 'Trắng thông tin',
      featured: true,
      views: 310,
      images: [
        'assets/acc-vip-garden.svg',
        'assets/hero-garden.svg'
      ],
      description: 'Khu vườn đã được thiết kế chỉn chu theo phong cách cổ điển châu Âu, rất hợp cho bạn thích chụp ảnh và trưng bày. Còn sẵn nhiều vé quay thời trang.',
      credentials: {
        username: 'oaihuong_vip7_s4',
        password: 'Lavender@7711',
        email: 'Chưa liên kết (Trắng TT)',
        emailPassword: '—',
        note: 'Bảo hành trọn đời đối với tài khoản trắng thông tin mua tại shop.'
      }
    },
    {
      id: 'acc-5',
      code: 'TGHV-005',
      slug: 'tghv-005-thanh-ly-nhanh-s2-trang-tt',
      title: 'Thanh Lý Nghỉ Game S2 • Lv.46 • 9 Bộ Hoa + 5.600 KNB',
      categoryId: 'clearance',
      price: 250000,
      originalPrice: 380000,
      status: 'AVAILABLE',
      server: 'S2 - Cẩm Tú Cầu',
      level: 46,
      vipLevel: 4,
      outfitCount: 9,
      rareFlowers: 'Hồng Leo Pháp, Lưu Ly Xanh',
      gems: 5600,
      bindType: 'Trắng thông tin',
      featured: false,
      views: 158,
      images: [
        'assets/hero-garden.svg',
        'assets/acc-vip-garden.svg'
      ],
      description: 'Chủ acc bận thi nên thanh lý gấp giá mềm. Vẫn giữ chuỗi đăng nhập và kho hạt giống hiếm khá đầy đủ.',
      credentials: {
        username: 'thanhly_s2_05',
        password: 'HoaHong@055',
        email: 'Chưa liên kết (Trắng TT)',
        emailPassword: '—',
        note: 'Kiểm tra đủ vật phẩm trước khi đổi thông tin bảo mật.'
      }
    },
    {
      id: 'acc-6',
      code: 'TGHV-006',
      slug: 'tghv-006-trang-thong-tin-bach-tra-vip-6',
      title: 'VIP 6 S5 Bạch Trà • Trắng TT + Thẻ Vĩnh Viễn',
      categoryId: 'clean',
      price: 540000,
      originalPrice: 680000,
      status: 'AVAILABLE',
      server: 'S5 - Bạch Trà',
      level: 50,
      vipLevel: 6,
      outfitCount: 13,
      rareFlowers: 'Bạch Trà Cổ, Lan Hồ Điệp Trắng',
      gems: 6800,
      bindType: 'Trắng thông tin',
      featured: false,
      views: 204,
      images: [
        'assets/acc-outfit-collection.svg',
        'assets/acc-vip-garden.svg'
      ],
      description: 'Server mới S5 Bạch Trà còn rất đông vui, dễ leo bảng xếp hạng khu vườn. Đã kích hoạt thẻ vĩnh viễn.',
      credentials: {
        username: 'bachtra_s5_06',
        password: 'BachTra#660',
        email: 'Chưa liên kết (Trắng TT)',
        emailPassword: '—',
        note: 'Khuyên đổi mật khẩu ngay sau khi đăng nhập thành công.'
      }
    },
    {
      id: 'acc-7',
      code: 'TGHV-007',
      slug: 'tghv-007-vip-9-sieu-pham-s1',
      title: 'Siêu Phẩm Top 10 Vườn S1 • VIP 9 • 32 Bộ Trang Phục',
      categoryId: 'vip',
      price: 2450000,
      originalPrice: 2990000,
      status: 'RESERVED',
      server: 'S1 - Anh Đào',
      level: 78,
      vipLevel: 9,
      outfitCount: 32,
      rareFlowers: 'Full Sưu Tập Hoa Giới Hạn Mùa 1–4',
      gems: 32400,
      bindType: 'Full Gmail phụ',
      featured: false,
      views: 520,
      images: [
        'assets/acc-vip-garden.svg',
        'assets/acc-outfit-collection.svg'
      ],
      description: 'Tài khoản top server cực hiếm, full decor cung điện hoa và 32 bộ trang phục. Hiện đang có khách giữ chỗ chờ thanh toán.',
      credentials: {
        username: 'top10_s1_vip9',
        password: 'TopServer@999',
        email: 'vip9.s1.shop@example.com',
        emailPassword: 'MailVip9@2026',
        note: 'Đang giữ chỗ 15 phút.'
      }
    },
    {
      id: 'acc-8',
      code: 'TGHV-008',
      slug: 'tghv-008-ky-gui-da-ban-mau',
      title: 'Acc Ký Gửi S3 • Lv.52 • 14 Bộ Hoa + Thẻ Tháng',
      categoryId: 'outfit',
      price: 420000,
      originalPrice: 500000,
      status: 'SOLD',
      server: 'S3 - Hướng Dương',
      level: 52,
      vipLevel: 5,
      outfitCount: 14,
      rareFlowers: 'Thược Dược, Hoa Giấy Pastel',
      gems: 4100,
      bindType: 'Trắng thông tin',
      featured: false,
      views: 176,
      images: [
        'assets/hero-garden.svg',
        'assets/acc-outfit-collection.svg'
      ],
      description: 'Tài khoản ký gửi đã được giao dịch thành công tự động qua ví shopacctghv.',
      credentials: {
        username: 'sold_sample_08',
        password: 'SoldPassword@08',
        email: '—',
        emailPassword: '—',
        note: 'Đã bán.'
      }
    }
  ],

  consignments: [
    {
      id: 'KG-1001',
      type: 'CONSIGN',
      server: 'S2 - Cẩm Tú Cầu',
      level: 59,
      vipLevel: 6,
      outfitCount: 17,
      bindType: 'Trắng thông tin',
      expectedPrice: 750000,
      commissionRate: 10,
      contactZalo: '0909 *** 412',
      description: 'Có sẵn 17 bộ hoa hiếm, vườn mở 90% ô đất, đang cần bán hộ.',
      status: 'PENDING',
      adminNote: 'Chờ shop kiểm tra ảnh tủ đồ.',
      createdAt: '2026-12-20 19:20'
    },
    {
      id: 'TM-1002',
      type: 'SELL_TO_SHOP',
      server: 'S1 - Anh Đào',
      level: 44,
      vipLevel: 4,
      outfitCount: 8,
      bindType: 'Full Gmail phụ',
      expectedPrice: 220000,
      commissionRate: 0,
      contactZalo: '0983 *** 889',
      description: 'Cần tiền gấp nên muốn bán thẳng cho shop trong ngày.',
      status: 'APPROVED',
      adminNote: 'Shop chốt thu mua 200.000đ, chờ bàn giao Gmail.',
      createdAt: '2026-12-19 14:05'
    }
  ],

  feedbacks: [
    {
      customerName: 'Ngọc Anh (S1)',
      rating: 5,
      content: 'Mua acc VIP 8 xong nhận thông tin ngay trong tích tắc, trắng thông tin thật sự, gắn mail riêng rất yên tâm!',
      date: '2 ngày trước',
      tag: 'Đã mua TGHV-001'
    },
    {
      customerName: 'Minh Thư (S3)',
      rating: 5,
      content: 'Giao diện shop xinh dễ tìm đúng acc có bộ hoa mình thích. Nạp VietQR tự động cộng tiền cực nhanh.',
      date: '5 ngày trước',
      tag: 'Đã mua TGHV-003'
    },
    {
      customerName: 'Bảo Châu (S2)',
      rating: 5,
      content: 'Mình gửi ký gửi acc trên mục Thu mua / Ký gửi, admin duyệt nhanh và hỗ trợ định giá rất hợp lý.',
      date: '1 tuần trước',
      tag: 'Ký gửi thành công'
    }
  ],

  faqs: [
    {
      q: 'Mua acc trên shopacctghv nhận tài khoản bằng cách nào?',
      a: 'Ngay sau khi thanh toán bằng Ví hoặc VietQR xác nhận thành công, hệ thống tự động mở khóa thông tin đăng nhập (tài khoản, mật khẩu, mail kèm theo nếu có) trong mục Hồ sơ → Lịch sử mua hàng.'
    },
    {
      q: 'Acc "Trắng thông tin" là gì? Có an toàn không?',
      a: 'Là tài khoản chưa liên kết email/SĐT/mạng xã hội cá nhân. Sau khi mua, bạn có thể tự gắn thông tin của mình để toàn quyền kiểm soát và được shop bảo hành tranh chấp.'
    },
    {
      q: 'Quy trình Thu mua & Ký gửi acc hoạt động ra sao?',
      a: 'Bạn gửi thông tin acc tại trang Thu mua / Ký gửi. Admin sẽ định giá: nếu Thu mua, shop thanh toán nhanh sau khi kiểm tra acc; nếu Ký gửi, shop đăng bán trên hệ thống và chuyển tiền cho bạn ngay khi acc có người mua (trừ phí hoa hồng thỏa thuận).'
    },
    {
      q: 'Dữ liệu hiện tại trên bản preview này lưu ở đâu?',
      a: 'Đây là bản giao diện & tính năng chạy thử (chưa nối Database thật). Mọi thao tác nạp ví demo, mua acc, gửi ký gửi và quản trị Admin được lưu trực tiếp trong trình duyệt (localStorage) để bạn trải nghiệm trọn vẹn trước khi gắn PostgreSQL/VietQR thật.'
    }
  ]
};
