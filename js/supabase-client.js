// =========================================================
// shopacctghv — Supabase Live Client Config (Frontend Safe)
// Chỉ dùng Publishable Key (bảo vệ bằng PostgreSQL RLS).
// TUYỆT ĐỐI KHÔNG đặt service_role key ở đây!
// =========================================================

window.SHOP_CONFIG = {
  SUPABASE_URL: 'https://sjaumosdwdyjklusisrd.supabase.co',
  SUPABASE_KEY: 'sb_publishable_SlpFwWgjQEkubslT8jSA0w_b3mHEwgG'
};

if (window.supabase && window.supabase.createClient) {
  window.sb = window.supabase.createClient(
    window.SHOP_CONFIG.SUPABASE_URL,
    window.SHOP_CONFIG.SUPABASE_KEY
  );
} else {
  console.warn('Supabase JS SDK chưa tải được, tạm dùng dữ liệu mẫu.');
  window.sb = null;
}
