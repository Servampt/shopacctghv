// =========================================================
// Vercel Serverless Function: /api/vietqr-webhook
// Nhận biến động số dư từ SePay / Casso / PayOS và tự động
// cộng tiền ví trên Supabase (có xác thực secret + idempotency).
// =========================================================

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  // 1. Xác thực webhook secret (cấu hình trong Vercel Environment Variables)
  const expectedSecret = process.env.VIETQR_WEBHOOK_SECRET;
  const authHeader = req.headers['authorization'] || '';
  const apiKeyHeader = req.headers['x-api-key'] || '';

  if (
    !expectedSecret ||
    (authHeader !== `Apikey ${expectedSecret}` &&
      authHeader !== `Bearer ${expectedSecret}` &&
      apiKeyHeader !== expectedSecret)
  ) {
    return res.status(401).json({ error: 'Unauthorized webhook' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'Missing Supabase server env vars' });
  }

  try {
    const body = req.body || {};
    // Hỗ trợ cấu trúc phổ biến của SePay (transferAmount, content, referenceCode / id)
    const amount = Number(body.transferAmount || body.amount || 0);
    const content = String(body.content || body.description || '');
    const referenceCode = String(body.referenceCode || body.id || body.tid || '');

    if (!amount || amount <= 0 || !referenceCode) {
      return res.status(400).json({ error: 'Invalid transaction payload' });
    }

    // Tìm mã user dạng UUID trong nội dung CK: hỗ trợ cả có dấu '-' và bị ngân hàng bỏ dấu '-'
    const match = content.match(/TGHV\s*([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})/i);
    if (!match) {
      return res.status(200).json({ ok: true, ignored: true, reason: 'No matching TGHV user memo' });
    }
    const userId = `${match[1]}-${match[2]}-${match[3]}-${match[4]}-${match[5]}`.toLowerCase();

    // Gọi RPC atomic trên Supabase bằng Service Role Key
    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/process_vietqr_deposit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
      },
      body: JSON.stringify({
        p_user_id: userId,
        p_amount: amount,
        p_reference_code: referenceCode,
        p_note: `Nạp VietQR tự động (${content.slice(0, 80)})`
      })
    });

    const data = await rpcRes.json();
    if (!rpcRes.ok) {
      console.error('Supabase RPC error:', data);
      return res.status(500).json({ error: 'Failed to process deposit', detail: data });
    }

    return res.status(200).json({ ok: true, result: data });
  } catch (err) {
    console.error('Webhook error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
