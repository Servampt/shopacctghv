// =========================================================
// shopacctghv — Admin Extras Module
// Tab: Cấu hình & Liên hệ, Yêu cầu V2 (Ticket/Đặt tìm/Trả giá),
//      Túi mù & Ô Vòng quay (wheel_prizes).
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
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = 'Đang lưu...';
      const val = Object.fromEntries(new FormData(e.target).entries());
      const res = await S.saveSetting('contact_links', val);
      btn.disabled = false;
      btn.textContent = 'Lưu cấu hình liên hệ';
      if (!res.ok) return showToast(res.message, 'error');
      showToast('Đã lưu link Facebook / Zalo / Cộng đồng!', 'success');
      window.TGHVContact?.renderFooterLinks?.();
      window.TGHVContact?.renderFloatingWidgetMenu?.();
      rerender();
    });

    document.getElementById('admin-econ-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      const fd = new FormData(e.target);
      const next = Object.assign({}, econ, {
        wheel_wallet_enabled: Boolean(e.target.querySelector('[name="wheel_wallet_enabled"]').checked),
        wheel_ticket_price: Number(fd.get('wheel_ticket_price')) || 15000,
        max_points_discount_pct: Number(fd.get('max_points_discount_pct')) || 20
      });
      const res = await S.saveSetting('economy', next);
      btn.disabled = false;
      if (!res.ok) return showToast(res.message, 'error');
      showToast('Đã lưu cấu hình vòng quay & Hoa Xu!', 'success');
      rerender();
    });
  }

  function renderRequestsTab({ container, S, showToast, openModal, rerender }) {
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
                  <td class="text-primary tabular"><strong>${S.formatVND(o.offered_price)}</strong></td>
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
            <thead><tr><th>Server</th><th>Ngân sách</th><th>Yêu cầu</th><th>Zalo</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.adminCustomRequests.length ? st.adminCustomRequests.map((r) => `
                <tr>
                  <td>${esc(r.server)}</td>
                  <td class="tabular"><strong>${S.formatVND(r.budget)}</strong></td>
                  <td>${esc(r.requirements)}</td>
                  <td>${esc(r.contact_zalo)}</td>
                  <td>${esc(r.status)}</td>
                  <td><button type="button" class="btn btn-sm btn-outline" data-upd-req="${esc(r.id)}" data-req-st="${esc(r.status)}" data-req-note="${esc(r.admin_note || '')}">Cập nhật</button></td>
                </tr>
              `).join('') : `<tr><td colspan="6" class="text-muted" style="text-align:center;">Chưa có yêu cầu đặt tìm acc.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel-card">
        <h3 class="mb-2">Phiếu Bảo hành / Hỗ trợ (${st.adminTickets.length})</h3>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Mã đơn</th><th>Chủ đề</th><th>Nội dung</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.adminTickets.length ? st.adminTickets.map((t) => `
                <tr>
                  <td><strong>${esc(t.order_code || '—')}</strong></td>
                  <td>${esc(t.subject)}</td>
                  <td>${esc(t.message)}</td>
                  <td>${esc(t.status)}</td>
                  <td><button type="button" class="btn btn-sm btn-primary" data-upd-tk="${esc(t.id)}" data-tk-st="${esc(t.status)}" data-tk-rep="${esc(t.admin_reply || '')}">Phản hồi</button></td>
                </tr>
              `).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Chưa có phiếu hỗ trợ.</td></tr>`}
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

    container.querySelectorAll('[data-upd-req]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-upd-req');
        const curSt = btn.getAttribute('data-req-st');
        const curNote = btn.getAttribute('data-req-note');
        openModal(`
          <div class="modal-head">
            <h3>Cập nhật yêu cầu đặt tìm</h3>
            <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
          </div>
          <form id="upd-req-form">
            <div class="field mb-2">
              <label>Trạng thái</label>
              <select class="select" name="status">
                ${['PENDING', 'SEARCHING', 'FOUND', 'CLOSED'].map((s) => `<option value="${s}" ${curSt === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
            <div class="field mb-3">
              <label>Ghi chú Admin</label>
              <textarea class="textarea" name="note">${esc(curNote)}</textarea>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Lưu cập nhật</button>
          </form>
        `);
        document.getElementById('upd-req-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const res = await S.updateCustomRequestStatus(id, fd.get('status'), fd.get('note'));
          if (!res.ok) return showToast(res.message, 'error');
          document.getElementById('modal-backdrop').classList.remove('open');
          showToast('Đã cập nhật yêu cầu.', 'success');
          rerender();
        });
      });
    });

    container.querySelectorAll('[data-upd-tk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-upd-tk');
        const curSt = btn.getAttribute('data-tk-st');
        const curRep = btn.getAttribute('data-tk-rep');
        openModal(`
          <div class="modal-head">
            <h3>Phản hồi Ticket bảo hành</h3>
            <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
          </div>
          <form id="upd-tk-form">
            <div class="field mb-2">
              <label>Trạng thái</label>
              <select class="select" name="status">
                ${['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].map((s) => `<option value="${s}" ${curSt === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
            <div class="field mb-3">
              <label>Nội dung phản hồi tới khách</label>
              <textarea class="textarea" name="reply" required>${esc(curRep)}</textarea>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Gửi phản hồi</button>
          </form>
        `);
        document.getElementById('upd-tk-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const res = await S.updateTicketStatus(id, fd.get('status'), fd.get('reply'));
          if (!res.ok) return showToast(res.message, 'error');
          document.getElementById('modal-backdrop').classList.remove('open');
          showToast('Đã gửi phản hồi Ticket.', 'success');
          rerender();
        });
      });
    });
  }

  function renderCatalogV2Tab({ container, S, showToast, openModal, openConfirmModal, rerender }) {
    const st = S.getState();
    if (!st.v2Ready) {
      container.innerHTML = `<div class="empty-state"><div class="emoji">🎁</div><h3>Cần chạy <code>migration_v2_features.sql</code></h3><p>Sau khi chạy SQL V2, bạn có thể quản lý Túi mù, kho acc Túi mù và ô thưởng Vòng quay ngay tại đây.</p></div>`;
      return;
    }

    container.innerHTML = `
      <div class="panel-card mb-3">
        <div class="flex-between mb-2">
          <h3>Quản lý Hạng Túi Mù (${st.randomBoxes.length})</h3>
          <button type="button" class="btn btn-primary btn-sm" id="add-box-btn">+ Tạo Túi Mù</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Mã</th><th>Tên</th><th>Hạng</th><th>Giá</th><th>Khoảng Lv/VIP</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.randomBoxes.length ? st.randomBoxes.map((b) => `
                <tr>
                  <td><strong>${esc(b.code)}</strong></td>
                  <td>${esc(b.name)}</td>
                  <td><span class="badge badge-vip">${esc(b.tier)}</span></td>
                  <td class="tabular"><strong>${S.formatVND(b.price)}</strong></td>
                  <td>${esc(b.lv_range)} / ${esc(b.vip_range)}</td>
                  <td><button type="button" class="btn btn-sm btn-secondary" data-add-pool="${esc(b.id)}" data-box-name="${esc(b.name)}">+ Nạp acc</button></td>
                </tr>
              `).join('') : `<tr><td colspan="6" class="text-muted" style="text-align:center;">Chưa có hạng Túi Mù.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel-card">
        <div class="flex-between mb-2">
          <h3>Quản lý Ô Vòng Quay (${st.wheelPrizes.length})</h3>
          <button type="button" class="btn btn-secondary btn-sm" id="add-prize-btn">+ Thêm ô thưởng</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Nhãn</th><th>Loại</th><th>Giá trị</th><th>Trọng số</th><th>Tồn kho</th><th>Thao tác</th></tr></thead>
            <tbody>
              ${st.wheelPrizes.length ? st.wheelPrizes.map((p) => `
                <tr>
                  <td><strong>${esc(p.label)}</strong></td>
                  <td>${esc(p.prize_type)}</td>
                  <td class="tabular">${p.prize_value}</td>
                  <td class="tabular">${p.weight}</td>
                  <td class="tabular">${p.stock === null ? '∞' : p.stock}</td>
                  <td>
                    <button type="button" class="btn btn-sm btn-danger" data-del-prize="${esc(p.id)}" data-prize-lbl="${esc(p.label)}">Xóa</button>
                  </td>
                </tr>
              `).join('') : `<tr><td colspan="6" class="text-muted" style="text-align:center;">Chưa có ô vòng quay.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('add-box-btn').addEventListener('click', () => {
      openModal(`
        <div class="modal-head"><h3>Tạo hạng Túi Mù mới</h3><button class="icon-btn" type="button" data-close-modal>✕</button></div>
        <form id="new-box-form">
          <div class="form-grid-2 mb-2">
            <div class="field"><label>Mã túi</label><input class="input" name="code" placeholder="BOX-NOEL-1" required /></div>
            <div class="field"><label>Giá mở (VNĐ)</label><input type="number" class="input tabular" name="price" value="50000" required /></div>
          </div>
          <div class="field mb-2"><label>Tên hiển thị</label><input class="input" name="name" placeholder="Túi Mù Hoa Tuyết VIP" required /></div>
          <div class="form-grid-2 mb-2">
            <div class="field"><label>Hạng</label><input class="input" name="tier" value="STANDARD" /></div>
            <div class="field"><label>Khoảng Lv</label><input class="input" name="lv_range" value="Lv.20 – Lv.65" /></div>
          </div>
          <div class="field mb-2"><label>Khoảng VIP</label><input class="input" name="vip_range" value="VIP 1 – VIP 8" /></div>
          <div class="field mb-3"><label>Mô tả</label><textarea class="textarea" name="description"></textarea></div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Tạo Túi Mù</button>
        </form>
      `);
      document.getElementById('new-box-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await S.saveRandomBox(Object.fromEntries(new FormData(e.target).entries()));
        if (!res.ok) return showToast(res.message, 'error');
        document.getElementById('modal-backdrop').classList.remove('open');
        showToast('Đã tạo Túi Mù mới!', 'success');
        rerender();
      });
    });

    container.querySelectorAll('[data-add-pool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const boxId = btn.getAttribute('data-add-pool');
        const boxName = btn.getAttribute('data-box-name');
        openModal(`
          <div class="modal-head"><h3>Nạp acc vào ${esc(boxName)}</h3><button class="icon-btn" type="button" data-close-modal>✕</button></div>
          <form id="pool-item-form">
            <div class="form-grid-2 mb-2">
              <div class="field"><label>Nhãn hiển thị khi trúng</label><input class="input" name="label" placeholder="Acc Lv.42 VIP 4" required /></div>
              <div class="field"><label>Hạng</label><input class="input" name="tier" value="COMMON" /></div>
            </div>
            <div class="form-grid-2 mb-2">
              <div class="field"><label>Tài khoản</label><input class="input" name="username" required /></div>
              <div class="field"><label>Mật khẩu</label><input class="input" name="password" required /></div>
            </div>
            <div class="form-grid-2 mb-2">
              <div class="field"><label>Email kèm</label><input class="input" name="email" placeholder="Trắng TT" /></div>
              <div class="field"><label>Pass Email</label><input class="input" name="email_password" placeholder="—" /></div>
            </div>
            <div class="field mb-3"><label>Ghi chú</label><input class="input" name="note" placeholder="Đổi mật khẩu ngay sau khi nhận." /></div>
            <button type="submit" class="btn btn-secondary" style="width:100%;">Thêm vào kho Túi Mù</button>
          </form>
        `);
        document.getElementById('pool-item-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.target).entries());
          data.box_id = boxId;
          const res = await S.addRandomPoolItem(data);
          if (!res.ok) return showToast(res.message, 'error');
          document.getElementById('modal-backdrop').classList.remove('open');
          showToast('Đã nạp acc vào kho Túi Mù!', 'success');
        });
      });
    });

    document.getElementById('add-prize-btn').addEventListener('click', () => {
      openModal(`
        <div class="modal-head"><h3>Thêm ô thưởng Vòng Quay</h3><button class="icon-btn" type="button" data-close-modal>✕</button></div>
        <form id="new-prize-form">
          <div class="form-grid-2 mb-2">
            <div class="field"><label>Nhãn</label><input class="input" name="label" placeholder="+20 Hoa Xu" required /></div>
            <div class="field">
              <label>Loại thưởng</label>
              <select class="select" name="prize_type">
                <option value="POINTS">Hoa Xu (POINTS)</option>
                <option value="TICKET">Vé quay (TICKET)</option>
                <option value="VOUCHER">Voucher VNĐ (VOUCHER)</option>
                <option value="NONE">Chúc may mắn (NONE)</option>
              </select>
            </div>
          </div>
          <div class="form-grid-2 mb-2">
            <div class="field"><label>Giá trị</label><input type="number" class="input tabular" name="prize_value" value="20" required /></div>
            <div class="field"><label>Trọng số (weight)</label><input type="number" class="input tabular" name="weight" value="10" required /></div>
          </div>
          <div class="form-grid-2 mb-3">
            <div class="field"><label>Tồn kho (trống = vô hạn)</label><input type="number" class="input tabular" name="stock" /></div>
            <div class="field"><label>Màu nền HEX</label><input class="input" name="color" value="#edf4f0" /></div>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;">Thêm ô thưởng</button>
        </form>
      `);
      document.getElementById('new-prize-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const res = await S.saveWheelPrize(Object.fromEntries(new FormData(e.target).entries()));
        if (!res.ok) return showToast(res.message, 'error');
        document.getElementById('modal-backdrop').classList.remove('open');
        showToast('Đã thêm ô Vòng Quay!', 'success');
        rerender();
      });
    });

    container.querySelectorAll('[data-del-prize]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-prize');
        const lbl = btn.getAttribute('data-prize-lbl');
        openConfirmModal({
          title: `Xóa ô "${lbl}"?`,
          message: 'Ô phần thưởng sẽ bị gỡ khỏi Vòng Quay May Mắn.',
          confirmLabel: 'Xóa',
          danger: true,
          onConfirm: async () => {
            const res = await S.deleteWheelPrize(id);
            showToast(res.ok ? 'Đã xóa ô thưởng.' : res.message, res.ok ? 'success' : 'error');
            rerender();
          }
        });
      });
    });
  }

  window.TGHVAdminExtras = {
    renderContactSettingsTab,
    renderRequestsTab,
    renderCatalogV2Tab
  };
})();
