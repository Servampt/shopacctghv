// =========================================================
// Vercel Serverless Function: /api/vietqr-webhook
// Hỗ trợ:
//  - Nạp ví tự động: "TGHV <uuid>" (có hoặc không có dấu '-')
//  - Thanh toán đơn trực tiếp: "TGHVORD <order_code>"
//  - Constant-time secret check, transferType === 'in',
//    thông báo tùy chọn Telegram / Discord.
// =========================================================
import crypto from 'node:crypto';

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function safeJsonParse(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function notifyShop(text) {
  const tasks = [];
  const tgToken = process.env.TELEGRAM_BOT_TOKEN;
  const tgChat = process.env.TELEGRAM_CHAT_ID;
  if (tgToken && tgChat) {
    tasks.push(
      fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: tgChat, text })
      }).catch(() => {})
    );
  }
  const discordUrl = process.env.DISCORD_WEBHOOK_URL;
  if (discordUrl) {
    tasks.push(
      fetch(discordUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: text })
      }).catch(() => {})
    );
  }
  if (tasks.length) await Promise.allSettled(tasks);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const expectedSecret = process.env.VIETQR_WEBHOOK_SECRET || '';
  const authHeader = String(req.headers['authorization'] || '');
  const apiKeyHeader = String(req.headers['x-api-key'] || '');

  const validAuth =
    Boolean(expectedSecret) &&
    (safeEqual(authHeader, `Apikey ${expectedSecret}`) ||
      safeEqual(authHeader, `Bearer ${expectedSecret}`) ||
      safeEqual(apiKeyHeader, expectedSecret));

  if (!validAuth) {
    return res.status(401).json({ error: 'Unauthorized webhook' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'Missing Supabase server env vars' });
  }

  try {
    const body = req.body || {};
    if (body.transferType && String(body.transferType).toLowerCase() !== 'in') {
      return res.status(200).json({ ok: true, ignored: true, reason: 'Non-incoming transferType' });
    }

    const amount = Number(body.transferAmount || body.amount || 0);
    const content = String(body.content || body.description || '');
    const referenceCode = String(body.referenceCode || body.id || body.tid || '');

    if (!Number.isFinite(amount) || amount <= 0 || !referenceCode) {
      return res.status(400).json({ error: 'Invalid transaction payload' });
    }

    // 1. Thanh toán đơn trực tiếp: TGHVORD DH-XXXXXXXX
    const ordMatch = content.match(/TGHVORD\s*(DH-?[0-9A-F]{6,10})/i);
    if (ordMatch) {
      const rawCode = ordMatch[1].toUpperCase();
      const orderCode = rawCode.startsWith('DH-') ? rawCode : rawCode.replace(/^DH/, 'DH-');
      const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/complete_vietqr_order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`
        },
        body: JSON.stringify({
          p_order_code: orderCode,
          p_amount: Math.round(amount),
          p_reference_code: referenceCode
        })
      });
      const rawText = await rpcRes.text();
      const data = safeJsonParse(rawText);
      if (!rpcRes.ok) {
        console.error('complete_vietqr_order error:', rpcRes.status, data || rawText);
        return res.status(500).json({ error: 'Failed to complete order', detail: data || rawText.slice(0, 200) });
      }
      await notifyShop(`🛒 [shopacctghv] Đơn ${orderCode} đã nhận ${Math.round(amount).toLocaleString('vi-VN')}đ (Ref: ${referenceCode})`);
      return res.status(200).json({ ok: true, mode: 'ORDER', result: data });
    }

    // 2. Nạp ví tự động: TGHV <uuid> (có hoặc không có dấu '-')
    const match = content.match(/TGHV\s*([0-9a-f]{8})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{4})-?([0-9a-f]{12})/i);
    if (!match) {
      return res.status(200).json({ ok: true, ignored: true, reason: 'No matching TGHV user memo' });
    }
    const userId = `${match[1]}-${match[2]}-${match[3]}-${match[4]}-${match[5]}`.toLowerCase();

    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/process_vietqr_deposit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`
      },
      body: JSON.stringify({
        p_user_id: userId,
        p_amount: Math.round(amount),
        p_reference_code: referenceCode,
        p_note: `Nạp VietQR tự động (${content.slice(0, 80)})`
      })
    });

    const rawText = await rpcRes.text();
    const data = safeJsonParse(rawText);
    if (!rpcRes.ok) {
      console.error('Supabase RPC error:', rpcRes.status, data || rawText);
      return res.status(500).json({ error: 'Failed to process deposit', detail: data || rawText.slice(0, 200) });
    }

    if (!data?.duplicate) {
      await notifyShop(`💰 [shopacctghv] Nạp ví +${Math.round(amount).toLocaleString('vi-VN')}đ • User: ${userId.slice(0, 8)}... (Ref: ${referenceCode})`);
    }
    return res.status(200).json({ ok: true, mode: 'DEPOSIT', result: data });
  } catch (err) {
    console.error('Webhook error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
