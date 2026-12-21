// =========================================================
// shopacctghv — Application UI & Hash Router
// Botanical Light • Event Delegation • IME-safe • 60fps
// =========================================================

(function () {
  const S = window.TGHVStore;
  const SEED = window.TGHV_SEED;

  // Cấu hình tập trung từ js/config.js (giữ nguyên thông tin ngân hàng gốc)
  const BANK_CONFIG = window.SHOP_BANK || {
    bankId: 'MB',
    bankName: 'MB Bank',
    accountNo: '0326877180',
    accountName: 'NGUYEN HOANG GIA BAO'
  };

  const SHOP_COPY = {
    deliverySpeedLabel: 'Tự động 24/7',
    deliverySpeedSub: 'Giao ngay sau thanh toán',
    supportLabel: 'Bảo hành',
    supportSub: 'Hỗ trợ đổi thông tin'
  };

  const appEl = document.getElementById('app');
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalBox = document.getElementById('modal-box');
  const lightboxBackdrop = document.getElementById('lightbox-backdrop');
  const lightboxImg = document.getElementById('lightbox-img');
  const toastContainer = document.getElementById('toast-container');
  const mobileNav = document.getElementById('mobile-nav');
  const mobileNavBackdrop = document.getElementById('mobile-nav-backdrop');
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');

  // Local view states
  let catalogFilter = { q: '', cat: '', server: '', priceRange: '', bind: '', sort: 'newest', quick: '' };
  let adminFilter = { q: '', status: '', orderQ: '' };
  let profileTab = 'orders';
  let adminTab = 'accounts';
  let selectedTopup = 200000;
  let activeGalleryIdx = 0;
  let topupPollTimer = null;
  let detailFlashTimer = null;
  let isComposing = false;
  let searchDebounce = null;
  let lastRoutePath = '';

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(() => el.remove(), 240);
    }, 3000);
  }

  function isModalOpen() {
    return modalBackdrop.classList.contains('open');
  }

  function openModal(html, large = false) {
    modalBox.className = large ? 'modal modal-lg' : 'modal';
    modalBox.innerHTML = html;
    modalBackdrop.classList.add('open');
    document.body.classList.add('no-scroll');
    modalBox.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', closeModal);
    });
    const firstFocusable = modalBox.querySelector('input, select, textarea, button:not([data-close-modal])');
    if (firstFocusable) setTimeout(() => firstFocusable.focus(), 40);
  }

  function closeModal() {
    modalBackdrop.classList.remove('open');
    if (!mobileNav.classList.contains('open') && !lightboxBackdrop.classList.contains('open')) {
      document.body.classList.remove('no-scroll');
    }
    setTimeout(() => {
      if (!modalBackdrop.classList.contains('open')) modalBox.innerHTML = '';
    }, 200);
  }

  function openConfirmModal({ title, message, confirmLabel = 'Xác nhận', danger = true, onConfirm }) {
    openModal(`
      <div class="modal-head">
        <h3>${esc(title)}</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
      </div>
      <p class="text-muted" style="margin-top:0;">${esc(message)}</p>
      <div class="flex-gap mt-3" style="justify-content:flex-end;">
        <button class="btn btn-outline" type="button" data-close-modal>Hủy</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" id="confirm-ok-btn">${esc(confirmLabel)}</button>
      </div>
    `);
    document.getElementById('confirm-ok-btn').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Đang xử lý...';
      await onConfirm();
      closeModal();
    });
  }

  function openLightbox(src) {
    lightboxImg.src = src;
    lightboxBackdrop.classList.add('open');
    document.body.classList.add('no-scroll');
  }

  function closeLightbox() {
    lightboxBackdrop.classList.remove('open');
    if (!isModalOpen() && !mobileNav.classList.contains('open')) {
      document.body.classList.remove('no-scroll');
    }
  }

  function setMobileNav(open) {
    mobileNav.classList.toggle('open', open);
    mobileNavBackdrop.classList.toggle('open', open);
    mobileMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) document.body.classList.add('no-scroll');
    else if (!isModalOpen() && !lightboxBackdrop.classList.contains('open')) {
      document.body.classList.remove('no-scroll');
    }
  }

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  lightboxBackdrop.addEventListener('click', closeLightbox);
  mobileNavBackdrop.addEventListener('click', () => setMobileNav(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      closeLightbox();
      setMobileNav(false);
    }
  });

  async function copyText(text, label = 'Đã sao chép') {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast(`${label}`, 'success');
        return true;
      }
      throw new Error('Clipboard unavailable');
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (ok) {
          showToast(`${label}`, 'success');
          return true;
        }
      } catch {}
      showToast('Không thể sao chép tự động. Vui lòng bôi đen để copy.', 'error');
      return false;
    }
  }

  function stopTopupPolling() {
    if (topupPollTimer) {
      clearInterval(topupPollTimer);
      topupPollTimer = null;
    }
  }

  function stopDetailFlashTimer() {
    if (detailFlashTimer) {
      clearInterval(detailFlashTimer);
      detailFlashTimer = null;
    }
  }

  function formatCountdown(endsAt) {
    const ms = new Date(endsAt).getTime() - Date.now();
    if (!Number.isFinite(ms) || ms <= 0) return 'Đã hết hạn';
    const sec = Math.floor(ms / 1000);
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
  }

  function toDatetimeLocalVal(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function startTopupPolling() {
    stopTopupPolling();
    const st = S.getState();
    if (!st.user.id) return;
    topupPollTimer = setInterval(async () => {
      if (document.hidden || getCurrentRoute().path !== '/nap-tien') return;
      const prev = S.getState().user.balance;
      await S.refresh();
      const now = S.getState().user.balance;
      if (now > prev) {
        showToast(`Nhận tiền thành công +${S.formatVND(now - prev)}!`, 'success');
        renderTopup();
      }
    }, 8000);
  }

  document.addEventListener('visibilitychange', () => {
    if (getCurrentRoute().path === '/nap-tien') {
      if (document.hidden) stopTopupPolling();
      else startTopupPolling();
    }
  });

  function statusBadge(status) {
    const map = {
      AVAILABLE: ['badge-available', 'Còn hàng'],
      RESERVED: ['badge-reserved', 'Đang giữ chỗ'],
      SOLD: ['badge-sold', 'Đã bán'],
      HIDDEN: ['badge-sold', 'Đang ẩn'],
      PENDING: ['badge-reserved', 'Chờ duyệt'],
      APPROVED: ['badge-available', 'Đã duyệt'],
      PUBLISHED: ['badge-primary', 'Đã đăng bán'],
      REJECTED: ['badge-danger', 'Từ chối']
    };
    const [cls, text] = map[status] || ['badge-sold', status];
    return `<span class="badge ${cls}">${esc(text)}</span>`;
  }

  function renderErrorBanner() {
    const st = S.getState();
    if (!st.error) return '';
    return `
      <div class="error-banner" role="alert">
        <span>${esc(st.error)}</span>
        <button class="btn btn-sm btn-outline" type="button" data-retry-load>Thử lại</button>
      </div>
    `;
  }

  function renderSkeletonGrid(count = 4) {
    return `
      <div class="acc-grid" aria-busy="true" aria-label="Đang tải danh sách tài khoản">
        ${Array.from({ length: count }).map(() => `
          <div class="skeleton-card">
            <div class="skeleton skeleton-thumb"></div>
            <div class="skeleton-body">
              <div class="skeleton skeleton-line"></div>
              <div class="skeleton skeleton-line med"></div>
              <div class="skeleton skeleton-line short"></div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderCredRow(label, value, { secret = false, copy = true, rowKey = '' } = {}) {
    const displayVal = secret ? '••••••••' : value;
    return `
      <div class="cred-row">
        <span>${esc(label)}</span>
        <div class="flex-gap" style="gap:6px; justify-content:flex-end;">
          <span class="cred-val" data-cred-val="${esc(rowKey)}" data-raw="${esc(value)}" data-masked="${secret ? '1' : '0'}">${esc(displayVal)}</span>
          ${secret ? `<button class="btn btn-sm btn-outline" type="button" data-toggle-secret="${esc(rowKey)}">Hiện</button>` : ''}
          ${copy && value && value !== '—' ? `<button class="btn btn-sm btn-soft" type="button" data-copy="${esc(value)}">Copy</button>` : ''}
        </div>
      </div>
    `;
  }

  function bindCredentialActions(container) {
    container.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy')));
    });
    container.querySelectorAll('[data-toggle-secret]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-toggle-secret');
        const valEl = container.querySelector(`[data-cred-val="${key}"]`);
        if (!valEl) return;
        const isMasked = valEl.getAttribute('data-masked') === '1';
        valEl.textContent = isMasked ? valEl.getAttribute('data-raw') : '••••••••';
        valEl.setAttribute('data-masked', isMasked ? '0' : '1');
        btn.textContent = isMasked ? 'Ẩn' : 'Hiện';
      });
    });
  }

  function updateHeader() {
    const st = S.getState();
    const balEl = document.getElementById('header-balance');
    if (st.loading && !st.ready) {
      balEl.textContent = '—';
      balEl.classList.add('skeleton-inline');
    } else {
      balEl.classList.remove('skeleton-inline');
      balEl.textContent = st.user.id ? S.formatVND(st.user.balance) : 'Đăng nhập';
    }

    // Hoa Xu pill
    const ptsPill = document.getElementById('header-points-pill');
    const ptsVal = document.getElementById('header-points');
    if (ptsPill && ptsVal) {
      ptsPill.style.display = st.user.id ? 'inline-flex' : 'none';
      ptsVal.textContent = st.user.rewardPoints || 0;
    }

    // Cart badge
    const cartBadge = document.getElementById('header-cart-count');
    if (cartBadge) {
      const cnt = (st.cart || []).length;
      cartBadge.style.display = cnt ? 'grid' : 'none';
      cartBadge.textContent = cnt;
    }

    // Ẩn link Admin với khách thường
    const isAdmin = st.user.id && st.user.role === 'ADMIN';
    const navAdmin = document.getElementById('nav-admin-link');
    const mobAdmin = document.getElementById('mobile-admin-link');
    if (navAdmin) navAdmin.style.display = isAdmin ? '' : 'none';
    if (mobAdmin) mobAdmin.style.display = isAdmin ? '' : 'none';

    const routePath = getCurrentRoute().path;
    document.querySelectorAll('.nav-link, .bottom-nav-item').forEach((link) => {
      const r = link.getAttribute('data-route');
      if (!r) return;
      const isActive = r === '/' ? routePath === '/' : routePath.startsWith(r);
      link.classList.toggle('active', isActive);
    });

    window.TGHVContact?.renderFooterLinks?.();
    window.TGHVContact?.renderFloatingWidgetMenu?.();
    window.TGHVShopExtras?.renderCompareBar?.(S, openModal);
  }

  function getCurrentRoute() {
    const raw = (location.hash || '#/').slice(1);
    const [pathPart, queryPart] = raw.split('?');
    const path = pathPart || '/';
    const params = new URLSearchParams(queryPart || '');
    return { path, params };
  }

  function navigate(hash) {
    location.hash = hash;
    setMobileNav(false);
  }

  function buildCatalogHash() {
    const p = new URLSearchParams();
    if (catalogFilter.q) p.set('q', catalogFilter.q);
    if (catalogFilter.cat) p.set('cat', catalogFilter.cat);
    if (catalogFilter.server) p.set('server', catalogFilter.server);
    if (catalogFilter.bind) p.set('bind', catalogFilter.bind);
    if (catalogFilter.priceRange) p.set('price', catalogFilter.priceRange);
    if (catalogFilter.quick) p.set('quick', catalogFilter.quick);
    if (catalogFilter.sort && catalogFilter.sort !== 'newest') p.set('sort', catalogFilter.sort);
    const qs = p.toString();
    return qs ? `#/tai-khoan?${qs}` : '#/tai-khoan';
  }

  function buildVietQrUrl(amount, memo) {
    return `https://img.vietqr.io/image/${BANK_CONFIG.bankId}-${BANK_CONFIG.accountNo}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(memo)}&accountName=${encodeURIComponent(BANK_CONFIG.accountName)}`;
  }

  // ---------- Reusable Account Card (No inline onclick) ----------
  function renderAccountCard(acc) {
    const st = S.getState();
    const isFav = st.favorites.includes(acc.id);
    const inCart = (st.cart || []).includes(acc.id);
    const inCmp = (st.compare || []).includes(acc.id);
    const cover = acc.images?.[0] || 'assets/hero-garden.svg';
    const effPrice = acc.effectivePrice || acc.price;
    const strikePrice = acc.isFlashSale ? acc.price : acc.originalPrice;
    const salePct = acc.isFlashSale && acc.price > 0 ? Math.max(1, Math.round((1 - effPrice / acc.price) * 100)) : 0;
    const cardCls = `acc-card${acc.isFlashSale ? ' is-flash' : ''}${acc.featured ? ' is-featured' : ''}`;
    return `
      <article class="${cardCls}">
        <div class="acc-thumb" data-open-acc="${esc(acc.id)}">
          <img src="${esc(cover)}" alt="${esc(acc.title)}" loading="lazy" decoding="async" width="400" height="300" />
          <div class="acc-thumb-overlay">
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              ${statusBadge(acc.status)}
              ${acc.isFlashSale ? `<span class="badge badge-danger">-${salePct}%</span>` : ''}
              ${acc.vipLevel >= 6 ? `<span class="badge badge-vip">VIP ${acc.vipLevel}</span>` : ''}
            </div>
            <button class="fav-btn ${isFav ? 'active' : ''}" type="button" data-fav="${esc(acc.id)}" aria-label="${isFav ? 'Bỏ yêu thích' : 'Thêm yêu thích'}">
              ${isFav ? '♥' : '♡'}
            </button>
          </div>
          <span class="acc-code-pill">${esc(acc.code)}</span>
        </div>
        <div class="acc-body">
          <div class="acc-title" data-open-acc="${esc(acc.id)}">${esc(acc.title)}</div>
          <div class="acc-specs">
            <div class="acc-spec-item">SV: <strong>${esc(acc.server.split(' - ')[0])}</strong></div>
            <div class="acc-spec-item">Lv.<strong>${acc.level}</strong> • <strong>${acc.outfitCount}</strong> bộ</div>
            <div class="acc-spec-item">KNB: <strong>${acc.gems.toLocaleString('vi-VN')}</strong></div>
            <div class="acc-spec-item" title="${esc(acc.bindType)}">${esc(acc.bindType)}</div>
          </div>
          <div class="acc-footer">
            <div class="price-block">
              <span class="price-now">${S.formatVND(effPrice)}</span>
              ${strikePrice > effPrice ? `<span class="price-old">${S.formatVND(strikePrice)}</span>` : ''}
            </div>
            <div class="acc-card-actions">
              ${acc.status === 'AVAILABLE' ? `
                <button type="button" class="btn btn-sm btn-outline btn-icon-sq ${inCart ? 'active' : ''}" data-add-cart="${esc(acc.id)}" title="${inCart ? 'Bỏ khỏi giỏ' : 'Thêm vào giỏ'}" aria-label="${inCart ? 'Bỏ khỏi giỏ' : 'Thêm vào giỏ'}">🛒</button>
                <button type="button" class="btn btn-sm btn-outline btn-icon-sq ${inCmp ? 'active' : ''}" data-cmp-acc="${esc(acc.id)}" title="${inCmp ? 'Bỏ so sánh' : 'So sánh'}" aria-label="${inCmp ? 'Bỏ so sánh' : 'So sánh'}">⇄</button>
              ` : ''}
              <a href="#/tai-khoan/${esc(acc.id)}" class="btn btn-sm btn-view-main ${acc.status === 'AVAILABLE' ? 'btn-primary' : 'btn-outline'}">
                ${acc.status === 'AVAILABLE' ? 'Xem' : 'Chi tiết'}
              </a>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  // ---------- View 1: Home ----------
  function renderHome() {
    const st = S.getState();
    const isXmas = document.body.classList.contains('theme-christmas');
    const availableAccounts = st.accounts.filter((a) => a.status === 'AVAILABLE');
    const availableCount = availableAccounts.length;
    const soldCount = st.accounts.filter((a) => a.status === 'SOLD').length;
    const featured = (availableAccounts.length ? availableAccounts : st.accounts)
      .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0))
      .slice(0, 4);
    const heroAcc = featured[0] || st.accounts[0] || null;
    const firstCoupon = st.coupons[0]?.code || 'HOAVIEN10';
    const hasRealReviews = Array.isArray(st.reviews) && st.reviews.length > 0;
    const reviewItems = hasRealReviews
      ? st.reviews.slice(0, 6).map((r) => ({
          rating: Math.max(1, Math.min(5, Number(r.rating) || 5)),
          content: r.content,
          customerName: r.display_name || 'Khách hàng',
          tag: 'Đánh giá xác thực',
          date: r.created_at ? new Date(r.created_at).toLocaleDateString('vi-VN') : ''
        }))
      : SEED.feedbacks;

    appEl.innerHTML = `
      <section class="hero">
        <div class="container">
          ${renderErrorBanner()}
          <div class="hero-card">
            <div>
              <span class="hero-eyebrow">${isXmas ? '🎄 Giáng Sinh An Lành • Giao dịch tự động 24/7' : 'Giao dịch tự động 24/7'}</span>
              <h1>Săn acc <span>Thế Giới Hoa Viên</span> đẹp, an toàn &amp; nhận ngay</h1>
              <p>
                Chuyên tài khoản VIP, tủ đồ trang phục hoa hiếm, trắng thông tin tại <strong>shopacctghv</strong>.
                Thanh toán VietQR tự động, mở khóa thông tin acc tức thì và hỗ trợ thu mua / ký gửi minh bạch.
              </p>
              <div class="hero-ctas">
                <a href="#/tai-khoan" class="btn btn-primary btn-lg">Khám phá kho acc</a>
                <a href="#/thu-mua-ky-gui" class="btn btn-outline btn-lg">Thu mua / Ký gửi acc</a>
              </div>
              <div class="trust-row">
                <span class="trust-item"><i>✓</i> Giao acc tự động 24/7</span>
                <span class="trust-item"><i>✓</i> Kiểm duyệt kỹ trắng TT</span>
                <span class="trust-item"><i>✓</i> Bảo hành tranh chấp</span>
              </div>
            </div>
            <div class="hero-media">
              <img src="assets/hero-garden.svg" alt="Khu vườn Thế Giới Hoa Viên" decoding="async" width="800" height="600" />
              ${heroAcc ? `
                <div class="hero-float-card">
                  <div>
                    <strong>${esc(heroAcc.code)} • VIP ${heroAcc.vipLevel}</strong>
                    <small>${heroAcc.outfitCount} bộ trang phục • ${esc(heroAcc.bindType)}</small>
                  </div>
                  <a href="#/tai-khoan/${esc(heroAcc.id)}" class="btn btn-primary btn-sm">Xem ngay</a>
                </div>
              ` : ''}
            </div>
          </div>

          <div class="noel-hub-grid">
            <a href="#/san-deal" class="noel-hub-card">
              <div class="noel-hub-icon">🎁</div>
              <div>
                <strong>${isXmas ? 'Túi mù & Deal Hoa Tuyết' : 'Túi mù & Deal Giờ Vàng'}</strong>
                <small>Săn Flash Sale thật &amp; mở hộp acc ngẫu nhiên</small>
              </div>
            </a>
            <a href="#/vong-quay" class="noel-hub-card">
              <div class="noel-hub-icon">🎡</div>
              <div>
                <strong>${isXmas ? 'Vòng Quay Noel' : 'Vòng Quay May Mắn'}</strong>
                <small>Nhận Hoa Xu, voucher, vé quay &amp; acc thưởng</small>
              </div>
            </a>
            <a href="#/diem-danh" class="noel-hub-card">
              <div class="noel-hub-icon">${isXmas ? '🎄' : '🌱'}</div>
              <div>
                <strong>${isXmas ? 'Mở Quà Điểm Danh 7 Ngày' : 'Tưới Cây Điểm Danh 7 Ngày'}</strong>
                <small>Tích chuỗi nhận Hoa Xu &amp; đổi voucher mỗi ngày</small>
              </div>
            </a>
          </div>

          <div class="stats-grid">
            <div class="stat-card">
              <div class="stat-icon rose">🌷</div>
              <div>
                <div class="val">${st.loading ? '—' : `${availableCount} acc`}</div>
                <div class="lbl">Đang sẵn hàng</div>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-icon sage">✓</div>
              <div>
                <div class="val">${st.loading ? '—' : `${soldCount} acc`}</div>
                <div class="lbl">Đã giao dịch trên kho</div>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-icon gold">⚡</div>
              <div>
                <div class="val">${esc(SHOP_COPY.deliverySpeedLabel)}</div>
                <div class="lbl">${esc(SHOP_COPY.deliverySpeedSub)}</div>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-icon rose">🛡</div>
              <div>
                <div class="val">${esc(SHOP_COPY.supportLabel)}</div>
                <div class="lbl">${esc(SHOP_COPY.supportSub)}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>Danh mục nổi bật</h2>
              <p>Chọn nhanh kiểu tài khoản phù hợp với phong cách khu vườn của bạn</p>
            </div>
            <a href="#/tai-khoan" class="btn btn-outline btn-sm">Xem tất cả →</a>
          </div>
          <div class="cat-grid">
            ${SEED.categories.map((c) => `
              <div class="cat-card" role="button" tabindex="0" data-cat-link="${esc(c.id)}">
                <div class="cat-emoji">${c.emoji}</div>
                <h3>${esc(c.name)}</h3>
                <small>${esc(c.desc)}</small>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>Acc mới &amp; nổi bật</h2>
              <p>Đã kiểm tra kỹ tình trạng liên kết, sẵn sàng bàn giao tự động ngay sau thanh toán</p>
            </div>
            <a href="#/tai-khoan" class="btn btn-soft btn-sm">Lọc nâng cao →</a>
          </div>
          ${st.loading
            ? renderSkeletonGrid(4)
            : featured.length
              ? `<div class="acc-grid">${featured.map(renderAccountCard).join('')}</div>`
              : `<div class="empty-state"><div class="emoji">🌼</div><h3>Kho acc đang được cập nhật</h3><p>Hãy quay lại sau hoặc gửi acc muốn bán tại mục Thu mua / Ký gửi.</p></div>`}
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="consign-banner">
            <div style="max-width:600px;">
              <span class="badge badge-available mb-2">Dịch vụ Thu mua &amp; Ký gửi</span>
              <h2 style="font-size:1.6rem;">Cần bán acc hoặc nhờ shop bán hộ?</h2>
              <p class="text-muted mt-1" style="margin-bottom:0;">
                Gửi thông tin acc Thế Giới Hoa Viên chỉ trong 1 phút. Shop hỗ trợ <strong>thu mua nhanh</strong> trong ngày hoặc <strong>ký gửi đăng bán</strong> trên hệ thống (hoa hồng minh bạch 10%).
              </p>
            </div>
            <div class="flex-gap">
              <a href="#/thu-mua-ky-gui" class="btn btn-secondary btn-lg">Gửi acc ngay</a>
              <a href="#/huong-dan" class="btn btn-outline">Xem quy trình</a>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>Quy trình mua acc 3 bước</h2>
              <p>Đơn giản, minh bạch, tự động hoàn toàn</p>
            </div>
          </div>
          <div class="steps-grid">
            <div class="step-card">
              <div class="step-num">1</div>
              <h3>Chọn acc ưng ý</h3>
              <p>Lọc theo server, cấp VIP, số bộ trang phục hoa, giá tiền và kiểm tra kỹ ảnh chụp màn hình thực tế.</p>
            </div>
            <div class="step-card">
              <div class="step-num">2</div>
              <h3>Nạp ví / Thanh toán VietQR</h3>
              <p>Quét mã QR chuyển khoản tự động cộng tiền ví 24/7. Có thể áp dụng mã giảm giá <code>${esc(firstCoupon)}</code>.</p>
            </div>
            <div class="step-card">
              <div class="step-num">3</div>
              <h3>Nhận acc tức thì</h3>
              <p>Hệ thống tự mở khóa tài khoản, mật khẩu &amp; Gmail phụ (nếu có) trong mục Hồ sơ để bạn đổi bảo mật ngay.</p>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>${hasRealReviews ? 'Đánh giá xác thực từ khách đã mua' : 'Khách hàng nói gì về shopacctghv'}</h2>
            </div>
          </div>
          <div class="feedback-grid">
            ${reviewItems.map((f) => `
              <div class="feedback-card">
                <div class="stars" aria-label="${f.rating} sao">${'★'.repeat(f.rating)}</div>
                <p>“${esc(f.content)}”</p>
                <div class="feedback-author">
                  <strong>${esc(f.customerName)}</strong>
                  <span>${esc(f.tag)}${f.date ? ` • ${esc(f.date)}` : ''}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          ${window.TGHVContact ? window.TGHVContact.renderCommunitySection() : ''}
        </div>
      </section>

      <section class="section">
        <div class="container" style="max-width:860px;">
          <div class="section-head">
            <div>
              <h2>Câu hỏi thường gặp</h2>
            </div>
          </div>
          <div class="faq-list">
            ${SEED.faqs.map((item) => `
              <details class="faq-item">
                <summary>${esc(item.q)} <span aria-hidden="true">+</span></summary>
                <p>${esc(item.a)}</p>
              </details>
            `).join('')}
          </div>
        </div>
      </section>
    `;

    appEl.querySelectorAll('[data-cat-link]').forEach((el) => {
      const go = () => navigate(`#/tai-khoan?cat=${encodeURIComponent(el.getAttribute('data-cat-link'))}`);
      el.addEventListener('click', go);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    bindCardActions(appEl);
  }

  // ---------- View 2: Catalog (IME-safe, targeted DOM update, URL sync) ----------
  function getFilteredCatalog() {
    const st = S.getState();
    return st.accounts
      .filter((a) => {
        if (catalogFilter.q) {
          const q = catalogFilter.q.toLowerCase();
          const hit = [a.code, a.title, a.server, a.rareFlowers, a.bindType].some((s) =>
            String(s || '').toLowerCase().includes(q)
          );
          if (!hit) return false;
        }
        if (catalogFilter.cat && a.categoryId !== catalogFilter.cat) return false;
        if (catalogFilter.server && a.server !== catalogFilter.server) return false;
        if (catalogFilter.bind && a.bindType !== catalogFilter.bind) return false;
        if (catalogFilter.quick === 'flash' && !a.isFlashSale) return false;
        if (catalogFilter.quick === 'consigned' && !a.isConsigned) return false;
        if (catalogFilter.quick === 'offer' && !a.allowOffer) return false;
        if (catalogFilter.quick === 'clean' && a.bindType !== 'Trắng thông tin') return false;
        if (catalogFilter.quick === 'vip' && a.vipLevel < 6) return false;
        const p = a.effectivePrice || a.price;
        if (catalogFilter.priceRange === 'under300' && p >= 300000) return false;
        if (catalogFilter.priceRange === '300to800' && (p < 300000 || p > 800000)) return false;
        if (catalogFilter.priceRange === 'over800' && p <= 800000) return false;
        return true;
      })
      .sort((a, b) => {
        const pa = a.effectivePrice || a.price;
        const pb = b.effectivePrice || b.price;
        if (catalogFilter.sort === 'price_asc') return pa - pb;
        if (catalogFilter.sort === 'price_desc') return pb - pa;
        if (catalogFilter.sort === 'vip_desc') return b.vipLevel - a.vipLevel;
        // newest: ưu tiên còn hàng, sau đó theo created_at mới nhất
        const availDiff = (a.status === 'AVAILABLE' ? 0 : 1) - (b.status === 'AVAILABLE' ? 0 : 1);
        if (availDiff !== 0) return availDiff;
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
  }

  function updateCatalogResultsOnly() {
    const st = S.getState();
    const gridWrap = document.getElementById('catalog-grid-wrap');
    const countEl = document.getElementById('catalog-count');
    if (!gridWrap || !countEl) return;

    if (st.loading) {
      countEl.textContent = 'Đang tải danh sách tài khoản...';
      gridWrap.innerHTML = renderSkeletonGrid(8);
      return;
    }

    const filtered = getFilteredCatalog();
    countEl.innerHTML = `Tìm thấy <strong>${filtered.length}</strong> tài khoản phù hợp`;
    gridWrap.innerHTML = filtered.length
      ? `<div class="acc-grid">${filtered.map(renderAccountCard).join('')}</div>`
      : `<div class="empty-state">
          <div class="emoji">🌼</div>
          <h3>Không tìm thấy tài khoản phù hợp</h3>
          <p>Hãy thử nới rộng bộ lọc hoặc đặt lại tìm kiếm.</p>
        </div>`;
    bindCardActions(gridWrap);
  }

  function renderCatalog(params) {
    const st = S.getState();
    // Đồng bộ filter từ URL hash (reset khi không có query param)
    catalogFilter = {
      q: params.get('q') || '',
      cat: params.get('cat') || '',
      server: params.get('server') || '',
      bind: params.get('bind') || '',
      priceRange: params.get('price') || '',
      quick: params.get('quick') || '',
      sort: params.get('sort') || 'newest'
    };

    const bindOptions = ['Trắng thông tin', 'Full Gmail phụ', 'Facebook clone'];
    const quickChips = [
      { id: '', label: 'Tất cả' },
      { id: 'flash', label: '🔥 Flash Sale' },
      { id: 'consigned', label: '🤝 Acc Ký Gửi' },
      { id: 'offer', label: '💬 Có Thể Trả Giá' },
      { id: 'clean', label: '🛡 Trắng TT' },
      { id: 'vip', label: '👑 VIP Cao' }
    ];
    const recentAccounts = (st.recent || [])
      .map((id) => st.accounts.find((a) => a.id === id))
      .filter(Boolean)
      .slice(0, 8);

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          ${renderErrorBanner()}
          <div class="section-head">
            <div>
              <h2>Kho tài khoản Thế Giới Hoa Viên</h2>
              <p id="catalog-count">Đang tải danh sách tài khoản...</p>
            </div>
            <button class="btn btn-outline btn-sm" type="button" id="reset-filter-btn">Đặt lại bộ lọc</button>
          </div>

          <div class="chip-row mb-2">
            ${quickChips.map((ch) => `
              <button type="button" class="filter-chip ${catalogFilter.quick === ch.id ? 'active' : ''}" data-quick="${esc(ch.id)}">${esc(ch.label)}</button>
            `).join('')}
          </div>

          <div class="filter-panel">
            <div class="filter-grid">
              <div class="field">
                <label for="f-q">Tìm kiếm mã acc / tên / hoa</label>
                <input class="input" id="f-q" placeholder="VD: TGHV-001, Sen Vàng, VIP 8..." value="${esc(catalogFilter.q)}" autocomplete="off" />
              </div>
              <div class="field">
                <label for="f-cat">Danh mục</label>
                <select class="select" id="f-cat">
                  <option value="">Tất cả danh mục</option>
                  ${SEED.categories.map((c) => `<option value="${c.id}" ${catalogFilter.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="f-server">Server</label>
                <select class="select" id="f-server">
                  <option value="">Tất cả server</option>
                  ${SEED.servers.map((sv) => `<option value="${esc(sv)}" ${catalogFilter.server === sv ? 'selected' : ''}>${esc(sv)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="f-bind">Tình trạng liên kết</label>
                <select class="select" id="f-bind">
                  <option value="">Mọi liên kết</option>
                  ${bindOptions.map((b) => `<option value="${esc(b)}" ${catalogFilter.bind === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="f-price">Khoảng giá</label>
                <select class="select" id="f-price">
                  <option value="">Mọi mức giá</option>
                  <option value="under300" ${catalogFilter.priceRange === 'under300' ? 'selected' : ''}>Dưới 300.000đ</option>
                  <option value="300to800" ${catalogFilter.priceRange === '300to800' ? 'selected' : ''}>300.000đ – 800.000đ</option>
                  <option value="over800" ${catalogFilter.priceRange === 'over800' ? 'selected' : ''}>Trên 800.000đ</option>
                </select>
              </div>
              <div class="field">
                <label for="f-sort">Sắp xếp</label>
                <select class="select" id="f-sort">
                  <option value="newest" ${catalogFilter.sort === 'newest' ? 'selected' : ''}>Mới nhất (ưu tiên còn hàng)</option>
                  <option value="price_asc" ${catalogFilter.sort === 'price_asc' ? 'selected' : ''}>Giá thấp → cao</option>
                  <option value="price_desc" ${catalogFilter.sort === 'price_desc' ? 'selected' : ''}>Giá cao → thấp</option>
                  <option value="vip_desc" ${catalogFilter.sort === 'vip_desc' ? 'selected' : ''}>Cấp VIP cao nhất</option>
                </select>
              </div>
            </div>
          </div>

          <div id="catalog-grid-wrap"></div>

          ${recentAccounts.length ? `
            <div class="recent-strip mt-4">
              <h3 class="mb-2" style="font-size:1.05rem;">Đã xem gần đây (${recentAccounts.length})</h3>
              <div class="recent-scroll">
                ${recentAccounts.map((ra) => `
                  <a href="#/tai-khoan/${esc(ra.id)}" class="recent-mini">
                    <img src="${esc(ra.images?.[0] || 'assets/hero-garden.svg')}" alt="${esc(ra.code)}" loading="lazy" decoding="async" />
                    <div>
                      <strong>${esc(ra.code)}</strong>
                      <small class="tabular">${S.formatVND(ra.effectivePrice || ra.price)}</small>
                    </div>
                  </a>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </section>
    `;

    updateCatalogResultsOnly();

    const syncUrlQuietly = () => {
      const nextHash = buildCatalogHash();
      if (location.hash !== nextHash) history.replaceState(null, '', nextHash);
    };

    const qInput = document.getElementById('f-q');
    qInput.addEventListener('compositionstart', () => { isComposing = true; });
    qInput.addEventListener('compositionend', () => {
      isComposing = false;
      catalogFilter.q = qInput.value.trim();
      syncUrlQuietly();
      updateCatalogResultsOnly();
    });
    qInput.addEventListener('input', () => {
      if (isComposing) return;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        catalogFilter.q = qInput.value.trim();
        syncUrlQuietly();
        updateCatalogResultsOnly();
      }, 180);
    });

    const bindSelect = (id, key) => {
      document.getElementById(id).addEventListener('change', (e) => {
        catalogFilter[key] = e.target.value;
        syncUrlQuietly();
        updateCatalogResultsOnly();
      });
    };
    bindSelect('f-cat', 'cat');
    bindSelect('f-server', 'server');
    bindSelect('f-bind', 'bind');
    bindSelect('f-price', 'priceRange');
    bindSelect('f-sort', 'sort');

    appEl.querySelectorAll('[data-quick]').forEach((chip) => {
      chip.addEventListener('click', () => {
        catalogFilter.quick = chip.getAttribute('data-quick') || '';
        appEl.querySelectorAll('[data-quick]').forEach((c) => c.classList.toggle('active', c === chip));
        syncUrlQuietly();
        updateCatalogResultsOnly();
      });
    });

    document.getElementById('reset-filter-btn').addEventListener('click', () => {
      catalogFilter = { q: '', cat: '', server: '', priceRange: '', bind: '', quick: '', sort: 'newest' };
      history.replaceState(null, '', '#/tai-khoan');
      document.getElementById('f-q').value = '';
      document.getElementById('f-cat').value = '';
      document.getElementById('f-server').value = '';
      document.getElementById('f-bind').value = '';
      document.getElementById('f-price').value = '';
      document.getElementById('f-sort').value = 'newest';
      appEl.querySelectorAll('[data-quick]').forEach((c) => c.classList.toggle('active', c.getAttribute('data-quick') === ''));
      updateCatalogResultsOnly();
    });
  }

  // ---------- View 3: Account Detail (local gallery/fav updates) ----------
  function renderDetail(accId) {
    stopDetailFlashTimer();
    const st = S.getState();
    if (st.loading) {
      appEl.innerHTML = `<section class="section"><div class="container">${renderSkeletonGrid(2)}</div></section>`;
      return;
    }
    const acc = st.accounts.find((a) => a.id === accId);
    if (!acc) {
      appEl.innerHTML = `<section class="section"><div class="container"><div class="empty-state"><div class="emoji">🥀</div><h3>Không tìm thấy tài khoản</h3><a href="#/tai-khoan" class="btn btn-primary mt-2">Quay lại kho acc</a></div></div></section>`;
      return;
    }
    S.pushRecent(acc.id);

    const images = acc.images?.length ? acc.images : ['assets/hero-garden.svg'];
    if (activeGalleryIdx >= images.length) activeGalleryIdx = 0;
    const isFav = st.favorites.includes(acc.id);
    const inCart = (st.cart || []).includes(acc.id);
    const inCmp = (st.compare || []).includes(acc.id);
    const effPrice = acc.effectivePrice || acc.price;
    const strikePrice = acc.isFlashSale ? acc.price : acc.originalPrice;
    const salePct = acc.isFlashSale && acc.price > 0 ? Math.max(1, Math.round((1 - effPrice / acc.price) * 100)) : 0;
    const related = st.accounts.filter((a) => a.id !== acc.id && a.status === 'AVAILABLE').slice(0, 4);
    const couponHints = st.coupons.map((c) => `<code>${esc(c.code)}</code>`).join(', ');

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          ${renderErrorBanner()}
          <div class="mb-3 text-muted" style="font-size:0.86rem;">
            <a href="#/">Trang chủ</a> / <a href="#/tai-khoan">Kho acc</a> / <strong>${esc(acc.code)}</strong>
          </div>

          <div class="detail-layout">
            <div>
              <div class="gallery-main" id="gallery-main">
                <img id="gallery-main-img" src="${esc(images[activeGalleryIdx])}" alt="${esc(acc.title)}" decoding="async" width="800" height="600" />
              </div>
              <div class="gallery-thumbs">
                ${images.map((img, i) => `
                  <button type="button" class="gallery-thumb ${i === activeGalleryIdx ? 'active' : ''}" data-thumb="${i}" aria-label="Xem ảnh ${i + 1}">
                    <img src="${esc(img)}" alt="Ảnh ${i + 1}" loading="lazy" decoding="async" />
                  </button>
                `).join('')}
              </div>

              <div class="panel-card mt-3">
                <h3>Mô tả chi tiết</h3>
                <p class="text-muted mt-2">${esc(acc.description || 'Chưa có mô tả bổ sung.')}</p>
                <div class="demo-note mt-3">
                  <strong>Cam kết bảo mật:</strong> ${esc(acc.credentials?.note || 'Hỗ trợ đổi thông tin bảo mật ngay sau khi nhận tài khoản.')}
                </div>
              </div>
            </div>

            <div class="panel-card">
              <div class="flex-between mb-2">
                <div class="flex-gap">
                  <span class="badge badge-primary">${esc(acc.code)}</span>
                  ${statusBadge(acc.status)}
                  ${acc.isConsigned ? `<span class="badge badge-reserved">Ký gửi</span>` : ''}
                  ${acc.vipLevel >= 6 ? `<span class="badge badge-vip">VIP ${acc.vipLevel}</span>` : ''}
                </div>
                <button class="icon-btn" type="button" id="detail-fav-btn" aria-label="${isFav ? 'Bỏ yêu thích' : 'Thêm yêu thích'}">${isFav ? '♥' : '♡'}</button>
              </div>

              <h1 style="font-size:1.45rem; line-height:1.3;">${esc(acc.title)}</h1>

              ${acc.isFlashSale ? `
                <div class="detail-flash-bar mt-2">
                  <span>🔥 <strong>Flash Sale</strong> — giảm ${salePct}%</span>
                  ${acc.flashSaleEndsAt ? `<strong class="tabular" id="detail-flash-cd">${formatCountdown(acc.flashSaleEndsAt)}</strong>` : ''}
                </div>
              ` : ''}

              <div class="mt-3" style="padding:14px 16px; background:var(--primary-soft); border-radius:14px;">
                <span class="tabular" style="font-size:1.6rem; font-weight:800; color:var(--primary);">${S.formatVND(effPrice)}</span>
                ${strikePrice > effPrice
                  ? `<span class="tabular" style="margin-left:10px; color:var(--text-light); text-decoration:line-through;">${S.formatVND(strikePrice)}</span>`
                  : ''}
                ${salePct > 0 ? `<span class="badge badge-danger" style="margin-left:8px;vertical-align:middle;">-${salePct}%</span>` : ''}
              </div>

              <div class="spec-table">
                <div class="spec-box"><small>Server</small><strong>${esc(acc.server)}</strong></div>
                <div class="spec-box"><small>Cấp độ khu vườn</small><strong>Level ${acc.level}</strong></div>
                <div class="spec-box"><small>Cấp VIP</small><strong>VIP ${acc.vipLevel}</strong></div>
                <div class="spec-box"><small>Trang phục hoa</small><strong>${acc.outfitCount} bộ</strong></div>
                <div class="spec-box"><small>Kim nguyên bảo</small><strong>${acc.gems.toLocaleString('vi-VN')} KNB</strong></div>
                <div class="spec-box"><small>Liên kết</small><strong>${esc(acc.bindType)}</strong></div>
              </div>
              <div class="spec-box mb-3">
                <small>Hoa hiếm nổi bật</small>
                <strong>${esc(acc.rareFlowers || 'Xem ảnh chụp màn hình')}</strong>
              </div>

              ${acc.status === 'AVAILABLE' ? `
                <div class="field mb-3">
                  <label for="detail-coupon">Mã giảm giá ${couponHints ? `(gợi ý: ${couponHints})` : ''}</label>
                  <div class="flex-gap" style="flex-wrap:nowrap;">
                    <input class="input" id="detail-coupon" placeholder="Nhập mã giảm giá" />
                    <button class="btn btn-outline" type="button" id="apply-coupon-btn">Áp dụng</button>
                  </div>
                  <div id="coupon-feedback" class="mt-1" style="font-size:0.82rem;"></div>
                </div>

                <button class="btn btn-primary btn-lg" type="button" style="width:100%;" id="buy-now-btn">
                  Mua ngay tự động • <span id="buy-final-price" class="tabular">${S.formatVND(effPrice)}</span>
                </button>
                <div class="flex-gap mt-2">
                  <button class="btn btn-outline" style="flex:1;" type="button" data-detail-cart="${esc(acc.id)}">${inCart ? '✓ Đã trong giỏ' : '🛒 Thêm vào giỏ'}</button>
                  <button class="btn btn-outline" style="flex:1;" type="button" data-detail-cmp="${esc(acc.id)}">${inCmp ? '✓ Đang so sánh' : '⇄ So sánh'}</button>
                </div>
                ${st.v2Ready ? `
                  <button class="btn btn-secondary mt-2" type="button" style="width:100%;" id="reserve-vietqr-btn">
                    🏦 Giữ chỗ VietQR trực tiếp (15 phút)
                  </button>
                ` : ''}
                <a href="#/nap-tien" class="btn btn-outline mt-2" style="width:100%;">
                  Số dư ví hiện tại: <span class="tabular">${st.user.id ? S.formatVND(st.user.balance) : 'Chưa đăng nhập'}</span> (+ Nạp thêm)
                </a>
                ${st.v2Ready && acc.allowOffer ? `
                  <div class="panel-card mt-3" style="padding:14px;background:var(--surface-tint);">
                    <strong style="font-size:0.9rem;">💬 Trả giá / Thương lượng</strong>
                    <form id="offer-form" class="mt-2" style="display:flex;flex-direction:column;gap:8px;">
                      <input type="number" class="input tabular" id="offer-price" min="${acc.minOfferPrice || 10000}" step="10000" placeholder="Giá đề xuất${acc.minOfferPrice ? ` (tối thiểu ${S.formatVND(acc.minOfferPrice)})` : ''}" required />
                      <input class="input" id="offer-msg" placeholder="Lời nhắn ngắn cho shop (tùy chọn)" />
                      <button type="submit" class="btn btn-sm btn-soft">Gửi đề xuất giá</button>
                    </form>
                  </div>
                ` : ''}
                <div id="detail-contact-actions"></div>
              ` : `
                <button class="btn btn-outline btn-lg" type="button" style="width:100%;" disabled>
                  ${acc.status === 'RESERVED' ? 'Acc đang được giữ chỗ' : 'Tài khoản đã bán'}
                </button>
                <a href="#/tai-khoan" class="btn btn-soft mt-2" style="width:100%;">Xem các acc khác còn hàng</a>
              `}
            </div>
          </div>

          ${related.length ? `
            <div class="section">
              <div class="section-head"><h2>Gợi ý acc tương tự</h2></div>
              <div class="acc-grid">${related.map(renderAccountCard).join('')}</div>
            </div>
          ` : ''}
        </div>
      </section>
    `;

    if (acc.isFlashSale && acc.flashSaleEndsAt) {
      detailFlashTimer = setInterval(() => {
        const cd = document.getElementById('detail-flash-cd');
        if (!cd) { stopDetailFlashTimer(); return; }
        const txt = formatCountdown(acc.flashSaleEndsAt);
        cd.textContent = txt;
        if (txt === 'Đã hết hạn') stopDetailFlashTimer();
      }, 1000);
    }

    document.getElementById('gallery-main').addEventListener('click', () => openLightbox(images[activeGalleryIdx]));
    const contactSlot = document.getElementById('detail-contact-actions');
    if (contactSlot && window.TGHVContact) {
      const ca = window.TGHVContact.renderAccountContactButtons(acc, copyText, showToast);
      contactSlot.innerHTML = ca.html;
      ca.bind(contactSlot);
    }
    appEl.querySelectorAll('[data-thumb]').forEach((el) => {
      el.addEventListener('click', () => {
        activeGalleryIdx = Number(el.getAttribute('data-thumb'));
        document.getElementById('gallery-main-img').src = images[activeGalleryIdx];
        appEl.querySelectorAll('[data-thumb]').forEach((t, idx) => t.classList.toggle('active', idx === activeGalleryIdx));
      });
    });
    document.getElementById('detail-fav-btn').addEventListener('click', (e) => {
      const added = S.toggleFavorite(acc.id);
      e.currentTarget.textContent = added ? '♥' : '♡';
      e.currentTarget.setAttribute('aria-label', added ? 'Bỏ yêu thích' : 'Thêm yêu thích');
      showToast(added ? 'Đã thêm vào yêu thích.' : 'Đã bỏ yêu thích.');
    });

    if (acc.status === 'AVAILABLE') {
      let appliedCode = '';
      const feedbackEl = document.getElementById('coupon-feedback');
      const finalPriceEl = document.getElementById('buy-final-price');

      appEl.querySelector('[data-detail-cart]')?.addEventListener('click', (e) => {
        const added = S.toggleCart(acc.id);
        e.currentTarget.textContent = added ? '✓ Đã trong giỏ' : '🛒 Thêm vào giỏ';
        showToast(added ? 'Đã thêm vào giỏ hàng.' : 'Đã bỏ khỏi giỏ hàng.', added ? 'success' : 'info');
      });
      appEl.querySelector('[data-detail-cmp]')?.addEventListener('click', (e) => {
        const res = S.toggleCompare(acc.id);
        if (!res.ok) return showToast(res.message, 'error');
        e.currentTarget.textContent = res.added ? '✓ Đang so sánh' : '⇄ So sánh';
        showToast(res.added ? 'Đã thêm vào bảng so sánh.' : 'Đã bỏ khỏi so sánh.');
      });

      document.getElementById('apply-coupon-btn').addEventListener('click', () => {
        const code = document.getElementById('detail-coupon').value.trim();
        const res = S.calcDiscount(effPrice, code);
        if (res.error) {
          appliedCode = '';
          feedbackEl.innerHTML = `<span style="color:var(--danger);">${esc(res.error)}</span>`;
          finalPriceEl.textContent = S.formatVND(effPrice);
        } else if (res.coupon) {
          appliedCode = res.coupon.code;
          feedbackEl.innerHTML = `<span style="color:var(--secondary);">✓ Đã áp dụng <strong>${esc(res.coupon.code)}</strong>: giảm ${S.formatVND(res.amount)}</span>`;
          finalPriceEl.textContent = S.formatVND(effPrice - res.amount);
        } else {
          appliedCode = '';
          feedbackEl.textContent = '';
          finalPriceEl.textContent = S.formatVND(effPrice);
        }
      });

      document.getElementById('reserve-vietqr-btn')?.addEventListener('click', async (e) => {
        if (!S.getState().user.id) { openAuthModal('login'); return showToast('Vui lòng đăng nhập để giữ chỗ VietQR.', 'error'); }
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = 'Đang tạo mã giữ chỗ...';
        const res = await S.reserveVietQR(acc.id, appliedCode, false);
        btn.disabled = false;
        btn.textContent = '🏦 Giữ chỗ VietQR trực tiếp (15 phút)';
        if (!res.ok) return showToast(res.message || 'Không thể giữ chỗ VietQR.', 'error');
        const payAmt = Number(res.amount || res.final_amount || effPrice);
        const ordCode = res.order_code || res.code || '';
        const memo = `TGHVORD ${ordCode}`;
        openModal(`
          <div class="modal-head">
            <h3>🏦 Giữ chỗ VietQR 15 phút</h3>
            <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
          </div>
          <div class="qr-card" style="box-shadow:none;padding:8px 0;">
            <div class="qr-frame"><img src="${buildVietQrUrl(payAmt, memo)}" alt="VietQR thanh toán đơn" width="200" height="200" /></div>
            <div class="memo-box" style="margin-top:8px;">
              <small class="text-muted">Nội dung chuyển khoản bắt buộc:</small>
              <div class="memo-code">${esc(memo)}</div>
              <button class="btn btn-sm btn-soft" type="button" id="copy-ord-memo">Sao chép nội dung CK</button>
            </div>
            <p class="text-muted mt-2" style="font-size:0.84rem;">Số tiền: <strong class="text-primary tabular">${S.formatVND(payAmt)}</strong>. Sau khi chuyển khoản, đơn sẽ tự mở khóa trong mục Hồ sơ.</p>
          </div>
        `);
        document.getElementById('copy-ord-memo')?.addEventListener('click', () => copyText(memo, 'Đã sao chép nội dung CK đơn hàng'));
      });

      document.getElementById('offer-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!S.getState().user.id) { openAuthModal('login'); return showToast('Vui lòng đăng nhập để trả giá.', 'error'); }
        const btn = e.target.querySelector('button[type="submit"]');
        btn.disabled = true;
        const priceVal = Number(document.getElementById('offer-price').value);
        const msgVal = document.getElementById('offer-msg').value.trim();
        const res = await S.submitOffer(acc.id, priceVal, msgVal);
        btn.disabled = false;
        if (!res.ok) return showToast(res.message || 'Không gửi được đề xuất giá.', 'error');
        showToast('Đã gửi đề xuất giá! Theo dõi phản hồi trong Hồ sơ → Trả giá.', 'success');
        e.target.reset();
      });

      document.getElementById('buy-now-btn').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        const origHtml = btn.innerHTML;
        btn.textContent = 'Đang xử lý giao dịch...';
        const res = await S.buyAccount(acc.id, appliedCode);
        btn.disabled = false;
        btn.innerHTML = origHtml;
        if (!res.ok) {
          showToast(res.message, 'error');
          if (res.code === 'NEED_LOGIN') openAuthModal('login');
          return;
        }
        showToast(res.message, 'success');
        if (res.order) showOrderSuccessModal(res.order);
        renderDetail(accId);
      });
    }
    bindCardActions(appEl);
  }

  function showOrderSuccessModal(order) {
    const cr = order.credentials || {};
    openModal(`
      <div class="modal-head">
        <h3>🎉 Giao dịch thành công!</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
      </div>
      <p class="text-muted" style="margin-top:0;">Mã đơn: <strong>${esc(order.id)}</strong> • Acc <strong>${esc(order.accountCode)}</strong></p>
      <div class="cred-box">
        ${renderCredRow('Tài khoản:', cr.username || '—', { rowKey: 'ok-user' })}
        ${renderCredRow('Mật khẩu:', cr.password || '—', { secret: true, rowKey: 'ok-pass' })}
        ${cr.email ? renderCredRow('Email kèm:', cr.email, { rowKey: 'ok-mail' }) : ''}
        ${cr.emailPassword && cr.emailPassword !== '—' ? renderCredRow('Pass Email:', cr.emailPassword, { secret: true, rowKey: 'ok-mpass' }) : ''}
      </div>
      <div class="demo-note mt-2">${esc(cr.note || 'Hãy đổi thông tin bảo mật ngay sau khi đăng nhập.')}</div>
      <div class="flex-gap mt-3">
        <a href="#/ho-so" class="btn btn-primary" data-close-modal>Xem trong Hồ sơ</a>
        <button class="btn btn-outline" type="button" data-close-modal>Đóng</button>
      </div>
    `);
    bindCredentialActions(modalBox);
  }

  // ---------- View 4: Top-up (VietQR Live Ready, targeted DOM updates) ----------
  function renderTopup() {
    const st = S.getState();
    const presets = [50000, 100000, 200000, 500000, 1000000, 2000000];
    const memo = st.user.id ? `TGHV ${st.user.id}` : 'Vui lòng đăng nhập để lấy mã nạp riêng';
    const qrUrl = buildVietQrUrl(selectedTopup, st.user.id ? memo : 'TGHV');

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          ${renderErrorBanner()}
          <div class="section-head">
            <div>
              <h2>Nạp tiền ví tự động (VietQR)</h2>
              <p>Số dư hiện tại: <strong class="text-primary tabular" id="topup-cur-balance">${S.formatVND(st.user.balance)}</strong></p>
            </div>
            ${st.user.id
              ? `<button class="btn btn-outline btn-sm" type="button" id="check-balance-btn">↻ Kiểm tra số dư ngay</button>`
              : `<button class="btn btn-primary btn-sm" type="button" id="topup-login-btn">Đăng nhập để lấy mã nạp</button>`}
          </div>

          <div class="two-col">
            <div class="panel-card">
              <h3>1. Chọn mệnh giá cần nạp</h3>
              <div class="amount-grid mt-2">
                ${presets.map((amt) => `
                  <button type="button" class="amount-chip ${selectedTopup === amt ? 'active' : ''}" data-amt="${amt}">
                    ${S.formatVND(amt)}
                  </button>
                `).join('')}
              </div>
              <div class="field mb-3">
                <label for="custom-topup">Hoặc nhập số tiền khác (tối thiểu 10.000đ)</label>
                <input type="number" class="input tabular" id="custom-topup" min="10000" step="10000" value="${selectedTopup}" />
              </div>

              <div class="topup-steps">
                <div class="topup-step"><strong>Bước 1</strong>Chọn số tiền muốn nạp</div>
                <div class="topup-step"><strong>Bước 2</strong>Quét QR hoặc copy đúng nội dung CK</div>
                <div class="topup-step"><strong>Bước 3</strong>Chờ 5–15 giây để ví tự cộng</div>
              </div>
            </div>

            <div class="qr-card">
              <h3 class="mb-2">2. Quét mã VietQR</h3>
              <div class="qr-frame">
                <img id="vietqr-img" src="${qrUrl}" alt="Mã VietQR nạp tiền" width="200" height="200" />
              </div>
              <div style="text-align:left; font-size:0.88rem; max-width:360px; margin:0 auto;">
                <div class="cred-row"><span>Ngân hàng:</span><strong>${esc(BANK_CONFIG.bankName)}</strong></div>
                <div class="cred-row"><span>Số tài khoản:</span><strong class="tabular">${esc(BANK_CONFIG.accountNo)}</strong></div>
                <div class="cred-row"><span>Chủ tài khoản:</span><strong>${esc(BANK_CONFIG.accountName)}</strong></div>
                <div class="cred-row"><span>Số tiền:</span><strong class="text-primary tabular" id="qr-amount-text">${S.formatVND(selectedTopup)}</strong></div>
              </div>
              <div class="memo-box" style="max-width:360px; margin:10px auto 0;">
                <small class="text-muted">Nội dung chuyển khoản bắt buộc (giữ nguyên):</small>
                <div class="memo-code">${esc(memo)}</div>
                ${st.user.id ? `<button class="btn btn-sm btn-soft" type="button" id="copy-memo-btn">Sao chép nội dung CK</button>` : ''}
              </div>
            </div>
          </div>

          <div class="panel-card mt-4">
            <h3 class="mb-2">Lịch sử biến động số dư gần đây</h3>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Mã GD</th><th>Loại</th><th>Số tiền</th><th>Nội dung</th><th>Thời gian</th></tr>
                </thead>
                <tbody>
                  ${st.transactions.length ? st.transactions.slice(0, 12).map((tx) => `
                    <tr>
                      <td><strong>${esc(tx.id)}</strong></td>
                      <td>${tx.type === 'DEPOSIT' ? '<span class="badge badge-available">Nạp tiền</span>' : tx.type === 'ADMIN_ADJUST' ? '<span class="badge badge-vip">Admin</span>' : '<span class="badge badge-primary">Mua acc</span>'}</td>
                      <td style="font-weight:700; color:${tx.amount >= 0 ? 'var(--secondary)' : 'var(--primary)'};">
                        ${tx.amount >= 0 ? '+' : ''}${S.formatVND(tx.amount)}
                      </td>
                      <td>${esc(tx.note)}</td>
                      <td class="text-muted">${esc(tx.createdAt)}</td>
                    </tr>
                  `).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Chưa có giao dịch nào.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    `;

    const updateTopupVisuals = () => {
      document.getElementById('qr-amount-text').textContent = S.formatVND(selectedTopup);
      document.getElementById('vietqr-img').src = buildVietQrUrl(selectedTopup, st.user.id ? memo : 'TGHV');
      appEl.querySelectorAll('[data-amt]').forEach((b) => {
        b.classList.toggle('active', Number(b.getAttribute('data-amt')) === selectedTopup);
      });
    };

    document.getElementById('topup-login-btn')?.addEventListener('click', () => openAuthModal('login'));
    document.getElementById('check-balance-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Đang kiểm tra...';
      const prev = S.getState().user.balance;
      await S.refresh();
      const now = S.getState().user.balance;
      if (now > prev) showToast(`Số dư ví vừa tăng +${S.formatVND(now - prev)}!`, 'success');
      else showToast('Đã cập nhật số dư mới nhất.');
      renderTopup();
    });
    appEl.querySelectorAll('[data-amt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedTopup = Number(btn.getAttribute('data-amt'));
        document.getElementById('custom-topup').value = selectedTopup;
        updateTopupVisuals();
      });
    });
    document.getElementById('custom-topup').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (val >= 10000) {
        selectedTopup = Math.round(val);
        updateTopupVisuals();
      }
    });
    document.getElementById('copy-memo-btn')?.addEventListener('click', () => copyText(memo, 'Đã sao chép nội dung CK'));

    startTopupPolling();
  }

  // ---------- View 5: Buyback & Consignment ----------
  function renderConsignment() {
    const st = S.getState();

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          ${renderErrorBanner()}
          <div class="section-head">
            <div>
              <h2>Thu mua &amp; Ký gửi acc Thế Giới Hoa Viên</h2>
              <p>Bán thẳng nhận tiền nhanh hoặc ký gửi đăng bán trực tiếp trên <strong>shopacctghv</strong></p>
            </div>
          </div>

          <div class="two-col">
            <div class="panel-card">
              <h3 class="mb-2">Gửi yêu cầu định giá / ký gửi</h3>
              <form id="consign-form">
                <div class="field mb-2">
                  <label for="cg-type">Hình thức giao dịch</label>
                  <select class="select" id="cg-type" name="type">
                    <option value="CONSIGN">Ký gửi (Shop đăng bán hộ — Phí hoa hồng 10%)</option>
                    <option value="SELL_TO_SHOP">Thu mua (Bán thẳng cho shop nhận tiền ngay)</option>
                  </select>
                </div>
                <div class="form-grid-2 mb-2">
                  <div class="field">
                    <label for="cg-server">Server</label>
                    <select class="select" id="cg-server" name="server">
                      ${SEED.servers.map((sv) => `<option value="${esc(sv)}">${esc(sv)}</option>`).join('')}
                    </select>
                  </div>
                  <div class="field">
                    <label for="cg-bind">Tình trạng liên kết</label>
                    <select class="select" id="cg-bind" name="bindType">
                      <option value="Trắng thông tin">Trắng thông tin</option>
                      <option value="Full Gmail phụ">Full Gmail phụ</option>
                      <option value="Facebook clone">Facebook clone giao full</option>
                    </select>
                  </div>
                </div>
                <div class="form-grid-2 mb-2">
                  <div class="field">
                    <label for="cg-level">Cấp độ khu vườn</label>
                    <input type="number" class="input" id="cg-level" name="level" min="1" value="50" required />
                  </div>
                  <div class="field">
                    <label for="cg-vip">Cấp VIP</label>
                    <input type="number" class="input" id="cg-vip" name="vipLevel" min="0" value="5" required />
                  </div>
                </div>
                <div class="form-grid-2 mb-2">
                  <div class="field">
                    <label for="cg-outfit">Số bộ trang phục hoa</label>
                    <input type="number" class="input" id="cg-outfit" name="outfitCount" min="0" value="12" required />
                  </div>
                  <div class="field">
                    <label for="cg-price">Giá mong muốn (VNĐ)</label>
                    <input type="number" class="input tabular" id="cg-price" name="expectedPrice" min="50000" step="10000" value="500000" required />
                  </div>
                </div>
                <div class="field mb-2">
                  <label for="cg-zalo">Số điện thoại / Zalo liên hệ</label>
                  <input class="input" id="cg-zalo" name="contactZalo" placeholder="VD: 0912 345 678" required />
                </div>
                <div class="field mb-2">
                  <label for="cg-images">Ảnh chụp màn hình acc (tối đa 4 ảnh, tự nén nhẹ)</label>
                  <input type="file" class="input" id="cg-images" accept="image/*" multiple style="padding:7px 10px;" />
                  <div class="upload-previews" id="cg-previews"></div>
                </div>
                <div class="field mb-3">
                  <label for="cg-desc">Mô tả nổi bật (hoa hiếm, trang phục, KNB còn lại...)</label>
                  <textarea class="textarea" id="cg-desc" name="description" placeholder="VD: Có set Sen Vàng, còn 6.000 KNB, thẻ tháng còn 18 ngày..." required></textarea>
                </div>
                <button type="submit" class="btn btn-secondary btn-lg" style="width:100%;">Gửi phiếu Thu mua / Ký gửi</button>
              </form>
            </div>

            <div>
              <div class="panel-card mb-3">
                <h3>Quy định nhanh</h3>
                <ul class="text-muted" style="padding-left:18px; margin:12px 0 0; font-size:0.9rem; line-height:1.75;">
                  <li>Chỉ nhận acc <strong>trắng thông tin</strong> hoặc <strong>giao full mail phụ/clone sạch</strong>.</li>
                  <li><strong>Thu mua:</strong> Shop thẩm định và chuyển khoản nhanh trong ngày sau khi đổi bảo mật xong.</li>
                  <li><strong>Ký gửi:</strong> Miễn phí đăng bán. Khi acc bán thành công, shop thu <strong>10% hoa hồng</strong> và chuyển phần còn lại cho bạn.</li>
                </ul>
              </div>

              <div class="panel-card">
                <h3 class="mb-2">Phiếu của bạn (${st.consignments.length})</h3>
                <div style="display:flex; flex-direction:column; gap:10px;">
                  ${st.consignments.length ? st.consignments.map((c) => `
                    <div style="border:1px solid var(--border); border-radius:12px; padding:12px 14px; background:var(--surface-tint);">
                      <div class="flex-between">
                        <strong>${esc(c.code || c.id)} • ${c.type === 'CONSIGN' ? 'Ký gửi' : 'Thu mua'}</strong>
                        ${statusBadge(c.status)}
                      </div>
                      <div class="text-muted mt-1" style="font-size:0.84rem;">
                        ${esc(c.server)} • Lv.${c.level} • VIP ${c.vipLevel} • ${c.outfitCount} bộ • <strong class="tabular">${S.formatVND(c.expectedPrice)}</strong>
                      </div>
                      ${Array.isArray(c.images) && c.images.length ? `
                        <div class="consign-thumbs mt-1">
                          ${c.images.map((src, i) => `<img src="${esc(src)}" alt="Ảnh acc ${i + 1}" data-zoom-src="${esc(src)}" />`).join('')}
                        </div>
                      ` : ''}
                      <div class="mt-1" style="font-size:0.82rem; color:var(--text-muted);">
                        Ghi chú admin: ${esc(c.adminNote || 'Đang chờ xử lý')}
                      </div>
                    </div>
                  `).join('') : `<p class="text-muted" style="margin:0;font-size:0.88rem;">${st.user.id ? 'Bạn chưa gửi phiếu nào.' : 'Đăng nhập để theo dõi lịch sử phiếu của bạn.'}</p>`}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    // Multi-image upload with client-side compression (max 800px, JPEG 0.72)
    let uploadedImages = [];
    const previewEl = document.getElementById('cg-previews');
    const fileInput = document.getElementById('cg-images');

    function compressImage(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Không đọc được ảnh'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('File ảnh không hợp lệ'));
          img.onload = () => {
            const maxW = 800;
            const scale = img.width > maxW ? maxW / img.width : 1;
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.72));
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    function renderPreviews() {
      previewEl.innerHTML = uploadedImages.map((src, idx) => `
        <div class="upload-thumb">
          <img src="${esc(src)}" alt="Preview ${idx + 1}" />
          <button type="button" class="upload-remove" data-rm-img="${idx}" aria-label="Xóa ảnh">✕</button>
        </div>
      `).join('');
      previewEl.querySelectorAll('[data-rm-img]').forEach((b) => {
        b.addEventListener('click', () => {
          uploadedImages.splice(Number(b.getAttribute('data-rm-img')), 1);
          renderPreviews();
        });
      });
    }

    fileInput.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      const remain = Math.max(0, 4 - uploadedImages.length);
      if (!remain) {
        showToast('Chỉ được tải lên tối đa 4 ảnh.', 'error');
        fileInput.value = '';
        return;
      }
      for (const f of files.slice(0, remain)) {
        try {
          const dataUrl = await compressImage(f);
          uploadedImages.push(dataUrl);
        } catch (err) {
          showToast(err.message || 'Lỗi xử lý ảnh', 'error');
        }
      }
      fileInput.value = '';
      renderPreviews();
    });

    appEl.querySelectorAll('[data-zoom-src]').forEach((img) => {
      img.addEventListener('click', () => openLightbox(img.getAttribute('data-zoom-src')));
    });

    document.getElementById('consign-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      const origText = btn.textContent;
      btn.textContent = 'Đang gửi phiếu...';
      const fd = new FormData(e.target);
      const payload = Object.fromEntries(fd.entries());
      payload.images = uploadedImages;
      const res = await S.addConsignment(payload);
      btn.disabled = false;
      btn.textContent = origText;
      if (!res.ok) return showToast(res.message, 'error');
      showToast(`Đã gửi phiếu ${res.id} thành công!`, 'success');
      uploadedImages = [];
      e.target.reset();
      renderConsignment();
    });
  }

  // ---------- View 6: Profile & Orders ----------
  function renderProfile() {
    const st = S.getState();
    const favAccounts = st.accounts.filter((a) => st.favorites.includes(a.id));

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          ${renderErrorBanner()}
          <div class="panel-card mb-3 flex-between">
            <div>
              <h2>${esc(st.user.name)} ${st.user.role === 'ADMIN' ? '<span class="badge badge-vip">ADMIN</span>' : ''}</h2>
              <p class="text-muted" style="margin:4px 0 0;">${st.user.email ? esc(st.user.email) : 'Bạn chưa đăng nhập tài khoản'}</p>
            </div>
            <div class="flex-gap">
              ${st.user.id ? `
                <div style="text-align:right;">
                  <small class="text-muted" style="display:block;">Số dư ví</small>
                  <strong class="tabular" style="font-size:1.3rem; color:var(--primary);">${S.formatVND(st.user.balance)}</strong>
                </div>
                <a href="#/nap-tien" class="btn btn-primary">+ Nạp tiền</a>
                <button class="btn btn-outline" type="button" id="logout-btn">Đăng xuất</button>
              ` : `
                <button class="btn btn-primary" type="button" id="login-open-btn">Đăng nhập / Đăng ký</button>
              `}
            </div>
          </div>

          <div class="tabs">
            <button class="tab-btn ${profileTab === 'orders' ? 'active' : ''}" type="button" data-ptab="orders">Đơn hàng đã mua (${st.orders.length})</button>
            <button class="tab-btn ${profileTab === 'favorites' ? 'active' : ''}" type="button" data-ptab="favorites">Yêu thích (${favAccounts.length})</button>
            <button class="tab-btn ${profileTab === 'tx' ? 'active' : ''}" type="button" data-ptab="tx">Lịch sử ví (${st.transactions.length})</button>
            ${st.v2Ready ? `
              <button class="tab-btn ${profileTab === 'vouchers' ? 'active' : ''}" type="button" data-ptab="vouchers">Ví Voucher (${(st.userVouchers || []).length})</button>
              <button class="tab-btn ${profileTab === 'rewards' ? 'active' : ''}" type="button" data-ptab="rewards">Hoa Xu &amp; Lượt quay</button>
              <button class="tab-btn ${profileTab === 'offers' ? 'active' : ''}" type="button" data-ptab="offers">Trả giá (${(st.userOffers || []).length})</button>
              <button class="tab-btn ${profileTab === 'tickets' ? 'active' : ''}" type="button" data-ptab="tickets">Hỗ trợ / Bảo hành (${(st.userTickets || []).length})</button>
            ` : ''}
          </div>

          <div id="profile-tab-content">
            ${profileTab === 'orders' ? (
              st.orders.length ? st.orders.map((o, idx) => {
                const cr = o.credentials || {};
                return `
                  <div class="panel-card mb-2">
                    <div class="flex-between">
                      <div>
                        <strong>${esc(o.id)} — ${esc(o.accountCode)}</strong>
                        <div class="text-muted" style="font-size:0.86rem;">${esc(o.accountTitle)} • ${esc(o.createdAt)}</div>
                      </div>
                      <div style="text-align:right;">
                        <span class="badge badge-available">Đã thanh toán</span>
                        <div class="tabular" style="font-weight:800; color:var(--primary); margin-top:4px;">${S.formatVND(o.finalAmount)}</div>
                      </div>
                    </div>
                    <div class="cred-box">
                      ${renderCredRow('Tài khoản game:', cr.username || '—', { rowKey: `ord-u-${idx}` })}
                      ${renderCredRow('Mật khẩu:', cr.password || '—', { secret: true, rowKey: `ord-p-${idx}` })}
                      ${cr.email ? renderCredRow('Email kèm:', cr.email, { rowKey: `ord-m-${idx}` }) : ''}
                      ${cr.emailPassword && cr.emailPassword !== '—' ? renderCredRow('Pass Email:', cr.emailPassword, { secret: true, rowKey: `ord-mp-${idx}` }) : ''}
                    </div>
                    ${cr.note ? `<div class="demo-note mt-2">${esc(cr.note)}</div>` : ''}
                    ${st.v2Ready && o.dbId ? `
                      <div class="flex-gap mt-2">
                        <button type="button" class="btn btn-sm btn-soft" data-review-ord="${esc(o.dbId)}" data-review-code="${esc(o.id)}">★ Gửi đánh giá xác thực</button>
                        <button type="button" class="btn btn-sm btn-outline" data-ticket-ord="${esc(o.dbId)}" data-ticket-code="${esc(o.id)}">🛡 Báo lỗi / Bảo hành</button>
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('') : `
                <div class="empty-state">
                  <div class="emoji">🛍️</div>
                  <h3>Bạn chưa mua tài khoản nào</h3>
                  <p>Khám phá kho acc và chọn cho mình một khu vườn thật xinh nhé!</p>
                  <a href="#/tai-khoan" class="btn btn-primary mt-2">Xem kho acc</a>
                </div>
              `
            ) : profileTab === 'favorites' ? (
              favAccounts.length ? `<div class="acc-grid">${favAccounts.map(renderAccountCard).join('')}</div>` : `
                <div class="empty-state">
                  <div class="emoji">💗</div>
                  <h3>Chưa có acc yêu thích</h3>
                </div>
              `
            ) : profileTab === 'vouchers' ? (
              (st.userVouchers || []).length ? `
                <div class="panel-card">
                  <div class="table-wrap">
                    <table>
                      <thead><tr><th>Mã</th><th>Trạng thái</th><th>Hạn sử dụng</th><th>Thao tác</th></tr></thead>
                      <tbody>
                        ${st.userVouchers.map((v) => `
                          <tr>
                            <td><strong>${esc(v.code)}</strong></td>
                            <td>${v.is_used ? '<span class="badge badge-sold">Đã dùng</span>' : '<span class="badge badge-available">Còn hiệu lực</span>'}</td>
                            <td class="text-muted">${v.expires_at ? new Date(v.expires_at).toLocaleDateString('vi-VN') : '—'}</td>
                            <td>${!v.is_used ? `<button type="button" class="btn btn-sm btn-soft" data-copy="${esc(v.code)}">Copy mã</button>` : '—'}</td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </div>
                </div>
              ` : `<div class="empty-state"><div class="emoji">🎟️</div><h3>Bạn chưa có voucher cá nhân</h3><p>Tham gia Điểm danh hoặc Vòng quay để săn mã giảm giá nhé!</p></div>`
            ) : profileTab === 'rewards' ? `
              <div class="stats-grid mb-3">
                <div class="stat-card"><div class="stat-icon gold">🌸</div><div><div class="val tabular">${st.user.rewardPoints || 0}</div><div class="lbl">Hoa Xu hiện có</div></div></div>
                <div class="stat-card"><div class="stat-icon rose">🎟️</div><div><div class="val tabular">${st.user.spinTickets || 0}</div><div class="lbl">Vé quay may mắn</div></div></div>
                <div class="stat-card"><div class="stat-icon sage">🔥</div><div><div class="val tabular">${st.user.checkinStreak || 0} ngày</div><div class="lbl">Chuỗi điểm danh</div></div></div>
              </div>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Nội dung</th><th>Biến động</th><th>Thời gian</th></tr></thead>
                  <tbody>
                    ${(st.rewardTx || []).length ? st.rewardTx.map((r) => `
                      <tr>
                        <td>${esc(r.note || r.source || 'Hoa Xu')}</td>
                        <td class="tabular" style="font-weight:700;color:${r.amount >= 0 ? 'var(--secondary)' : 'var(--primary)'};">${r.amount >= 0 ? '+' : ''}${r.amount}</td>
                        <td class="text-muted">${r.created_at ? new Date(r.created_at).toLocaleString('vi-VN') : ''}</td>
                      </tr>
                    `).join('') : `<tr><td colspan="3" class="text-muted" style="text-align:center;">Chưa có lịch sử Hoa Xu.</td></tr>`}
                  </tbody>
                </table>
              </div>
            ` : profileTab === 'offers' ? `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Acc</th><th>Giá đề xuất</th><th>Lời nhắn</th><th>Trạng thái</th><th>Phản hồi Admin</th></tr></thead>
                  <tbody>
                    ${(st.userOffers || []).length ? st.userOffers.map((of) => `
                      <tr>
                        <td><strong>${esc(of.accounts?.code || of.account_id)}</strong></td>
                        <td class="tabular"><strong>${S.formatVND(of.offered_price)}</strong></td>
                        <td>${esc(of.message || '—')}</td>
                        <td>${statusBadge(of.status)}</td>
                        <td class="text-muted">${esc(of.admin_note || '—')}</td>
                      </tr>
                    `).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Bạn chưa gửi đề xuất trả giá nào.</td></tr>`}
                  </tbody>
                </table>
              </div>
            ` : profileTab === 'tickets' ? `
              <div class="panel-card mb-3">
                <h3 class="mb-2">Gửi yêu cầu hỗ trợ / bảo hành</h3>
                <form id="profile-ticket-form" style="display:flex;flex-direction:column;gap:10px;">
                  <div class="form-grid-2">
                    <div class="field">
                      <label for="tk-order">Đơn hàng liên quan (tùy chọn)</label>
                      <select class="select" id="tk-order" name="orderRef">
                        <option value="">Không gắn đơn cụ thể</option>
                        ${st.orders.map((o) => `<option value="${esc(o.dbId || '')}|${esc(o.id)}">${esc(o.id)} — ${esc(o.accountCode)}</option>`).join('')}
                      </select>
                    </div>
                    <div class="field">
                      <label for="tk-subject">Tiêu đề</label>
                      <input class="input" id="tk-subject" name="subject" placeholder="VD: Hỗ trợ đổi mật khẩu / Khiếu nại sai mô tả" required />
                    </div>
                  </div>
                  <div class="field">
                    <label for="tk-msg">Nội dung chi tiết</label>
                    <textarea class="textarea" id="tk-msg" name="message" placeholder="Mô tả vấn đề bạn gặp phải..." required></textarea>
                  </div>
                  <button type="submit" class="btn btn-primary" style="align-self:flex-start;">Gửi yêu cầu hỗ trợ</button>
                </form>
              </div>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Đơn</th><th>Tiêu đề</th><th>Trạng thái</th><th>Phản hồi Admin</th><th>Ngày tạo</th></tr></thead>
                  <tbody>
                    ${(st.userTickets || []).length ? st.userTickets.map((t) => `
                      <tr>
                        <td><strong>${esc(t.order_code || '—')}</strong></td>
                        <td>${esc(t.subject)}</td>
                        <td><span class="badge ${t.status === 'RESOLVED' || t.status === 'CLOSED' ? 'badge-available' : 'badge-reserved'}">${esc(t.status)}</span></td>
                        <td class="text-muted">${esc(t.admin_reply || 'Chờ phản hồi')}</td>
                        <td class="text-muted">${t.created_at ? new Date(t.created_at).toLocaleString('vi-VN') : ''}</td>
                      </tr>
                    `).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Bạn chưa có ticket hỗ trợ nào.</td></tr>`}
                  </tbody>
                </table>
              </div>
            ` : `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Mã GD</th><th>Loại</th><th>Số tiền</th><th>Nội dung</th><th>Thời gian</th></tr></thead>
                  <tbody>
                    ${st.transactions.length ? st.transactions.map((tx) => `
                      <tr>
                        <td><strong>${esc(tx.id)}</strong></td>
                        <td>${tx.type === 'DEPOSIT' ? 'Nạp tiền' : tx.type === 'ADMIN_ADJUST' ? 'Admin' : 'Mua acc'}</td>
                        <td style="font-weight:700; color:${tx.amount >= 0 ? 'var(--secondary)' : 'var(--primary)'};">
                          ${tx.amount >= 0 ? '+' : ''}${S.formatVND(tx.amount)}
                        </td>
                        <td>${esc(tx.note)}</td>
                        <td class="text-muted">${esc(tx.createdAt)}</td>
                      </tr>
                    `).join('') : `<tr><td colspan="5" class="text-muted" style="text-align:center;">Chưa có giao dịch ví.</td></tr>`}
                  </tbody>
                </table>
              </div>
            `}
          </div>
        </div>
      </section>
    `;

    document.getElementById('login-open-btn')?.addEventListener('click', () => openAuthModal('login'));
    document.getElementById('logout-btn')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Đang đăng xuất...';
      await S.signOut();
      showToast('Đã đăng xuất. Đang làm mới trang...');
      setTimeout(() => window.location.reload(), 200);
    });
    appEl.querySelectorAll('[data-ptab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        profileTab = btn.getAttribute('data-ptab');
        renderProfile();
      });
    });
    appEl.querySelectorAll('[data-review-ord]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ordId = btn.getAttribute('data-review-ord');
        const ordCode = btn.getAttribute('data-review-code');
        openModal(`
          <div class="modal-head">
            <h3>Đánh giá đơn ${esc(ordCode)}</h3>
            <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
          </div>
          <form id="review-form">
            <div class="field mb-2">
              <label for="rv-rating">Số sao</label>
              <select class="select" id="rv-rating" name="rating">
                <option value="5">★★★★★ (5/5 — Rất hài lòng)</option>
                <option value="4">★★★★ (4/5 — Tốt)</option>
                <option value="3">★★★ (3/5 — Bình thường)</option>
                <option value="2">★★ (2/5 — Chưa ưng lắm)</option>
                <option value="1">★ (1/5 — Cần cải thiện)</option>
              </select>
            </div>
            <div class="field mb-3">
              <label for="rv-content">Nhận xét thực tế của bạn</label>
              <textarea class="textarea" id="rv-content" name="content" placeholder="Acc đúng mô tả, giao nhanh..." required></textarea>
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Gửi đánh giá</button>
          </form>
        `);
        document.getElementById('review-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const sbBtn = e.target.querySelector('button[type="submit"]');
          sbBtn.disabled = true;
          const fd = new FormData(e.target);
          const res = await S.submitReview({ orderId: ordId, rating: fd.get('rating'), content: fd.get('content') });
          sbBtn.disabled = false;
          if (!res.ok) return showToast(res.message || 'Không gửi được đánh giá.', 'error');
          closeModal();
          showToast('Cảm ơn bạn đã gửi đánh giá xác thực!', 'success');
        });
      });
    });
    appEl.querySelectorAll('[data-ticket-ord]').forEach((btn) => {
      btn.addEventListener('click', () => {
        profileTab = 'tickets';
        renderProfile();
        const sel = document.getElementById('tk-order');
        if (sel) sel.value = `${btn.getAttribute('data-ticket-ord')}|${btn.getAttribute('data-ticket-code')}`;
      });
    });
    document.getElementById('profile-ticket-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!S.getState().user.id) { openAuthModal('login'); return; }
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      const fd = new FormData(e.target);
      const [orderId, orderCode] = String(fd.get('orderRef') || '').split('|');
      const res = await S.submitSupportTicket({
        orderId: orderId || null,
        orderCode: orderCode || '',
        subject: fd.get('subject'),
        message: fd.get('message')
      });
      btn.disabled = false;
      if (!res.ok) return showToast(res.message || 'Không gửi được ticket.', 'error');
      showToast('Đã gửi yêu cầu hỗ trợ!', 'success');
      renderProfile();
    });
    bindCredentialActions(appEl);
    bindCardActions(appEl);
  }

  // ---------- View 7: Admin Panel ----------
  function renderAdmin() {
    const st = S.getState();
    if (!st.user.id || st.user.role !== 'ADMIN') {
      appEl.innerHTML = `
        <section class="section">
          <div class="container" style="max-width:600px;">
            <div class="empty-state">
              <div class="emoji">🔐</div>
              <h3>Khu vực dành riêng cho Quản trị viên (ADMIN)</h3>
              <p>${st.user.id ? 'Tài khoản hiện tại của bạn chưa có quyền ADMIN.' : 'Vui lòng đăng nhập bằng tài khoản ADMIN để quản lý shop.'}</p>
              ${!st.user.id ? `<button class="btn btn-primary mt-2" type="button" id="admin-login-btn">Đăng nhập Admin</button>` : `<a href="#/" class="btn btn-outline mt-2">Về trang chủ</a>`}
            </div>
          </div>
        </section>
      `;
      document.getElementById('admin-login-btn')?.addEventListener('click', () => openAuthModal('login'));
      return;
    }

    if (adminTab === 'users' && !st.adminUsersLoaded) {
      S.fetchAdminUsers().then((res) => {
        if (!res.ok) showToast(res.message, 'error');
        if (getCurrentRoute().path === '/admin' && adminTab === 'users') renderAdmin();
      });
    }

    const allOrders = st.adminOrders || [];
    const allConsigns = st.adminConsignments || [];
    const revenue = allOrders.reduce((s, o) => s + o.finalAmount, 0);
    const available = st.accounts.filter((a) => a.status === 'AVAILABLE').length;
    const pendingConsign = allConsigns.filter((c) => c.status === 'PENDING').length;

    const filteredAccounts = st.accounts.filter((a) => {
      if (adminFilter.status && a.status !== adminFilter.status) return false;
      if (adminFilter.q) {
        const q = adminFilter.q.toLowerCase();
        if (![a.code, a.title, a.server].some((v) => String(v).toLowerCase().includes(q))) return false;
      }
      return true;
    });

    const filteredOrders = allOrders.filter((o) => {
      if (!adminFilter.orderQ) return true;
      const q = adminFilter.orderQ.toLowerCase();
      return [o.id, o.accountCode, o.accountTitle].some((v) => String(v).toLowerCase().includes(q));
    });

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          ${renderErrorBanner()}
          <div class="section-head">
            <div>
              <h2>Quản trị shopacctghv (Admin)</h2>
              <p>Thêm/sửa acc, duyệt Thu mua &amp; Ký gửi, cộng/trừ tiền ví thành viên</p>
            </div>
            <button class="btn btn-primary" type="button" id="admin-add-acc-btn">+ Đăng acc mới</button>
          </div>

          <div class="stats-grid mb-3">
            <div class="stat-card">
              <div class="stat-icon gold">💰</div>
              <div><div class="val">${S.formatVND(revenue)}</div><div class="lbl">Doanh thu (đơn đã ghi nhận)</div></div>
            </div>
            <div class="stat-card">
              <div class="stat-icon sage">📦</div>
              <div><div class="val">${available} / ${st.accounts.length}</div><div class="lbl">Acc còn hàng / Tổng</div></div>
            </div>
            <div class="stat-card">
              <div class="stat-icon rose">🧾</div>
              <div><div class="val">${allOrders.length}</div><div class="lbl">Đơn hàng</div></div>
            </div>
            <div class="stat-card">
              <div class="stat-icon gold">📩</div>
              <div><div class="val">${pendingConsign}</div><div class="lbl">Phiếu ký gửi chờ duyệt</div></div>
            </div>
          </div>

          <div class="tabs">
            <button class="tab-btn ${adminTab === 'accounts' ? 'active' : ''}" type="button" data-atab="accounts">Kho acc (${st.accounts.length})</button>
            <button class="tab-btn ${adminTab === 'consignments' ? 'active' : ''}" type="button" data-atab="consignments">Thu mua / Ký gửi (${allConsigns.length})</button>
            <button class="tab-btn ${adminTab === 'orders' ? 'active' : ''}" type="button" data-atab="orders">Đơn hàng (${allOrders.length})</button>
            <button class="tab-btn ${adminTab === 'users' ? 'active' : ''}" type="button" data-atab="users">Người dùng &amp; Ví (${st.adminUsers.length})</button>
            <button class="tab-btn ${adminTab === 'requests' ? 'active' : ''}" type="button" data-atab="requests">Yêu cầu V2</button>
            <button class="tab-btn ${adminTab === 'v2catalog' ? 'active' : ''}" type="button" data-atab="v2catalog">Túi mù &amp; Vòng quay</button>
            <button class="tab-btn ${adminTab === 'settings' ? 'active' : ''}" type="button" data-atab="settings">Cấu hình &amp; Liên hệ</button>
          </div>

          <div id="admin-extra-container"></div>

          ${adminTab === 'accounts' ? `
            <div class="admin-toolbar">
              <input class="input" id="admin-acc-q" placeholder="Tìm mã acc, tiêu đề, server..." value="${esc(adminFilter.q)}" />
              <select class="select" id="admin-acc-status">
                <option value="">Tất cả trạng thái</option>
                <option value="AVAILABLE" ${adminFilter.status === 'AVAILABLE' ? 'selected' : ''}>Còn hàng</option>
                <option value="RESERVED" ${adminFilter.status === 'RESERVED' ? 'selected' : ''}>Đang giữ chỗ</option>
                <option value="SOLD" ${adminFilter.status === 'SOLD' ? 'selected' : ''}>Đã bán</option>
                <option value="HIDDEN" ${adminFilter.status === 'HIDDEN' ? 'selected' : ''}>Đang ẩn</option>
              </select>
            </div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Mã</th><th>Tiêu đề</th><th>Server</th><th>VIP</th><th>Giá bán</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                <tbody>
                  ${filteredAccounts.length ? filteredAccounts.map((a) => `
                    <tr>
                      <td><strong>${esc(a.code)}</strong></td>
                      <td style="max-width:260px;">${esc(a.title)}</td>
                      <td>${esc(a.server.split(' - ')[0])}</td>
                      <td>VIP ${a.vipLevel}</td>
                      <td><strong>${S.formatVND(a.price)}</strong></td>
                      <td>${statusBadge(a.status)}</td>
                      <td>
                        <div class="flex-gap" style="gap:6px;">
                          <button class="btn btn-sm btn-outline" type="button" data-edit-acc="${esc(a.id)}">Sửa</button>
                          <button class="btn btn-sm btn-danger" type="button" data-del-acc="${esc(a.id)}" data-del-code="${esc(a.code)}">Xóa</button>
                        </div>
                      </td>
                    </tr>
                  `).join('') : `<tr><td colspan="7" class="text-muted" style="text-align:center;">Không có tài khoản nào khớp bộ lọc.</td></tr>`}
                </tbody>
              </table>
            </div>
          ` : adminTab === 'consignments' ? `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Mã</th><th>Loại</th><th>Thông số</th><th>Ảnh</th><th>Giá mong muốn</th><th>Zalo</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                <tbody>
                  ${allConsigns.length ? allConsigns.map((c) => `
                    <tr>
                      <td><strong>${esc(c.code || c.id)}</strong></td>
                      <td>${c.type === 'CONSIGN' ? 'Ký gửi (10%)' : c.type === 'TRADE_IN' ? 'Thu cũ đổi mới' : 'Thu mua'}</td>
                      <td>${esc(c.server)} • Lv.${c.level} • VIP ${c.vipLevel}</td>
                      <td>
                        ${Array.isArray(c.images) && c.images.length
                          ? `<div class="consign-thumbs">${c.images.map((src, i) => `<img src="${esc(src)}" alt="Ảnh ${i + 1}" data-zoom-src="${esc(src)}" />`).join('')}</div>`
                          : '<span class="text-muted">—</span>'}
                      </td>
                      <td><strong>${S.formatVND(c.expectedPrice)}</strong></td>
                      <td>${esc(c.contactZalo)}</td>
                      <td>${statusBadge(c.status)}</td>
                      <td>
                        <div class="flex-gap" style="gap:6px;">
                          ${c.status !== 'PUBLISHED' ? `<button class="btn btn-sm btn-secondary" type="button" data-pub-consign="${esc(c.id)}">Tạo bài đăng</button>` : ''}
                          ${c.status === 'PENDING' ? `<button class="btn btn-sm btn-danger" type="button" data-rej-consign="${esc(c.id)}" data-rej-code="${esc(c.code || c.id)}">Từ chối</button>` : ''}
                        </div>
                      </td>
                    </tr>
                  `).join('') : `<tr><td colspan="8" class="text-muted" style="text-align:center;">Chưa có phiếu thu mua / ký gửi nào.</td></tr>`}
                </tbody>
              </table>
            </div>
          ` : adminTab === 'users' ? `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Email</th><th>Tên</th><th>Quyền</th><th>Số dư ví</th><th>Thao tác</th></tr></thead>
                <tbody>
                  ${st.adminUsers.length ? st.adminUsers.map((u) => `
                    <tr>
                      <td><strong>${esc(u.email)}</strong></td>
                      <td>${esc(u.full_name || '—')}</td>
                      <td>${u.role === 'ADMIN' ? '<span class="badge badge-vip">ADMIN</span>' : '<span class="badge badge-sold">USER</span>'}</td>
                      <td><strong class="text-primary">${S.formatVND(u.balance)}</strong></td>
                      <td>
                        <div class="flex-gap" style="gap:6px;">
                          <button class="btn btn-sm btn-secondary" type="button" data-adj-user="${esc(u.id)}" data-adj-email="${esc(u.email)}" data-adj-bal="${u.balance}">+ / - Tiền</button>
                          ${u.id !== st.user.id ? `<button class="btn btn-sm btn-outline" type="button" data-role-user="${esc(u.id)}" data-role-email="${esc(u.email)}" data-next-role="${u.role === 'ADMIN' ? 'USER' : 'ADMIN'}">${u.role === 'ADMIN' ? 'Hạ USER' : 'Đặt ADMIN'}</button>` : ''}
                        </div>
                      </td>
                    </tr>
                  `).join('') : `<tr><td colspan="5" style="text-align:center;" class="text-muted">${st.adminUsersLoaded ? 'Chưa có người dùng.' : 'Đang tải danh sách người dùng...'}</td></tr>`}
                </tbody>
              </table>
            </div>
          ` : (adminTab === 'settings' || adminTab === 'requests' || adminTab === 'v2catalog') ? `` : `
            <div class="admin-toolbar">
              <input class="input" id="admin-ord-q" placeholder="Tìm mã đơn, mã acc..." value="${esc(adminFilter.orderQ)}" />
            </div>
            ${filteredOrders.length ? `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Mã đơn</th><th>Acc</th><th>Giảm giá</th><th>Thực thu</th><th>Phương thức</th><th>Thời gian</th></tr></thead>
                  <tbody>
                    ${filteredOrders.map((o) => `
                      <tr>
                        <td><strong>${esc(o.id)}</strong></td>
                        <td>${esc(o.accountCode)}</td>
                        <td>${S.formatVND(o.discountAmount)}</td>
                        <td><strong class="text-primary">${S.formatVND(o.finalAmount)}</strong></td>
                        <td>${esc(o.paymentMethod)}</td>
                        <td class="text-muted">${esc(o.createdAt)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : `<div class="empty-state"><div class="emoji">📋</div><h3>Chưa có đơn hàng phù hợp</h3></div>`}
          `}
        </div>
      </section>
    `;

    appEl.querySelectorAll('[data-zoom-src]').forEach((img) => {
      img.addEventListener('click', () => openLightbox(img.getAttribute('data-zoom-src')));
    });

    appEl.querySelectorAll('[data-atab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        adminTab = btn.getAttribute('data-atab');
        renderAdmin();
      });
    });

    if (adminTab === 'settings' && window.TGHVAdminExtras) {
      window.TGHVAdminExtras.renderContactSettingsTab({
        container: document.getElementById('admin-extra-container'),
        S, showToast, rerender: renderAdmin
      });
    } else if (adminTab === 'requests' && window.TGHVAdminExtras) {
      window.TGHVAdminExtras.renderRequestsTab({
        container: document.getElementById('admin-extra-container'),
        S, showToast, openModal, rerender: renderAdmin
      });
    } else if (adminTab === 'v2catalog' && window.TGHVAdminExtras) {
      window.TGHVAdminExtras.renderCatalogV2Tab({
        container: document.getElementById('admin-extra-container'),
        S, showToast, openModal, openConfirmModal, rerender: renderAdmin
      });
    }

    document.getElementById('admin-acc-q')?.addEventListener('input', (e) => {
      adminFilter.q = e.target.value;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        const pos = e.target.selectionStart;
        renderAdmin();
        const el = document.getElementById('admin-acc-q');
        if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      }, 180);
    });
    document.getElementById('admin-acc-status')?.addEventListener('change', (e) => {
      adminFilter.status = e.target.value;
      renderAdmin();
    });
    document.getElementById('admin-ord-q')?.addEventListener('input', (e) => {
      adminFilter.orderQ = e.target.value;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        const pos = e.target.selectionStart;
        renderAdmin();
        const el = document.getElementById('admin-ord-q');
        if (el) { el.focus(); el.setSelectionRange(pos, pos); }
      }, 180);
    });

    appEl.querySelectorAll('[data-adj-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-adj-user');
        const email = btn.getAttribute('data-adj-email');
        const curBal = Number(btn.getAttribute('data-adj-bal'));
        openModal(`
          <div class="modal-head">
            <h3>Điều chỉnh số dư ví</h3>
            <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
          </div>
          <p class="text-muted" style="margin-top:0;">Tài khoản: <strong>${esc(email)}</strong> • Hiện có: <strong class="tabular">${S.formatVND(curBal)}</strong></p>
          <form id="adj-bal-form">
            <div class="field mb-2">
              <label for="adj-amount">Số tiền (+ để cộng, - để trừ, VD: 100000 hoặc -50000)</label>
              <input type="number" class="input tabular" id="adj-amount" name="amount" placeholder="100000" required />
            </div>
            <div class="field mb-3">
              <label for="adj-note">Lý do / Ghi chú</label>
              <input class="input" id="adj-note" name="note" placeholder="VD: Cộng tiền nạp tay / Hoàn tiền đơn..." />
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Xác nhận cập nhật</button>
          </form>
        `);
        document.getElementById('adj-bal-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const submitBtn = e.target.querySelector('button[type="submit"]');
          submitBtn.disabled = true;
          submitBtn.textContent = 'Đang cập nhật...';
          const fd = new FormData(e.target);
          const res = await S.adminAdjustBalance(uid, Number(fd.get('amount')), fd.get('note'));
          submitBtn.disabled = false;
          submitBtn.textContent = 'Xác nhận cập nhật';
          if (!res.ok) return showToast(res.message, 'error');
          closeModal();
          showToast(`Đã cập nhật ví! Số dư mới: ${S.formatVND(res.balance)}`, 'success');
          renderAdmin();
        });
      });
    });

    appEl.querySelectorAll('[data-role-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-role-user');
        const email = btn.getAttribute('data-role-email');
        const nextRole = btn.getAttribute('data-next-role');
        openConfirmModal({
          title: 'Xác nhận đổi quyền',
          message: `Đổi quyền của tài khoản ${email} thành ${nextRole}?`,
          confirmLabel: `Đổi sang ${nextRole}`,
          danger: nextRole === 'ADMIN',
          onConfirm: async () => {
            const res = await S.adminSetRole(uid, nextRole);
            showToast(res.ok ? `Đã đổi quyền thành ${nextRole}.` : res.message, res.ok ? 'success' : 'error');
            renderAdmin();
          }
        });
      });
    });

    document.getElementById('admin-add-acc-btn').addEventListener('click', () => openAccountModal(null));
    appEl.querySelectorAll('[data-edit-acc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const acc = S.getState().accounts.find((a) => a.id === btn.getAttribute('data-edit-acc'));
        openAccountModal(acc);
      });
    });
    appEl.querySelectorAll('[data-del-acc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-acc');
        const code = btn.getAttribute('data-del-code');
        openConfirmModal({
          title: `Xóa tài khoản ${code}?`,
          message: 'Hành động này sẽ xóa vĩnh viễn tài khoản khỏi kho Supabase và không thể hoàn tác.',
          confirmLabel: 'Xóa vĩnh viễn',
          danger: true,
          onConfirm: async () => {
            const res = await S.deleteAccount(id);
            showToast(res.ok ? `Đã xóa ${code} khỏi Supabase.` : res.message, res.ok ? 'success' : 'error');
            renderAdmin();
          }
        });
      });
    });
    appEl.querySelectorAll('[data-pub-consign]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const draft = S.buildDraftFromConsignment(btn.getAttribute('data-pub-consign'));
        if (draft) openAccountModal(draft, true);
      });
    });
    appEl.querySelectorAll('[data-rej-consign]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-rej-consign');
        const code = btn.getAttribute('data-rej-code');
        openConfirmModal({
          title: `Từ chối phiếu ${code}?`,
          message: 'Phiếu sẽ được đánh dấu Từ chối với ghi chú chưa đạt tiêu chí liên kết sạch.',
          confirmLabel: 'Từ chối phiếu',
          danger: true,
          onConfirm: async () => {
            const res = await S.updateConsignmentStatus(id, 'REJECTED', 'Không đạt tiêu chí liên kết sạch.');
            showToast(res.ok ? 'Đã từ chối phiếu.' : res.message, res.ok ? 'info' : 'error');
            renderAdmin();
          }
        });
      });
    });
  }

  function openAccountModal(acc, isDraftFromConsign = false) {
    const isEdit = Boolean(acc && acc.id && !isDraftFromConsign);
    const imagesVal = Array.isArray(acc?.images) ? acc.images.join('\n') : 'assets/hero-garden.svg';
    openModal(`
      <div class="modal-head">
        <h3>${isEdit ? 'Sửa tài khoản ' + esc(acc.code) : isDraftFromConsign ? 'Tạo bài đăng từ phiếu ký gửi' : 'Đăng tài khoản mới'}</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
      </div>
      ${isDraftFromConsign ? `<div class="demo-note mb-2">Vui lòng nhập <strong>thông tin bàn giao thật</strong> trước khi chuyển trạng thái sang <strong>Còn hàng</strong>.</div>` : ''}
      <form id="admin-acc-form">
        <div class="field mb-2">
          <label for="ac-title">Tiêu đề hiển thị</label>
          <input class="input" id="ac-title" name="title" value="${esc(acc?.title || '')}" placeholder="VD: VIP 6 S1 • 15 Bộ Hoa Hiếm" required />
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field">
            <label for="ac-cat">Danh mục</label>
            <select class="select" id="ac-cat" name="categoryId">
              ${SEED.categories.map((c) => `<option value="${c.id}" ${acc?.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="ac-server">Server</label>
            <select class="select" id="ac-server" name="server">
              ${SEED.servers.map((sv) => `<option value="${esc(sv)}" ${acc?.server === sv ? 'selected' : ''}>${esc(sv)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field">
            <label for="ac-price">Giá bán (VNĐ)</label>
            <input type="number" class="input tabular" id="ac-price" name="price" value="${acc?.price ?? 350000}" required />
          </div>
          <div class="field">
            <label for="ac-orig">Giá gốc (VNĐ)</label>
            <input type="number" class="input tabular" id="ac-orig" name="originalPrice" value="${acc?.originalPrice ?? acc?.price ?? 350000}" />
          </div>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field">
            <label for="ac-status">Trạng thái</label>
            <select class="select" id="ac-status" name="status">
              <option value="AVAILABLE" ${acc?.status === 'AVAILABLE' ? 'selected' : ''}>Còn hàng</option>
              <option value="RESERVED" ${acc?.status === 'RESERVED' ? 'selected' : ''}>Đang giữ chỗ / Nháp</option>
              <option value="SOLD" ${acc?.status === 'SOLD' ? 'selected' : ''}>Đã bán</option>
              <option value="HIDDEN" ${acc?.status === 'HIDDEN' ? 'selected' : ''}>Đang ẩn</option>
            </select>
          </div>
          <div class="field">
            <label for="ac-bind">Liên kết</label>
            <select class="select" id="ac-bind" name="bindType">
              <option value="Trắng thông tin" ${acc?.bindType === 'Trắng thông tin' ? 'selected' : ''}>Trắng thông tin</option>
              <option value="Full Gmail phụ" ${acc?.bindType === 'Full Gmail phụ' ? 'selected' : ''}>Full Gmail phụ</option>
              <option value="Facebook clone" ${acc?.bindType === 'Facebook clone' ? 'selected' : ''}>Facebook clone</option>
            </select>
          </div>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field"><label for="ac-lv">Level</label><input type="number" class="input" id="ac-lv" name="level" value="${acc?.level ?? 45}" /></div>
          <div class="field"><label for="ac-vip">VIP</label><input type="number" class="input" id="ac-vip" name="vipLevel" value="${acc?.vipLevel ?? 4}" /></div>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field"><label for="ac-outfit">Số bộ trang phục</label><input type="number" class="input" id="ac-outfit" name="outfitCount" value="${acc?.outfitCount ?? 10}" /></div>
          <div class="field"><label for="ac-gems">Kim nguyên bảo</label><input type="number" class="input" id="ac-gems" name="gems" value="${acc?.gems ?? 5000}" /></div>
        </div>
        <div class="field mb-2">
          <label for="ac-flowers">Hoa hiếm nổi bật</label>
          <input class="input" id="ac-flowers" name="rareFlowers" value="${esc(acc?.rareFlowers || '')}" placeholder="VD: Sen Vàng, Bạch Liên, Anh Đào Đêm" />
        </div>
        <div class="field mb-2">
          <label for="ac-images">Danh sách URL ảnh (mỗi dòng 1 ảnh — giữ nguyên ảnh phụ)</label>
          <textarea class="textarea" id="ac-images" name="imagesText" style="min-height:74px;">${esc(imagesVal)}</textarea>
        </div>
        <label class="checkbox-row mb-2">
          <input type="checkbox" name="featured" ${acc?.featured ? 'checked' : ''} />
          Ghim làm acc nổi bật ở Trang chủ
        </label>
        <div class="form-grid-2 mb-2">
          <label class="checkbox-row">
            <input type="checkbox" name="isConsigned" ${acc?.isConsigned ? 'checked' : ''} />
            Acc Ký Gửi (hiện nhãn Ký gửi)
          </label>
          <label class="checkbox-row">
            <input type="checkbox" name="allowOffer" ${acc?.allowOffer ? 'checked' : ''} />
            Cho phép khách trả giá
          </label>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field"><label for="ac-min-offer">Giá trả tối thiểu (VNĐ, tùy chọn)</label><input type="number" class="input tabular" id="ac-min-offer" name="minOfferPrice" value="${acc?.minOfferPrice ?? ''}" placeholder="Bỏ trống nếu không đặt" /></div>
          <div class="field"><label for="ac-flash-price">Giá Flash Sale (VNĐ, tùy chọn)</label><input type="number" class="input tabular" id="ac-flash-price" name="flashSalePrice" value="${acc?.flashSalePrice ?? ''}" placeholder="Thấp hơn giá bán" /></div>
        </div>
        <div class="field mb-2">
          <label for="ac-flash-end">Thời điểm kết thúc Flash Sale</label>
          <input type="datetime-local" class="input" id="ac-flash-end" name="flashSaleEndsAt" value="${esc(toDatetimeLocalVal(acc?.flashSaleEndsAt))}" />
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field"><label for="ac-user">Tài khoản bàn giao</label><input class="input" id="ac-user" name="username" value="${esc(isEdit ? '' : (acc?.credentials?.username || ''))}" placeholder="${isEdit ? 'Để trống nếu giữ nguyên' : 'user_tghv'}" ${isDraftFromConsign ? 'required' : ''} /></div>
          <div class="field"><label for="ac-pass">Mật khẩu bàn giao</label><input class="input" id="ac-pass" name="password" value="${esc(isEdit ? '' : (acc?.credentials?.password || ''))}" placeholder="${isEdit ? 'Để trống nếu giữ nguyên' : 'Mật khẩu game'}" ${isDraftFromConsign ? 'required' : ''} /></div>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field"><label for="ac-email">Email kèm theo</label><input class="input" id="ac-email" name="email" value="${esc(isEdit ? '' : (acc?.credentials?.email || ''))}" placeholder="Chưa liên kết (Trắng TT)" /></div>
          <div class="field"><label for="ac-epass">Mật khẩu Email</label><input class="input" id="ac-epass" name="emailPassword" value="${esc(isEdit ? '' : (acc?.credentials?.emailPassword || ''))}" placeholder="—" /></div>
        </div>
        <div class="field mb-2">
          <label for="ac-note">Ghi chú bảo mật bàn giao</label>
          <input class="input" id="ac-note" name="note" value="${esc(isEdit ? '' : (acc?.credentials?.note || ''))}" placeholder="Hướng dẫn đổi mật khẩu / gắn mail..." />
        </div>
        <div class="field mb-3">
          <label for="ac-desc">Mô tả công khai</label>
          <textarea class="textarea" id="ac-desc" name="description">${esc(acc?.description || '')}</textarea>
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">${isEdit ? 'Lưu thay đổi' : 'Đăng bài'}</button>
      </form>
    `, true);

    document.getElementById('admin-acc-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = e.target.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      const origText = submitBtn.textContent;
      submitBtn.textContent = 'Đang lưu...';
      const data = Object.fromEntries(new FormData(e.target).entries());
      data.featured = Boolean(e.target.querySelector('[name="featured"]').checked);
      data.isConsigned = Boolean(e.target.querySelector('[name="isConsigned"]').checked);
      data.allowOffer = Boolean(e.target.querySelector('[name="allowOffer"]').checked);
      data.minOfferPrice = data.minOfferPrice ? Number(data.minOfferPrice) : null;
      data.flashSalePrice = data.flashSalePrice ? Number(data.flashSalePrice) : null;
      data.flashSaleEndsAt = data.flashSaleEndsAt ? new Date(data.flashSaleEndsAt).toISOString() : null;
      if (isEdit) data.id = acc.id;
      if (isDraftFromConsign) {
        data.consignmentId = acc.consignmentId;
        data.code = acc.code;
      }
      const res = await S.saveAccount(data);
      submitBtn.disabled = false;
      submitBtn.textContent = origText;
      if (!res.ok) return showToast(res.message, 'error');
      closeModal();
      showToast(isEdit ? 'Đã cập nhật tài khoản.' : 'Đã đăng tài khoản mới lên Supabase!', 'success');
      renderAdmin();
    });
  }

  // ---------- View 8: Guide & Policy ----------
  function renderGuide() {
    appEl.innerHTML = `
      <section class="section">
        <div class="container" style="max-width:860px;">
          <div class="section-head">
            <div>
              <h2>Hướng dẫn mua hàng &amp; Chính sách shopacctghv</h2>
              <p>Đọc kỹ trước khi giao dịch để đảm bảo quyền lợi cao nhất cho bạn</p>
            </div>
          </div>

          <div class="panel-card mb-3">
            <h3>1. Hướng dẫn mua acc tự động</h3>
            <ol class="text-muted mt-2" style="line-height:1.85;">
              <li>Nạp tiền vào ví tại trang <a href="#/nap-tien" class="text-primary"><strong>Nạp tiền VietQR</strong></a> (quét QR đúng nội dung để hệ thống tự cộng tiền).</li>
              <li>Vào <a href="#/tai-khoan" class="text-primary"><strong>Kho acc</strong></a>, lọc theo server / VIP / trang phục / liên kết / giá và bấm xem chi tiết.</li>
              <li>Nhập mã giảm giá (nếu có) và bấm <strong>Mua ngay tự động</strong>.</li>
              <li>Hệ thống mở khóa ngay tài khoản, mật khẩu và email đi kèm trong mục <a href="#/ho-so" class="text-primary"><strong>Hồ sơ → Đơn hàng đã mua</strong></a>.</li>
            </ol>
          </div>

          <div class="panel-card mb-3">
            <h3>2. Lưu ý bảo mật sau khi nhận tài khoản</h3>
            <ul class="text-muted mt-2" style="line-height:1.85;">
              <li>Đăng nhập kiểm tra đúng cấp độ, trang phục, kim nguyên bảo như mô tả.</li>
              <li>Đối với acc <strong>Trắng thông tin</strong>: liên kết ngay Email/SĐT chính chủ và đổi mật khẩu mạnh.</li>
              <li>Đối với acc <strong>Full Gmail phụ</strong>: đổi mật khẩu Gmail, đổi số điện thoại khôi phục và bật xác minh 2 bước.</li>
            </ul>
          </div>

          <div class="panel-card mb-3">
            <h3>3. Chính sách bảo hành &amp; Ký gửi</h3>
            <ul class="text-muted mt-2" style="line-height:1.85;">
              <li><strong>Bảo hành sai mô tả:</strong> Hoàn 100% giá trị đơn vào ví nếu tài khoản không đúng thông tin shop đăng.</li>
              <li><strong>Bảo hành tranh chấp:</strong> Hỗ trợ xử lý &amp; hoàn tiền nếu tài khoản bị thu hồi do lỗi từ phía người bán cũ.</li>
              <li><strong>Phí ký gửi:</strong> 10% trên giá bán thành công, thanh toán cho người gửi sau khi hoàn tất bàn giao.</li>
            </ul>
          </div>

          ${window.TGHVContact ? window.TGHVContact.renderCommunitySection() : ''}
        </div>
      </section>
    `;
  }

  function bindCardActions(scope) {
    scope.querySelectorAll('[data-open-acc]').forEach((el) => {
      el.addEventListener('click', () => navigate(`#/tai-khoan/${el.getAttribute('data-open-acc')}`));
    });
    scope.querySelectorAll('[data-fav]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const added = S.toggleFavorite(btn.getAttribute('data-fav'));
        btn.classList.toggle('active', added);
        btn.textContent = added ? '♥' : '♡';
        btn.setAttribute('aria-label', added ? 'Bỏ yêu thích' : 'Thêm yêu thích');
        showToast(added ? 'Đã thêm vào yêu thích.' : 'Đã bỏ yêu thích.');
      });
    });
    scope.querySelectorAll('[data-add-cart]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const added = S.toggleCart(btn.getAttribute('data-add-cart'));
        showToast(added ? 'Đã thêm vào giỏ hàng.' : 'Đã bỏ khỏi giỏ hàng.', added ? 'success' : 'info');
      });
    });
    scope.querySelectorAll('[data-cmp-acc]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const res = S.toggleCompare(btn.getAttribute('data-cmp-acc'));
        if (!res.ok) return showToast(res.message, 'error');
        showToast(res.added ? 'Đã thêm vào bảng so sánh.' : 'Đã bỏ khỏi so sánh.');
      });
    });
    scope.querySelectorAll('[data-retry-load]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        btn.textContent = 'Đang thử lại...';
        await S.refresh();
        render();
      });
    });
  }

  // ---------- Router ----------
  function render() {
    const { path, params } = getCurrentRoute();
    if (path !== '/nap-tien') stopTopupPolling();
    if (!path.startsWith('/tai-khoan/')) stopDetailFlashTimer();
    if (path !== '/diem-danh') window.TGHVCheckin?.stopTimer?.();
    if (path !== '/san-deal') window.TGHVShopExtras?.stopDealsTimer?.();
    updateHeader();

    if (path === '/' || path === '') return renderHome();
    if (path === '/tai-khoan') return renderCatalog(params);
    if (path.startsWith('/tai-khoan/')) {
      activeGalleryIdx = 0;
      return renderDetail(path.replace('/tai-khoan/', ''));
    }
    if (path === '/san-deal' && window.TGHVShopExtras) {
      return window.TGHVShopExtras.renderDeals({ appEl, S, renderAccountCard, bindCardActions, renderCredRow, bindCredentialActions, showToast, openModal, openAuthModal });
    }
    if (path === '/gio-hang' && window.TGHVShopExtras) {
      return window.TGHVShopExtras.renderCart({ appEl, S, showToast, openAuthModal });
    }
    if (path === '/vong-quay' && window.TGHVWheel) {
      return window.TGHVWheel.render({ appEl, S, showToast, openModal, openAuthModal });
    }
    if (path === '/diem-danh' && window.TGHVCheckin) {
      return window.TGHVCheckin.render({ appEl, S, showToast, openModal, openConfirmModal, openAuthModal });
    }
    if (path === '/thu-mua-ky-gui') return renderConsignment();
    if (path === '/nap-tien') return renderTopup();
    if (path === '/ho-so') return renderProfile();
    if (path === '/admin') return renderAdmin();
    if (path === '/huong-dan') return renderGuide();
    return renderHome();
  }

  // ---------- Auth Modal (Supabase Auth) ----------
  function openAuthModal(mode = 'login') {
    const isLogin = mode === 'login';
    openModal(`
      <div class="modal-head">
        <h3>${isLogin ? 'Đăng nhập shopacctghv' : 'Đăng ký tài khoản mới'}</h3>
        <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
      </div>
      <form id="auth-form">
        ${!isLogin ? `
          <div class="field mb-2">
            <label for="au-name">Tên hiển thị</label>
            <input class="input" id="au-name" name="fullName" placeholder="VD: Ngọc Anh" required />
          </div>
        ` : ''}
        <div class="field mb-2">
          <label for="au-email">Email</label>
          <input type="email" class="input" id="au-email" name="email" placeholder="ban@example.com" required />
        </div>
        <div class="field mb-3">
          <label for="au-pass">Mật khẩu</label>
          <input type="password" class="input" id="au-pass" name="password" minlength="6" placeholder="Ít nhất 6 ký tự" required />
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">
          ${isLogin ? 'Đăng nhập' : 'Tạo tài khoản'}
        </button>
      </form>
      <div class="mt-3" style="text-align:center; font-size:0.86rem;">
        ${isLogin
          ? 'Chưa có tài khoản? <button type="button" class="link-btn text-primary" id="switch-auth"><strong>Đăng ký ngay</strong></button>'
          : 'Đã có tài khoản? <button type="button" class="link-btn text-primary" id="switch-auth"><strong>Đăng nhập</strong></button>'}
      </div>
    `);
    document.getElementById('switch-auth').addEventListener('click', () => openAuthModal(isLogin ? 'signup' : 'login'));
    document.getElementById('auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      const origText = btn.textContent;
      btn.textContent = isLogin ? 'Đang đăng nhập...' : 'Đang tạo tài khoản...';
      const fd = new FormData(e.target);
      const res = isLogin
        ? await S.signIn(fd.get('email'), fd.get('password'))
        : await S.signUp(fd.get('email'), fd.get('password'), fd.get('fullName'));
      btn.disabled = false;
      btn.textContent = origText;
      showToast(res.message, res.ok ? 'success' : 'error');
      if (res.ok) {
        closeModal();
        if (isLogin || !res.message.includes('kiểm tra email')) {
          setTimeout(() => window.location.reload(), 250);
          return;
        }
        updateHeader();
        render();
      }
    });
  }

  // Global bindings
  document.getElementById('header-wallet-btn').addEventListener('click', () => {
    const st = S.getState();
    if (!st.user.id && st.ready) openAuthModal('login');
    else navigate('#/nap-tien');
  });
  mobileMenuBtn.addEventListener('click', () => {
    setMobileNav(!mobileNav.classList.contains('open'));
  });
  const pgBtn = document.getElementById('playground-btn');
  const pgMenu = document.getElementById('playground-menu');
  if (pgBtn && pgMenu) {
    pgBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = !pgMenu.classList.contains('open');
      pgMenu.classList.toggle('open', open);
      pgBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', () => {
      pgMenu.classList.remove('open');
      pgBtn.setAttribute('aria-expanded', 'false');
    });
    pgMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => pgMenu.classList.remove('open')));
  }
  window.TGHVContact?.mountFloatingWidget?.(openModal);
  window.TGHVChristmas?.mount?.();
  window.addEventListener('tghv:themechange', () => {
    const p = getCurrentRoute().path;
    if (['/', '/vong-quay', '/diem-danh', '/san-deal'].includes(p)) render();
  });
  document.getElementById('footer-refresh-data')?.addEventListener('click', async () => {
    await S.refresh();
    showToast('Đã đồng bộ lại dữ liệu từ Supabase.', 'success');
    render();
  });

  S.subscribe(() => {
    updateHeader();
  });

  window.addEventListener('hashchange', () => {
    const { path } = getCurrentRoute();
    const shouldScroll = path !== lastRoutePath;
    lastRoutePath = path;
    render();
    if (shouldScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  lastRoutePath = getCurrentRoute().path;
  render();
  S.init().then(() => {
    // Không ghi đè nếu người dùng đang gõ liệu hoặc đang mở modal
    const activeTag = document.activeElement?.tagName;
    if (isModalOpen() || ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag)) {
      updateHeader();
      if (getCurrentRoute().path === '/tai-khoan') updateCatalogResultsOnly();
      return;
    }
    render();
  });
})();
