// =========================================================
// Vercel Serverless Function: /api/admin
// Bảo vệ bằng Supabase JWT + kiểm tra role === 'ADMIN'.
// Cho phép Admin xem danh sách user, cộng/trừ tiền ví, đổi role.
// =========================================================

export default async function handler(req, res) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'Thiếu cấu hình SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trên Vercel.' });
  }

  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return res.status(401).json({ error: 'Thiếu token đăng nhập.' });
  }

  try {
    // 1. Xác thực user từ JWT
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${token}` }
    });
    if (!userRes.ok) {
      return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
    }
    const authUser = await userRes.json();

    // 2. Kiểm tra quyền ADMIN trong bảng profiles
    const profRes = await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${authUser.id}&select=id,role`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
    });
    const profs = await profRes.json();
    if (!Array.isArray(profs) || profs[0]?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Chỉ tài khoản ADMIN mới có quyền thực hiện.' });
    }

    // GET: Lấy danh sách users + thống kê
    if (req.method === 'GET') {
      const usersRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?select=id,email,full_name,role,balance,created_at&order=created_at.desc`,
        { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
      );
      const users = await usersRes.json();
      return res.status(200).json({ ok: true, users });
    }

    // POST: Cộng/trừ tiền hoặc đổi role
    if (req.method === 'POST') {
      const { action, userId, amount, note, role } = req.body || {};
      if (!userId) return res.status(400).json({ error: 'Thiếu userId.' });

      if (action === 'ADJUST_BALANCE') {
        const delta = Number(amount);
        if (!delta || Number.isNaN(delta)) {
          return res.status(400).json({ error: 'Số tiền điều chỉnh không hợp lệ.' });
        }

        const targetRes = await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${userId}&select=id,balance,email`, {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
        });
        const targets = await targetRes.json();
        const target = targets[0];
        if (!target) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });

        const before = Number(target.balance) || 0;
        const after = Math.max(0, before + delta);
        const actualDelta = after - before;

        const updRes = await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${userId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`
          },
          body: JSON.stringify({ balance: after })
        });
        if (!updRes.ok) {
          return res.status(500).json({ error: 'Không thể cập nhật số dư.' });
        }

        const refCode = `ADM-${Date.now().toString().slice(-8)}`;
        await fetch(`${supabaseUrl}/rest/v1/wallet_transactions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`
          },
          body: JSON.stringify({
            user_id: userId,
            type: 'ADMIN_ADJUST',
            amount: actualDelta,
            balance_before: before,
            balance_after: after,
            reference_code: refCode,
            note: note || (actualDelta >= 0 ? 'Admin cộng tiền ví' : 'Admin trừ tiền ví')
          })
        });

        return res.status(200).json({ ok: true, balance: after, delta: actualDelta });
      }

      if (action === 'SET_ROLE') {
        if (!['USER', 'ADMIN'].includes(role)) {
          return res.status(400).json({ error: 'Role không hợp lệ.' });
        }
        await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${userId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`
          },
          body: JSON.stringify({ role })
        });
        return res.status(200).json({ ok: true, role });
      }

      return res.status(400).json({ error: 'Action không hợp lệ.' });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    console.error('Admin API error:', err);
    return res.status(500).json({ error: 'Lỗi máy chủ nội bộ.' });
  }
}
