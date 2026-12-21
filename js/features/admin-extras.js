// =========================================================
// shopacctghv — Admin Extras Module
// Tab: Cấu hình & Liên hệ (FB/Zalo/Social), Yêu cầu V2
// =========================================================

(function () {
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function renderContactSettingsTab({ container, S, showToast, rerender }) {
    const st = S.getState();
    const c = Object.assign({}, window.SHOP_CONTACT || {}, st.settings?.contact || {});
    const econ = Object.assign({}, window.SHOP_ECONOMY_DEFAULT || {}, st.settings?.economy || {});

    container.innerHTML = `
      ${!st.v2Ready ? `<div class="demo-note mb-3">Để lưu cấu hình đồng bộ trên Supabase cho tất cả khách truy cập, hãy chạy file <code>supabase/migration_v2_features.sql</code> trong Supabase SQL Editor.</div>` : ''}
      <div class="two-col">
        <div class="panel-card">
          <h3 class="mb-2">Liên hệ Facebook, Zalo &amp; Cộng đồng</h3>
          <p class="text-muted" style="font-size:0.84rem;margin-top:0;">Để trống nếu chưa có kênh — nút đó sẽ tự ẩn khỏi web (không để link chết).</p>
          <form id="admin-contact-form">
            <div class="field mb-2"><label>Link Fanpage Facebook</label><input class="input" name="fanpageUrl" value="${esc(c.fanpageUrl)}" placeholder="https://facebook.com/..." /></div>
            <div class="field mb-2"><label>Link Messenger</label><input class="input" name="messengerUrl" value="${esc(c.messengerUrl)}" placeholder="https://m.me/..." /></div>
            <div class="field mb-2"><label>Link Facebook cá nhân Admin</label><input class="input" name="adminFbUrl" value="${esc(c.adminFbUrl)}" placeholder="https://facebook.com/..." /></div>
            <div class="field mb-2"><label>Link Zalo Admin</label><input class="input" name="zaloUrl" value="${esc(c.zaloUrl)}" placeholder="https://zalo.me/..." /></div>
            <div class="field mb-2"><label>Link Nhóm Zalo săn deal</label><input class="input" name="zaloGroupUrl" value="${esc(c.zaloGroupUrl)}" placeholder="https://zalo.me/g/..." /></div>
            <div class="field mb-2"><label>Link Group Facebook cộng đồng</label><input class="input" name="fbGroupUrl" value="${esc(c.fbGroupUrl)}" placeholder="https://facebook.com/groups/..." /></div>
            <div class="form-grid-2 mb-2">
              <div class="field"><label>TikTok</label><input class="input" name="tiktokUrl" value="${esc(c.tiktokUrl)}" placeholder="https://tiktok.com/@..." /></div>
              <div class="field"><label>YouTube</label><input class="input" name="youtubeUrl" value="${esc(c.youtubeUrl)}" placeholder="https://youtube.com/..." /></div>
            </div>
            <div class="form-grid-2 mb-2">
              <div class="field"><label>Discord</label><input class="input" name="discordUrl" value="${esc(c.discordUrl)}" placeholder="https://discord.gg/..." /></div>
              <div class="field"><label>Telegram</label><input class="input" name="telegramUrl" value="${esc(c.telegramUrl)}" placeholder="https://t.me/..." /></div>
            </div>
            <div class="form-grid-2 mb-3">
              <div class="field"><label>Hotline</label><input class="input" name="hotline" value="${esc(c.hotline)}" placeholder="Để trống nếu không dùng" /></div>
              <div class="field"><label>Giờ hỗ trợ</label><input class="input" name="workingHours" value="${esc(c.workingHours || '08:00 – 23:30')}" /></div>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Lưu cấu hình liên hệ</button>
          </form>
        </div>

        <div class="panel-card">
          <h3 class="mb-2">Cấu hình Kinh tế Game / Vòng quay</h3>
          <form id="admin-econ-form">
            <label class="checkbox-row mb-2">
              <input type="checkbox" name="wheel_wallet_enabled" ${econ.wheel_wallet_enabled ? 'checked' : ''} />
              Cho phép quay Vòng Quay May Mắn bằng Ví
            </label>
            <div class="field mb-2">
              <label>Giá 1 lượt quay bằng Ví (VNĐ)</label>
              <input type="number" class="input tabular" name="wheel_ticket_price" value="${Number(econ.wheel_ticket_price) || 15000}" />
            </div>
            <div class="field mb-3">
              <label>% giảm tối đa khi dùng Hoa Xu</label>
              <input type="number" class="input" name="max_points_discount_pct" min="0" max="50" value="${Number(econ.max_points_discount_pct) || 20}" />
            </div>
            <button type="submit" class="btn btn-secondary" style="width:100%;">Lưu cấu hình vòng quay</button>
          </form>
        </div>
      </div>
    `;

    document.getElementById('admin-contact-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = Object.fromEntries(new FormData(e.target).entries());
      const res = await S.saveSetting('contact_links', val);
      if (!res.ok) return showToast(res.message, 'error');
      showToast('Đã lưu link Facebook / Zalo / Cộng đồng!', 'success');
      if (window.TGHVContact) {
        window.TGHVContact.renderFooterLinks();
      }
      rerender();
    });

    document.getElementById('admin-econ-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const next = Object.assign({}, econ, {
        wheel_wallet_enabled: Boolean(e.target.querySelector('[name="wheel_wallet_enabled"]').checked),
        wheel_ticket_price: Number(fd.get('wheel_ticket_price')) || 15000,
        max_points_discount_pct: Number(fd.get('max_points_discount_pct')) || 20
      });
      const res = await S.saveSetting('economy', next);
      if (!res.ok) return showToast(res.message, 'error');
      showToast('Đã lưu cấu hình vòng quay & Hoa Xu!', 'success');
      rerender();
    });
  }

  function renderRequestsTab({ container, S, showToast, rerender }) {
    const st = S.getState();
    if (!st.v2Ready) {
      container.innerHTML = `<div class="empty-state"><div class="emoji">🛠️</div><h3>Cần chạy <code>migration_v2_features.sql</code></h3><p>Sau khi chạy SQL V2, mục này sẽ quản lý toàn bộ Trả giá, Đặt tìm acc và Bảo hành.</p></div>`;
      return;
    }

    container.innerHTML = `
      <div class="panel-card mb-3">
        <h3 class="mb-2">Yêu cầu Trả giá (${st.adminOffers.length})</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Acc</th><th>Giá đề xuất</th><th>Lời nhắn</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.adminOffers.length ? st.adminOffers.map((o) => `
                <tr>
                  <td><strong>${esc(o.accounts?.code || 'ACC')}</strong></td>
                  <td class="text-primary"><strong>${S.formatVND(o.offered_price)}</strong></td>
                  <td>${esc(o.message || '—')}</td>
                  <td>${esc(o.status)}</td>
                  <td>
                    ${o.status === 'PENDING' ? `
                      <div class="flex-gap" style="gap:6px;">
                        <button type="button" class="btn btn-sm btn-secondary" data-rev-offer="${esc(o.id)}" data-act="ACCEPTED">Chấp nhận</button>
                        <button type="button" class="btn btn-sm btn-danger" data-rev-offer="${esc(o.id)}" data-act="REJECTED">Từ chối</button>
                      </div>
                    ` : '—'}
                  </td>
                </tr>
              `).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Chưa có yêu cầu trả giá.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel-card mb-3">
        <h3 class="mb-2">Đặt tìm acc theo yêu cầu (${st.adminCustomRequests.length})</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Server</th><th>Ngân sách</th><th>Yêu cầu</th><th>Zalo</th><th>Trạng thái</th></tr></thead>
            <tbody>
              ${st.adminCustomRequests.length ? st.adminCustomRequests.map((r) => `
                <tr>
                  <td>${esc(r.server)}</td>
                  <td><strong>${S.formatVND(r.budget)}</strong></td>
                  <td>${esc(r.requirements)}</td>
                  <td>${esc(r.contact_zalo)}</td>
                  <td>${esc(r.status)}</td>
                </tr>
              `).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Chưa có yêu cầu đặt tìm acc.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel-card">
        <h3 class="mb-2">Phiếu Bảo hành / Hỗ trợ (${st.adminTickets.length})</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Mã đơn</th><th>Chủ đề</th><th>Nội dung</th><th>Trạng thái</th></tr></thead>
            <tbody>
              ${st.adminTickets.length ? st.adminTickets.map((t) => `
                <tr>
                  <td><strong>${esc(t.order_code || '—')}</strong></td>
                  <td>${esc(t.subject)}</td>
                  <td>${esc(t.message)}</td>
                  <td>${esc(t.status)}</td>
                </tr>
              `).join('') : `<tr><td colspan="4" class="text-muted" style="text-align:center;">Chưa có phiếu hỗ trợ.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-rev-offer]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await S.reviewOffer(btn.getAttribute('data-rev-offer'), btn.getAttribute('data-act'));
        showToast(res.ok ? 'Đã cập nhật yêu cầu trả giá.' : res.message, res.ok ? 'success' : 'error');
        rerender();
      });
    });
  }

  window.TGHVAdminExtras = {
    renderContactSettingsTab,
    renderRequestsTab
  };
})();
