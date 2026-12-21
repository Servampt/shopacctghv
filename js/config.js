// =========================================================
// shopacctghv — Centralized Shop & Community Contact Config
// KHÔNG bịa URL giả; KHÔNG dùng STK ngân hàng làm số Zalo.
// Admin có thể cập nhật trực tiếp tại #/admin → Cấu hình & Liên hệ
// (lưu trong Supabase app_settings.contact_links).
// =========================================================

window.SHOP_BANK = {
  bankId: 'MB',
  bankName: 'MB Bank',
  accountNo: '0326877180',
  accountName: 'NGUYEN HOANG GIA BAO'
};

window.SHOP_CONTACT = {
  fanpageUrl: '',
  adminFbUrl: '',
  messengerUrl: '',
  zaloUrl: '',
  zaloGroupUrl: '',
  fbGroupUrl: '',
  tiktokUrl: '',
  youtubeUrl: '',
  discordUrl: '',
  telegramUrl: '',
  hotline: '',
  workingHours: '08:00 – 23:30'
};

window.SHOP_ECONOMY_DEFAULT = {
  wheel_wallet_enabled: true,
  wheel_ticket_price: 15000,
  points_rate_per_1000: 1,
  points_value_vnd: 100,
  max_points_discount_pct: 20,
  checkin_rewards: [
    { day: 1, type: 'POINTS', amount: 10 },
    { day: 2, type: 'POINTS', amount: 15 },
    { day: 3, type: 'POINTS', amount: 20 },
    { day: 4, type: 'TICKET', amount: 1 },
    { day: 5, type: 'POINTS', amount: 30 },
    { day: 6, type: 'POINTS', amount: 40 },
    { day: 7, type: 'TICKET', amount: 2 }
  ]
};
