// =========================================================
// shopacctghv — Shop Extras Module
// Flash Sale (module-scoped timer), Túi Mù, Giỏ Hàng, So Sánh Acc.
// =========================================================

(function () {
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  let dealsTimer = null;

  function stopDealsTimer() {
    if (dealsTimer) {
      clearInterval(dealsTimer);
      dealsTimer = null;
    }
  }

  function formatCountdown(endsAt) {
    const diff = new Date(endsAt).getTime() - Date.now();
    if (diff <= 0) return 'Đã kết thúc';
    const d = Math.floor(diff / 86400000);
    const h = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, '0');
    const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
    const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
    return d > 0 ? `${d}d ${h}:${m}:${s}` : `${h}:${m}:${s}`;
  }

  function renderDeals({ appEl, S, renderAccountCard, bindCardActions, renderCredRow, bindCredentialActions, showToast, openModal, openAuthModal }) {
    stopDealsTimer();
    const st = S.getState();
    const flashAccs = st.accounts.filter((a) => a.status === 'AVAILABLE' && a.isFlashSale);
    const boxes = st.randomBoxes || [];
    const isXmas = document.body.classList.contains('theme-christmas');

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>${isXmas ? '🎁 Túi Mù Noel & Deal Hoa Tuyết' : 'Túi Mù & Deal Giờ Vàng'}</h2>
              <p>Flash Sale đếm ngược thời gian thực &amp; Túi mù mở tự động phía server Supabase</p>
            </div>
            <a href="#/vong-quay" class="btn btn-soft btn-sm">${isXmas ? '🎄 Vòng Quay Noel →' : '🎡 Sang Vòng Quay →'}</a>
          </div>

          <h3 class="mb-2">⚡ Deal Flash Sale đang mở</h3>
          ${flashAccs.length ? `
            <div class="acc-grid mb-3">
              ${flashAccs.map((a) => `
                <div class="flash-wrap">
                  ${a.flashSaleEndsAt ? `<div class="flash-timer tabular" data-ends="${esc(a.flashSaleEndsAt)}">Còn ${formatCountdown(a.flashSaleEndsAt)}</div>` : ''}
                  ${renderAccountCard(a)}
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="empty-state mb-3">
              <div class="emoji">${isXmas ? '❄️' : '⏳'}</div>
              <h3>Hiện chưa có đợt Flash Sale nào</h3>
              <p>Admin có thể bật giá Flash Sale và thời hạn trực tiếp cho từng acc tại trang Quản trị.</p>
            </div>
          `}

          <h3 class="mb-2 mt-4">🎁 Túi Mù Hoa Viên</h3>
          ${!st.v2Ready ? `
            <div class="empty-state">
              <div class="emoji">🌱</div>
              <h3>Túi Mù đang chờ đồng bộ DB V2</h3>
              <p>Chạy <code>supabase/migration_v2_features.sql</code> để kích hoạt Túi Mù bốc tự động chống trùng bằng <code>FOR UPDATE SKIP LOCKED</code>.</p>
            </div>
          ` : boxes.length ? `
            <div class="box-grid">
              ${boxes.map((b) => `
                <article class="panel-card">
                  <div class="flex-between mb-2">
                    <span class="badge badge-vip">${esc(b.tier || 'STANDARD')}</span>
                    <strong class="text-primary tabular">${S.formatVND(b.price)}</strong>
                  </div>
                  <h3>${esc(b.name)}</h3>
                  <p class="text-muted mt-1" style="font-size:0.86rem;">${esc(b.description || '')}</p>
                  <div class="acc-specs mt-2">
                    <div class="acc-spec-item">${esc(b.lv_range || 'Đa dạng Lv')}</div>
                    <div class="acc-spec-item">${esc(b.vip_range || 'Đa dạng VIP')}</div>
                  </div>
                  <button type="button" class="btn btn-primary" style="width:100%;" data-open-box="${esc(b.id)}">Mở Túi Mù ngay</button>
                </article>
              `).join('')}
            </div>
          ` : `
            <div class="empty-state">
              <div class="emoji">🎁</div>
              <h3>Chưa có hạng Túi Mù nào đang mở bán</h3>
              <p>Admin có thể tạo Túi Mù và thêm kho acc tại <strong>Admin → Túi mù &amp; Vòng quay</strong>.</p>
            </div>
          `}
        </div>
      </section>
    `;

    bindCardActions(appEl);

    if (flashAccs.some((a) => a.flashSaleEndsAt)) {
      dealsTimer = setInterval(() => {
        const els = appEl.querySelectorAll('[data-ends]');
        if (!els.length) { stopDealsTimer(); return; }
        els.forEach((el) => { el.textContent = 'Còn ' + formatCountdown(el.getAttribute('data-ends')); });
      }, 1000);
    }

    appEl.querySelectorAll('[data-open-box]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!st.user.id) return openAuthModal('login');
        btn.disabled = true;
        btn.textContent = 'Đang mở hộp...';
        const res = await S.openRandomBox(btn.getAttribute('data-open-box'));
        btn.disabled = false;
        btn.textContent = 'Mở Túi Mù ngay';
        if (!res.ok) return showToast(res.message, 'error');
        const cr = res.data.credentials || {};
        const credHtml = typeof renderCredRow === 'function'
          ? `
            ${renderCredRow('Tài khoản:', cr.username || '—', { rowKey: 'box-u' })}
            ${renderCredRow('Mật khẩu:', cr.password || '—', { secret: true, rowKey: 'box-p' })}
            ${cr.email ? renderCredRow('Email:', cr.email, { rowKey: 'box-m' }) : ''}
            ${cr.email_password && cr.email_password !== '—' ? renderCredRow('Pass Email:', cr.email_password, { secret: true, rowKey: 'box-mp' }) : ''}
          `
          : `
            <div class="cred-row"><span>Tài khoản:</span><span class="cred-val">${esc(cr.username || '—')}</span></div>
            <div class="cred-row"><span>Mật khẩu:</span><span class="cred-val">${esc(cr.password || '—')}</span></div>
            <div class="cred-row"><span>Email:</span><span class="cred-val">${esc(cr.email || '—')}</span></div>
          `;
        openModal(`
          <div class="modal-head">
            <h3>🎉 Mở Túi Mù Thành Công!</h3>
            <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
          </div>
          <p class="text-muted">Bạn nhận được: <strong>${esc(res.data.label)}</strong> (${esc(res.data.tier)})</p>
          <div class="cred-box">${credHtml}</div>
          <div class="demo-note mt-2">${esc(cr.note || 'Hãy đổi mật khẩu ngay sau khi đăng nhập.')}</div>
          <div class="flex-gap mt-3"><button type="button" class="btn btn-primary" data-close-modal>Đã lưu thông tin</button></div>
        `);
        if (typeof bindCredentialActions === 'function') {
          const box = document.getElementById('modal-box');
          if (box) bindCredentialActions(box);
        }
      });
    });
  }

  function renderCart({ appEl, S, showToast, openAuthModal }) {
    const st = S.getState();
    const items = st.cart.map((id) => st.accounts.find((a) => a.id === id)).filter(Boolean);
    const unavailable = items.filter((a) => a.status !== 'AVAILABLE');
    const availableItems = items.filter((a) => a.status === 'AVAILABLE');
    const total = availableItems.reduce((s, a) => s + (a.effectivePrice || a.price), 0);

    appEl.innerHTML = `
      <section class="section">
        <div class="container" style="max-width:860px;">
          <div class="section-head">
            <div>
              <h2>Giỏ hàng của bạn (${items.length})</h2>
              <p>Thanh toán cùng lúc nhiều tài khoản bằng số dư Ví</p>
            </div>
            ${items.length ? `<button type="button" class="btn btn-outline btn-sm" id="cart-clear-btn">Xóa tất cả</button>` : ''}
          </div>

          ${unavailable.length ? `
            <div class="error-banner" role="alert">
              <span>Có <strong>${unavailable.length}</strong> tài khoản trong giỏ không còn sẵn hàng (đã bán hoặc đang giữ chỗ). Vui lòng bỏ ra trước khi thanh toán.</span>
              <button type="button" class="btn btn-sm btn-outline" id="cart-prune-btn">Xóa acc hết hàng</button>
            </div>
          ` : ''}

          ${items.length ? `
            <div class="panel-card mb-3">
              ${items.map((a) => {
                const isAvail = a.status === 'AVAILABLE';
                return `
                  <div class="cred-row" style="${isAvail ? '' : 'opacity:0.65;'}">
                    <div style="display:flex;gap:12px;align-items:center;min-width:0;flex:1;">
                      <img src="${esc(a.images?.[0] || 'assets/hero-garden.svg')}" alt="" width="64" height="48" decoding="async" style="width:64px;height:48px;object-fit:cover;border-radius:8px;flex-shrink:0;" />
                      <div style="min-width:0;">
                        <strong>${esc(a.code)} — ${esc(a.title)}</strong>
                        <div class="text-muted" style="font-size:0.82rem;">${esc(a.server)} • VIP ${a.vipLevel} • ${isAvail ? '<span style="color:var(--secondary);font-weight:600;">Còn hàng</span>' : `<span style="color:var(--danger);font-weight:600;">${a.status === 'RESERVED' ? 'Đang giữ chỗ' : 'Đã bán'}</span>`}</div>
                      </div>
                    </div>
                    <div class="flex-gap" style="flex-shrink:0;">
                      <strong class="text-primary tabular">${S.formatVND(a.effectivePrice || a.price)}</strong>
                      <button type="button" class="btn btn-sm btn-danger" data-rm-cart="${esc(a.id)}">Bỏ</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="panel-card flex-between">
              <div>
                <small class="text-muted">Tổng thanh toán (${availableItems.length} acc sẵn hàng)</small>
                <div class="tabular" style="font-size:1.5rem;font-weight:800;color:var(--primary);">${S.formatVND(total)}</div>
              </div>
              <button type="button" class="btn btn-primary btn-lg" id="cart-checkout-btn" ${(unavailable.length > 0 || availableItems.length === 0) ? 'disabled' : ''}>
                Thanh toán bằng Ví
              </button>
            </div>
          ` : `
            <div class="empty-state">
              <div class="emoji">🛒</div>
              <h3>Giỏ hàng đang trống</h3>
              <p>Hãy thêm tài khoản bạn yêu thích vào giỏ để thanh toán nhanh cùng lúc.</p>
              <a href="#/tai-khoan" class="btn btn-primary mt-2">Xem kho acc</a>
            </div>
          `}
        </div>
      </section>
    `;

    document.getElementById('cart-clear-btn')?.addEventListener('click', () => {
      S.clearCart();
      renderCart({ appEl, S, showToast, openAuthModal });
    });
    document.getElementById('cart-prune-btn')?.addEventListener('click', () => {
      unavailable.forEach((a) => S.removeFromCart(a.id));
      showToast('Đã xóa các tài khoản không còn sẵn hàng.');
      renderCart({ appEl, S, showToast, openAuthModal });
    });
    appEl.querySelectorAll('[data-rm-cart]').forEach((b) => {
      b.addEventListener('click', () => {
        S.removeFromCart(b.getAttribute('data-rm-cart'));
        renderCart({ appEl, S, showToast, openAuthModal });
      });
    });
    document.getElementById('cart-checkout-btn')?.addEventListener('click', async (e) => {
      if (!st.user.id) return openAuthModal('login');
      if (unavailable.length > 0) return showToast('Vui lòng xóa tài khoản hết hàng trước.', 'error');
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Đang thanh toán...';
      const res = await S.buyCart(availableItems.map((x) => x.id));
      btn.disabled = false;
      btn.textContent = 'Thanh toán bằng Ví';
      if (!res.ok) return showToast(res.message, 'error');
      S.clearCart();
      showToast('Thanh toán giỏ hàng thành công! Xem tài khoản trong Hồ sơ.', 'success');
      location.hash = '#/ho-so';
    });
  }

  function renderCompareBar(S, openModal) {
    let bar = document.getElementById('compare-bar');
    const st = S.getState();
    const list = st.compare.map((id) => st.accounts.find((a) => a.id === id)).filter(Boolean);

    if (!list.length) {
      if (bar) bar.remove();
      document.body.classList.remove('has-compare-bar');
      return;
    }
    document.body.classList.add('has-compare-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'compare-bar';
      bar.className = 'compare-bar';
      document.body.appendChild(bar);
    }
    bar.innerHTML = `
      <span style="font-size:0.84rem;font-weight:600;">So sánh (${list.length}/3): ${list.map((a) => esc(a.code)).join(', ')}</span>
      <div class="flex-gap" style="gap:6px;flex-wrap:nowrap;">
        <button type="button" class="btn btn-primary btn-sm" id="cmp-open-btn">Xem bảng</button>
        <button type="button" class="btn btn-outline btn-sm" id="cmp-clear-btn">Xóa</button>
      </div>
    `;
    document.getElementById('cmp-clear-btn').onclick = () => S.clearCompare();
    document.getElementById('cmp-open-btn').onclick = () => {
      openModal(`
        <div class="modal-head">
          <h3>So sánh tài khoản (${list.length})</h3>
          <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
        </div>
        <div class="table-wrap">
          <table style="min-width:540px;">
            <thead><tr><th>Thông số</th>${list.map((a) => `<th>${esc(a.code)}</th>`).join('')}</tr></thead>
            <tbody>
              <tr><td>Giá bán</td>${list.map((a) => `<td class="text-primary tabular"><strong>${S.formatVND(a.effectivePrice || a.price)}</strong></td>`).join('')}</tr>
              <tr><td>Server</td>${list.map((a) => `<td>${esc(a.server)}</td>`).join('')}</tr>
              <tr><td>Cấp độ / VIP</td>${list.map((a) => `<td class="tabular">Lv.${a.level} / VIP ${a.vipLevel}</td>`).join('')}</tr>
              <tr><td>Số bộ trang phục</td>${list.map((a) => `<td class="tabular">${a.outfitCount} bộ</td>`).join('')}</tr>
              <tr><td>Đơn giá / bộ đồ</td>${list.map((a) => `<td class="tabular">${a.outfitCount ? S.formatVND(Math.round((a.effectivePrice || a.price) / a.outfitCount)) : '—'}</td>`).join('')}</tr>
              <tr><td>Kim nguyên bảo</td>${list.map((a) => `<td class="tabular">${a.gems.toLocaleString('vi-VN')}</td>`).join('')}</tr>
              <tr><td>Liên kết</td>${list.map((a) => `<td>${esc(a.bindType)}</td>`).join('')}</tr>
            </tbody>
          </table>
        </div>
      `, true);
    };
  }

  window.TGHVShopExtras = {
    renderDeals,
    renderCart,
    renderCompareBar,
    stopDealsTimer,
    formatCountdown
  };
})();
