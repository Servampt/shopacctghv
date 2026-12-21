// =========================================================
// shopacctghv — Application UI & Hash Router
// =========================================================

(function () {
  const S = window.TGHVStore;
  const SEED = window.TGHV_SEED;
  const appEl = document.getElementById('app');
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalBox = document.getElementById('modal-box');
  const lightboxBackdrop = document.getElementById('lightbox-backdrop');
  const lightboxImg = document.getElementById('lightbox-img');
  const toastContainer = document.getElementById('toast-container');

  // Local view states
  let catalogFilter = { q: '', cat: '', server: '', priceRange: '', bind: '', sort: 'newest' };
  let profileTab = 'orders';
  let adminTab = 'accounts';
  let selectedTopup = 200000;
  let activeGalleryIdx = 0;
  let topupPollTimer = null;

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
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3000);
  }

  function openModal(html, large = false) {
    modalBox.className = large ? 'modal modal-lg' : 'modal';
    modalBox.innerHTML = html;
    modalBackdrop.classList.add('open');
  }

  function closeModal() {
    modalBackdrop.classList.remove('open');
    modalBox.innerHTML = '';
  }

  function openLightbox(src) {
    lightboxImg.src = src;
    lightboxBackdrop.classList.add('open');
  }

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  lightboxBackdrop.addEventListener('click', () => lightboxBackdrop.classList.remove('open'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      lightboxBackdrop.classList.remove('open');
    }
  });

  function copyText(text, label = 'Đã sao chép') {
    navigator.clipboard?.writeText(text).catch(() => {});
    showToast(`${label}: ${text}`, 'success');
  }

  function statusBadge(status) {
    const map = {
      AVAILABLE: ['badge-available', 'Còn hàng'],
      RESERVED: ['badge-reserved', 'Đang giữ chỗ'],
      SOLD: ['badge-sold', 'Đã bán'],
      PENDING: ['badge-reserved', 'Chờ duyệt'],
      APPROVED: ['badge-available', 'Đã duyệt'],
      PUBLISHED: ['badge-primary', 'Đã đăng bán'],
      REJECTED: ['badge-danger', 'Từ chối']
    };
    const [cls, text] = map[status] || ['badge-sold', status];
    return `<span class="badge ${cls}">${esc(text)}</span>`;
  }

  function updateHeader() {
    const st = S.getState();
    document.getElementById('header-balance').textContent = S.formatVND(st.user.balance);

    const routePath = getCurrentRoute().path;
    document.querySelectorAll('.nav-link').forEach((link) => {
      const r = link.getAttribute('data-route');
      const isActive = r === '/' ? routePath === '/' : routePath.startsWith(r);
      link.classList.toggle('active', isActive);
    });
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
    document.getElementById('mobile-nav').classList.remove('open');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- Reusable Account Card ----------
  function renderAccountCard(acc) {
    const st = S.getState();
    const isFav = st.favorites.includes(acc.id);
    const cover = acc.images?.[0] || 'assets/hero-garden.svg';
    return `
      <article class="acc-card">
        <div class="acc-thumb" onclick="location.hash='#/tai-khoan/${esc(acc.id)}'">
          <img src="${esc(cover)}" alt="${esc(acc.title)}" loading="lazy" />
          <div class="acc-thumb-overlay">
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              ${statusBadge(acc.status)}
              ${acc.vipLevel >= 6 ? `<span class="badge badge-vip">VIP ${acc.vipLevel}</span>` : ''}
            </div>
            <button class="fav-btn ${isFav ? 'active' : ''}" data-fav="${esc(acc.id)}" title="Yêu thích" onclick="event.stopPropagation()">
              ${isFav ? '♥' : '♡'}
            </button>
          </div>
          <span class="acc-code-pill">${esc(acc.code)}</span>
        </div>
        <div class="acc-body">
          <div class="acc-title" onclick="location.hash='#/tai-khoan/${esc(acc.id)}'">${esc(acc.title)}</div>
          <div class="acc-specs">
            <div class="acc-spec-item">Server: <strong>${esc(acc.server.split(' - ')[0])}</strong></div>
            <div class="acc-spec-item">Lv.<strong>${acc.level}</strong> • <strong>${acc.outfitCount}</strong> bộ</div>
            <div class="acc-spec-item">KNB: <strong>${acc.gems.toLocaleString('vi-VN')}</strong></div>
            <div class="acc-spec-item" title="${esc(acc.bindType)}">${esc(acc.bindType)}</div>
          </div>
          <div class="acc-footer">
            <div class="price-block">
              <span class="price-now">${S.formatVND(acc.price)}</span>
              ${acc.originalPrice > acc.price ? `<span class="price-old">${S.formatVND(acc.originalPrice)}</span>` : ''}
            </div>
            <a href="#/tai-khoan/${esc(acc.id)}" class="btn btn-sm ${acc.status === 'AVAILABLE' ? 'btn-primary' : 'btn-outline'}">
              ${acc.status === 'AVAILABLE' ? 'Xem & Mua' : 'Chi tiết'}
            </a>
          </div>
        </div>
      </article>
    `;
  }

  // ---------- View 1: Home ----------
  function renderHome() {
    const st = S.getState();
    const availableCount = st.accounts.filter((a) => a.status === 'AVAILABLE').length;
    const soldCount = st.accounts.filter((a) => a.status === 'SOLD').length + 148;
    const featured = st.accounts.filter((a) => a.featured || a.status === 'AVAILABLE').slice(0, 4);

    appEl.innerHTML = `
      <section class="hero">
        <div class="container">
          <div class="hero-card">
            <div>
              <span class="hero-eyebrow">🌸 Hệ thống giao dịch tự động 24/7</span>
              <h1>Săn acc <span>Thế Giới Hoa Viên</span> đẹp, an toàn &amp; nhận ngay</h1>
              <p>
                Chuyên tài khoản VIP, full tủ đồ trang phục hoa hiếm, trắng thông tin tại <strong>shopacctghv</strong>.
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
              <img src="assets/hero-garden.svg" alt="Khu vườn Thế Giới Hoa Viên" />
              <div class="hero-float-card">
                <div>
                  <strong>TGHV-001 • VIP 8 Sen Vàng</strong>
                  <small>24 bộ trang phục hiếm • Trắng thông tin</small>
                </div>
                <a href="#/tai-khoan/acc-1" class="btn btn-primary btn-sm">Xem ngay</a>
              </div>
            </div>
          </div>

          <div class="stats-grid">
            <div class="stat-card">
              <div class="stat-icon rose">🌷</div>
              <div>
                <div class="val">${availableCount} acc</div>
                <div class="lbl">Đang sẵn hàng</div>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-icon sage">✓</div>
              <div>
                <div class="val">${soldCount}+</div>
                <div class="lbl">Giao dịch thành công</div>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-icon gold">⚡</div>
              <div>
                <div class="val">&lt; 5 giây</div>
                <div class="lbl">Tốc độ giao acc tự động</div>
              </div>
            </div>
            <div class="stat-card">
              <div class="stat-icon rose">★</div>
              <div>
                <div class="val">4.9 / 5</div>
                <div class="lbl">Đánh giá khách hàng</div>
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
              <div class="cat-card" onclick="location.hash='#/tai-khoan?cat=${c.id}'">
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
              <h2>Acc hot mới lên kệ</h2>
              <p>Đã kiểm tra kỹ tình trạng liên kết, sẵn sàng bàn giao tự động ngay sau thanh toán</p>
            </div>
            <a href="#/tai-khoan" class="btn btn-soft btn-sm">Lọc nâng cao →</a>
          </div>
          <div class="acc-grid">
            ${featured.map(renderAccountCard).join('')}
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="consign-banner">
            <div style="max-width:600px;">
              <span class="badge badge-available mb-2">Dịch vụ Thu mua &amp; Ký gửi</span>
              <h2 style="font-size:1.65rem;">Cần bán acc hoặc nhờ shop bán hộ?</h2>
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
              <p>Quét mã QR chuyển khoản tự động cộng tiền ví 24/7. Có thể áp dụng mã giảm giá <code>HOAVIEN10</code>.</p>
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
              <h2>Khách hàng nói gì về shopacctghv</h2>
            </div>
          </div>
          <div class="feedback-grid">
            ${SEED.feedbacks.map((f) => `
              <div class="feedback-card">
                <div class="stars">${'★'.repeat(f.rating)}</div>
                <p>“${esc(f.content)}”</p>
                <div class="feedback-author">
                  <strong>${esc(f.customerName)}</strong>
                  <span>${esc(f.tag)} • ${esc(f.date)}</span>
                </div>
              </div>
            `).join('')}
          </div>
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
                <summary>${esc(item.q)} <span>+</span></summary>
                <p>${esc(item.a)}</p>
              </details>
            `).join('')}
          </div>
        </div>
      </section>
    `;
    bindFavoriteButtons();
  }

  // ---------- View 2: Catalog ----------
  function renderCatalog(params) {
    if (params.get('cat') !== null) {
      catalogFilter.cat = params.get('cat') || '';
    }
    const st = S.getState();

    const filtered = st.accounts
      .filter((a) => {
        if (catalogFilter.q) {
          const q = catalogFilter.q.toLowerCase();
          const hit = [a.code, a.title, a.server, a.rareFlowers, a.bindType].some((s) =>
            String(s).toLowerCase().includes(q)
          );
          if (!hit) return false;
        }
        if (catalogFilter.cat && a.categoryId !== catalogFilter.cat) return false;
        if (catalogFilter.server && a.server !== catalogFilter.server) return false;
        if (catalogFilter.bind && a.bindType !== catalogFilter.bind) return false;
        if (catalogFilter.priceRange === 'under300' && a.price >= 300000) return false;
        if (catalogFilter.priceRange === '300to800' && (a.price < 300000 || a.price > 800000)) return false;
        if (catalogFilter.priceRange === 'over800' && a.price <= 800000) return false;
        return true;
      })
      .sort((a, b) => {
        if (catalogFilter.sort === 'price_asc') return a.price - b.price;
        if (catalogFilter.sort === 'price_desc') return b.price - a.price;
        if (catalogFilter.sort === 'vip_desc') return b.vipLevel - a.vipLevel;
        return (a.status === 'AVAILABLE' ? -1 : 1) - (b.status === 'AVAILABLE' ? -1 : 1);
      });

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>Kho tài khoản Thế Giới Hoa Viên</h2>
              <p>Tìm thấy <strong>${filtered.length}</strong> tài khoản phù hợp</p>
            </div>
            <button class="btn btn-outline btn-sm" id="reset-filter-btn">Đặt lại bộ lọc</button>
          </div>

          <div class="filter-panel">
            <div class="filter-grid">
              <div class="field">
                <label>Tìm kiếm mã acc / tên trang phục / hoa</label>
                <input class="input" id="f-q" placeholder="VD: TGHV-001, Sen Vàng, VIP 8..." value="${esc(catalogFilter.q)}" />
              </div>
              <div class="field">
                <label>Danh mục</label>
                <select class="select" id="f-cat">
                  <option value="">Tất cả danh mục</option>
                  ${SEED.categories.map((c) => `<option value="${c.id}" ${catalogFilter.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>Server</label>
                <select class="select" id="f-server">
                  <option value="">Tất cả server</option>
                  ${SEED.servers.map((sv) => `<option value="${esc(sv)}" ${catalogFilter.server === sv ? 'selected' : ''}>${esc(sv)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>Khoảng giá</label>
                <select class="select" id="f-price">
                  <option value="">Mọi mức giá</option>
                  <option value="under300" ${catalogFilter.priceRange === 'under300' ? 'selected' : ''}>Dưới 300.000đ</option>
                  <option value="300to800" ${catalogFilter.priceRange === '300to800' ? 'selected' : ''}>300.000đ – 800.000đ</option>
                  <option value="over800" ${catalogFilter.priceRange === 'over800' ? 'selected' : ''}>Trên 800.000đ</option>
                </select>
              </div>
              <div class="field">
                <label>Sắp xếp</label>
                <select class="select" id="f-sort">
                  <option value="newest" ${catalogFilter.sort === 'newest' ? 'selected' : ''}>Ưu tiên còn hàng</option>
                  <option value="price_asc" ${catalogFilter.sort === 'price_asc' ? 'selected' : ''}>Giá thấp → cao</option>
                  <option value="price_desc" ${catalogFilter.sort === 'price_desc' ? 'selected' : ''}>Giá cao → thấp</option>
                  <option value="vip_desc" ${catalogFilter.sort === 'vip_desc' ? 'selected' : ''}>Cấp VIP cao nhất</option>
                </select>
              </div>
            </div>
          </div>

          ${filtered.length
            ? `<div class="acc-grid">${filtered.map(renderAccountCard).join('')}</div>`
            : `<div class="empty-state">
                <div class="emoji">🌼</div>
                <h3>Không tìm thấy tài khoản phù hợp</h3>
                <p>Hãy thử nới rộng bộ lọc hoặc đặt lại tìm kiếm.</p>
              </div>`}
        </div>
      </section>
    `;

    const rerender = () => renderCatalog(new URLSearchParams());
    document.getElementById('f-q').addEventListener('input', (e) => {
      catalogFilter.q = e.target.value;
      const pos = e.target.selectionStart;
      rerender();
      const input = document.getElementById('f-q');
      input.focus();
      input.setSelectionRange(pos, pos);
    });
    document.getElementById('f-cat').addEventListener('change', (e) => { catalogFilter.cat = e.target.value; rerender(); });
    document.getElementById('f-server').addEventListener('change', (e) => { catalogFilter.server = e.target.value; rerender(); });
    document.getElementById('f-price').addEventListener('change', (e) => { catalogFilter.priceRange = e.target.value; rerender(); });
    document.getElementById('f-sort').addEventListener('change', (e) => { catalogFilter.sort = e.target.value; rerender(); });
    document.getElementById('reset-filter-btn').addEventListener('click', () => {
      catalogFilter = { q: '', cat: '', server: '', priceRange: '', bind: '', sort: 'newest' };
      navigate('#/tai-khoan');
      rerender();
    });
    bindFavoriteButtons();
  }

  // ---------- View 3: Account Detail ----------
  function renderDetail(accId) {
    const st = S.getState();
    const acc = st.accounts.find((a) => a.id === accId);
    if (!acc) {
      appEl.innerHTML = `<section class="section"><div class="container"><div class="empty-state"><div class="emoji">🥀</div><h3>Không tìm thấy tài khoản</h3><a href="#/tai-khoan" class="btn btn-primary mt-2">Quay lại kho acc</a></div></div></section>`;
      return;
    }

    const images = acc.images?.length ? acc.images : ['assets/hero-garden.svg'];
    if (activeGalleryIdx >= images.length) activeGalleryIdx = 0;
    const isFav = st.favorites.includes(acc.id);
    const related = st.accounts.filter((a) => a.id !== acc.id && a.status === 'AVAILABLE').slice(0, 4);

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          <div class="mb-3 text-muted" style="font-size:0.86rem;">
            <a href="#/">Trang chủ</a> / <a href="#/tai-khoan">Kho acc</a> / <strong>${esc(acc.code)}</strong>
          </div>

          <div class="detail-layout">
            <div>
              <div class="gallery-main" id="gallery-main">
                <img src="${esc(images[activeGalleryIdx])}" alt="${esc(acc.title)}" />
              </div>
              <div class="gallery-thumbs">
                ${images.map((img, i) => `
                  <div class="gallery-thumb ${i === activeGalleryIdx ? 'active' : ''}" data-thumb="${i}">
                    <img src="${esc(img)}" alt="Ảnh ${i + 1}" />
                  </div>
                `).join('')}
              </div>

              <div class="panel-card mt-3">
                <h3>Mô tả chi tiết</h3>
                <p class="text-muted mt-2">${esc(acc.description)}</p>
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
                  ${acc.vipLevel >= 6 ? `<span class="badge badge-vip">VIP ${acc.vipLevel}</span>` : ''}
                </div>
                <button class="icon-btn" id="detail-fav-btn" title="Yêu thích">${isFav ? '♥' : '♡'}</button>
              </div>

              <h1 style="font-size:1.45rem; line-height:1.3;">${esc(acc.title)}</h1>

              <div class="mt-3" style="padding:14px 16px; background:var(--primary-soft); border-radius:14px;">
                <span style="font-size:1.6rem; font-weight:800; color:var(--primary);">${S.formatVND(acc.price)}</span>
                ${acc.originalPrice > acc.price
                  ? `<span style="margin-left:10px; color:var(--text-muted); text-decoration:line-through;">${S.formatVND(acc.originalPrice)}</span>`
                  : ''}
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
                <strong>${esc(acc.rareFlowers)}</strong>
              </div>

              ${acc.status === 'AVAILABLE' ? `
                <div class="field mb-3">
                  <label>Mã giảm giá (thử: <code>HOAVIEN10</code>, <code>TANTHU30K</code>, <code>VIP50K</code>)</label>
                  <div class="flex-gap" style="flex-wrap:nowrap;">
                    <input class="input" id="detail-coupon" placeholder="Nhập mã giảm giá" />
                    <button class="btn btn-outline" id="apply-coupon-btn">Áp dụng</button>
                  </div>
                  <div id="coupon-feedback" class="mt-1" style="font-size:0.82rem;"></div>
                </div>

                <button class="btn btn-primary btn-lg" style="width:100%;" id="buy-now-btn">
                  Mua ngay tự động • <span id="buy-final-price">${S.formatVND(acc.price)}</span>
                </button>
                <a href="#/nap-tien" class="btn btn-outline mt-2" style="width:100%;">
                  Số dư ví hiện tại: ${S.formatVND(st.user.balance)} (+ Nạp thêm)
                </a>
              ` : `
                <button class="btn btn-outline btn-lg" style="width:100%;" disabled>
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

    document.getElementById('gallery-main').addEventListener('click', () => openLightbox(images[activeGalleryIdx]));
    document.querySelectorAll('[data-thumb]').forEach((el) => {
      el.addEventListener('click', () => {
        activeGalleryIdx = Number(el.getAttribute('data-thumb'));
        renderDetail(accId);
      });
    });
    document.getElementById('detail-fav-btn').addEventListener('click', () => {
      const added = S.toggleFavorite(acc.id);
      showToast(added ? 'Đã thêm vào yêu thích.' : 'Đã bỏ yêu thích.');
      renderDetail(accId);
    });

    if (acc.status === 'AVAILABLE') {
      let appliedCode = '';
      const feedbackEl = document.getElementById('coupon-feedback');
      const finalPriceEl = document.getElementById('buy-final-price');

      document.getElementById('apply-coupon-btn').addEventListener('click', () => {
        const code = document.getElementById('detail-coupon').value.trim();
        const res = S.calcDiscount(acc.price, code);
        if (res.error) {
          appliedCode = '';
          feedbackEl.innerHTML = `<span style="color:var(--danger);">${esc(res.error)}</span>`;
          finalPriceEl.textContent = S.formatVND(acc.price);
        } else if (res.coupon) {
          appliedCode = res.coupon.code;
          feedbackEl.innerHTML = `<span style="color:var(--secondary);">✓ Đã áp dụng <strong>${esc(res.coupon.code)}</strong>: giảm ${S.formatVND(res.amount)}</span>`;
          finalPriceEl.textContent = S.formatVND(acc.price - res.amount);
        }
      });

      document.getElementById('buy-now-btn').addEventListener('click', async () => {
        const btn = document.getElementById('buy-now-btn');
        btn.disabled = true;
        const res = await S.buyAccount(acc.id, appliedCode);
        btn.disabled = false;
        if (!res.ok) {
          showToast(res.message, 'error');
          if (res.code === 'NEED_LOGIN') {
            openAuthModal('login');
          }
          return;
        }
        showToast(res.message, 'success');
        if (res.order) showOrderSuccessModal(res.order);
        renderDetail(accId);
      });
    }
    bindFavoriteButtons();
  }

  function showOrderSuccessModal(order) {
    openModal(`
      <div class="modal-head">
        <h3>🎉 Giao dịch thành công!</h3>
        <button class="icon-btn" onclick="document.getElementById('modal-backdrop').classList.remove('open')">✕</button>
      </div>
      <p class="text-muted" style="margin-top:0;">Mã đơn: <strong>${esc(order.id)}</strong> • Acc <strong>${esc(order.accountCode)}</strong></p>
      <div class="cred-box">
        <div class="cred-row">
          <span>Tài khoản:</span>
          <span class="cred-val">${esc(order.credentials.username)}</span>
          <button class="btn btn-sm btn-soft" data-copy="${esc(order.credentials.username)}">Copy</button>
        </div>
        <div class="cred-row">
          <span>Mật khẩu:</span>
          <span class="cred-val">${esc(order.credentials.password)}</span>
          <button class="btn btn-sm btn-soft" data-copy="${esc(order.credentials.password)}">Copy</button>
        </div>
        <div class="cred-row">
          <span>Email kèm:</span>
          <span class="cred-val">${esc(order.credentials.email)}</span>
        </div>
        <div class="cred-row">
          <span>Pass Email:</span>
          <span class="cred-val">${esc(order.credentials.emailPassword)}</span>
        </div>
      </div>
      <div class="demo-note mt-2">${esc(order.credentials.note || 'Hãy đổi thông tin bảo mật ngay sau khi đăng nhập.')}</div>
      <div class="flex-gap mt-3">
        <a href="#/ho-so" class="btn btn-primary" onclick="document.getElementById('modal-backdrop').classList.remove('open')">Xem trong Hồ sơ</a>
        <button class="btn btn-outline" onclick="document.getElementById('modal-backdrop').classList.remove('open')">Đóng</button>
      </div>
    `);
    modalBox.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy')));
    });
  }

  // ---------- View 4: Top-up (VietQR Live Ready) ----------
  function renderTopup() {
    const st = S.getState();
    const presets = [50000, 100000, 200000, 500000, 1000000, 2000000];
    const memo = st.user.id ? `TGHV ${st.user.id}` : 'TGHV DANG-NHAP-DE-LAY-MA';
    const qrUrl = `https://img.vietqr.io/image/MB-0326877180-compact2.png?amount=${selectedTopup}&addInfo=${encodeURIComponent(memo)}&accountName=NGUYEN%20HOANG%20GIA%20BAO`;

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>Nạp tiền ví tự động (VietQR)</h2>
              <p>Số dư hiện tại: <strong class="text-primary">${S.formatVND(st.user.balance)}</strong></p>
            </div>
            ${st.user.id
              ? `<button class="btn btn-outline btn-sm" id="check-balance-btn">↻ Kiểm tra số dư ngay</button>`
              : `<button class="btn btn-primary btn-sm" id="topup-login-btn">Đăng nhập để lấy mã nạp</button>`}
          </div>

          <div class="two-col">
            <div class="panel-card">
              <h3>1. Chọn mệnh giá cần nạp</h3>
              <div class="amount-grid mt-2">
                ${presets.map((amt) => `
                  <button class="amount-chip ${selectedTopup === amt ? 'active' : ''}" data-amt="${amt}">
                    ${S.formatVND(amt)}
                  </button>
                `).join('')}
              </div>
              <div class="field mb-3">
                <label>Hoặc nhập số tiền khác (tối thiểu 10.000đ)</label>
                <input type="number" class="input" id="custom-topup" min="10000" step="10000" value="${selectedTopup}" />
              </div>

              <div class="demo-note">
                <strong>Kết nối tự động Supabase + Vercel:</strong> Khi bạn gắn webhook SePay / Casso / PayOS vào <code>/api/vietqr-webhook</code>, chuyển khoản đúng nội dung <code>${esc(memo)}</code> sẽ tự động cộng tiền vào ví trên PostgreSQL.
              </div>
            </div>

            <div class="qr-card">
              <h3 class="mb-2">2. Quét mã VietQR</h3>
              <div class="qr-frame">
                <img src="${qrUrl}" alt="Mã VietQR" onerror="this.outerHTML='<div style=&quot;font-size:0.82rem;color:#76605a;padding:12px;&quot;><strong>QR MẪU</strong><br/>Cập nhật số tài khoản ngân hàng của bạn trong file js/app.js</div>'" />
              </div>
              <div style="text-align:left; font-size:0.88rem; max-width:340px; margin:0 auto;">
                <div class="cred-row"><span>Ngân hàng:</span><strong>MB Bank</strong></div>
                <div class="cred-row"><span>Số tài khoản:</span><strong>0326877180</strong></div>
                <div class="cred-row"><span>Chủ tài khoản:</span><strong>NGUYEN HOANG GIA BAO</strong></div>
                <div class="cred-row"><span>Số tiền:</span><strong class="text-primary">${S.formatVND(selectedTopup)}</strong></div>
                <div class="cred-row">
                  <span>Nội dung CK:</span>
                  <button class="btn btn-sm btn-soft" id="copy-memo-btn" style="max-width:210px;overflow:hidden;text-overflow:ellipsis;">${esc(memo)} 📋</button>
                </div>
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
                  ${st.transactions.length ? st.transactions.slice(0, 10).map((tx) => `
                    <tr>
                      <td><strong>${esc(tx.id)}</strong></td>
                      <td>${tx.type === 'DEPOSIT' ? '<span class="badge badge-available">Nạp tiền</span>' : '<span class="badge badge-primary">Mua acc</span>'}</td>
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

    document.getElementById('topup-login-btn')?.addEventListener('click', () => openAuthModal('login'));
    document.getElementById('check-balance-btn')?.addEventListener('click', async () => {
      const prev = S.getState().user.balance;
      await S.refresh();
      const now = S.getState().user.balance;
      if (now > prev) showToast(`🎉 Số dư ví vừa tăng +${S.formatVND(now - prev)}!`, 'success');
      else showToast('Đã cập nhật số dư mới nhất.');
      renderTopup();
    });
    if (st.user.id && !topupPollTimer) {
      topupPollTimer = setInterval(async () => {
        if (getCurrentRoute().path !== '/nap-tien') {
          clearInterval(topupPollTimer);
          topupPollTimer = null;
          return;
        }
        const prev = S.getState().user.balance;
        await S.refresh();
        const now = S.getState().user.balance;
        if (now > prev) {
          showToast(`🎉 Nhận tiền thành công +${S.formatVND(now - prev)}!`, 'success');
          renderTopup();
        }
      }, 8000);
    }
    document.querySelectorAll('[data-amt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedTopup = Number(btn.getAttribute('data-amt'));
        renderTopup();
      });
    });
    document.getElementById('custom-topup').addEventListener('change', (e) => {
      selectedTopup = Math.max(10000, Number(e.target.value) || 10000);
      renderTopup();
    });
    document.getElementById('copy-memo-btn').addEventListener('click', () => copyText(memo, 'Đã copy nội dung CK'));
  }

  // ---------- View 5: Buyback & Consignment ----------
  function renderConsignment() {
    const st = S.getState();

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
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
                  <label>Hình thức giao dịch</label>
                  <select class="select" name="type">
                    <option value="CONSIGN">Ký gửi (Shop đăng bán hộ — Phí hoa hồng 10%)</option>
                    <option value="SELL_TO_SHOP">Thu mua (Bán thẳng cho shop nhận tiền ngay)</option>
                  </select>
                </div>
                <div class="form-grid-2 mb-2">
                  <div class="field">
                    <label>Server</label>
                    <select class="select" name="server">
                      ${SEED.servers.map((sv) => `<option value="${esc(sv)}">${esc(sv)}</option>`).join('')}
                    </select>
                  </div>
                  <div class="field">
                    <label>Tình trạng liên kết</label>
                    <select class="select" name="bindType">
                      <option value="Trắng thông tin">Trắng thông tin</option>
                      <option value="Full Gmail phụ">Full Gmail phụ</option>
                      <option value="Facebook clone">Facebook clone giao full</option>
                    </select>
                  </div>
                </div>
                <div class="form-grid-2 mb-2">
                  <div class="field">
                    <label>Cấp độ khu vườn</label>
                    <input type="number" class="input" name="level" min="1" value="50" required />
                  </div>
                  <div class="field">
                    <label>Cấp VIP</label>
                    <input type="number" class="input" name="vipLevel" min="0" value="5" required />
                  </div>
                </div>
                <div class="form-grid-2 mb-2">
                  <div class="field">
                    <label>Số bộ trang phục hoa</label>
                    <input type="number" class="input" name="outfitCount" min="0" value="12" required />
                  </div>
                  <div class="field">
                    <label>Giá mong muốn (VNĐ)</label>
                    <input type="number" class="input" name="expectedPrice" min="50000" step="10000" value="500000" required />
                  </div>
                </div>
                <div class="field mb-2">
                  <label>Số điện thoại / Zalo liên hệ</label>
                  <input class="input" name="contactZalo" placeholder="VD: 0912 345 678" required />
                </div>
                <div class="field mb-3">
                  <label>Mô tả nổi bật (hoa hiếm, trang phục, KNB còn lại...)</label>
                  <textarea class="textarea" name="description" placeholder="VD: Có set Sen Vàng, còn 6.000 KNB, thẻ tháng còn 18 ngày..." required></textarea>
                </div>
                <button type="submit" class="btn btn-secondary btn-lg" style="width:100%;">Gửi phiếu Thu mua / Ký gửi</button>
              </form>
            </div>

            <div>
              <div class="panel-card mb-3">
                <h3>Quy định nhanh</h3>
                <ul class="text-muted" style="padding-left:18px; margin:12px 0 0; font-size:0.9rem;">
                  <li>Chỉ nhận acc <strong>trắng thông tin</strong> hoặc <strong>giao full mail phụ/clone sạch</strong>.</li>
                  <li><strong>Thu mua:</strong> Shop thẩm định và chuyển khoản nhanh trong ngày sau khi đổi bảo mật xong.</li>
                  <li><strong>Ký gửi:</strong> Miễn phí đăng bán. Khi acc bán thành công, shop thu <strong>10% hoa hồng</strong> và chuyển phần còn lại cho bạn.</li>
                  <li>Mẹo: Bạn có thể vào tab <a href="#/admin" class="text-primary"><strong>Admin</strong></a> để test tính năng duyệt phiếu &amp; 1-click đăng bán lên kho acc!</li>
                </ul>
              </div>

              <div class="panel-card">
                <h3 class="mb-2">Phiếu đã gửi gần đây (${st.consignments.length})</h3>
                <div style="display:flex; flex-direction:column; gap:10px;">
                  ${st.consignments.map((c) => `
                    <div style="border:1px solid var(--border); border-radius:12px; padding:12px 14px; background:var(--surface-tint);">
                      <div class="flex-between">
                        <strong>${esc(c.id)} • ${c.type === 'CONSIGN' ? 'Ký gửi' : 'Thu mua'}</strong>
                        ${statusBadge(c.status)}
                      </div>
                      <div class="text-muted mt-1" style="font-size:0.84rem;">
                        ${esc(c.server)} • Lv.${c.level} • VIP ${c.vipLevel} • ${c.outfitCount} bộ • <strong>${S.formatVND(c.expectedPrice)}</strong>
                      </div>
                      <div class="mt-1" style="font-size:0.82rem; color:var(--text-muted);">
                        Ghi chú admin: ${esc(c.adminNote || 'Đang chờ xử lý')}
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('consign-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const res = await S.addConsignment(Object.fromEntries(fd.entries()));
      if (!res.ok) return showToast(res.message, 'error');
      showToast(`Đã gửi phiếu ${res.id} lên hệ thống Supabase!`, 'success');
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
          <div class="panel-card mb-3 flex-between">
            <div>
              <h2>${esc(st.user.name)} ${st.user.role === 'ADMIN' ? '<span class="badge badge-vip">ADMIN</span>' : ''}</h2>
              <p class="text-muted" style="margin:4px 0 0;">${st.user.email ? esc(st.user.email) : 'Bạn chưa đăng nhập tài khoản'}</p>
            </div>
            <div class="flex-gap">
              ${st.user.id ? `
                <div style="text-align:right;">
                  <small class="text-muted" style="display:block;">Số dư ví</small>
                  <strong style="font-size:1.3rem; color:var(--primary);">${S.formatVND(st.user.balance)}</strong>
                </div>
                <a href="#/nap-tien" class="btn btn-primary">+ Nạp tiền</a>
                <button class="btn btn-outline" id="logout-btn">Đăng xuất</button>
              ` : `
                <button class="btn btn-primary" id="login-open-btn">Đăng nhập / Đăng ký</button>
              `}
            </div>
          </div>

          <div class="tabs">
            <button class="tab-btn ${profileTab === 'orders' ? 'active' : ''}" data-ptab="orders">Đơn hàng đã mua (${st.orders.length})</button>
            <button class="tab-btn ${profileTab === 'favorites' ? 'active' : ''}" data-ptab="favorites">Yêu thích (${favAccounts.length})</button>
            <button class="tab-btn ${profileTab === 'tx' ? 'active' : ''}" data-ptab="tx">Lịch sử ví (${st.transactions.length})</button>
          </div>

          <div id="profile-tab-content">
            ${profileTab === 'orders' ? (
              st.orders.length ? st.orders.map((o) => `
                <div class="panel-card mb-2">
                  <div class="flex-between">
                    <div>
                      <strong>${esc(o.id)} — ${esc(o.accountCode)}</strong>
                      <div class="text-muted" style="font-size:0.86rem;">${esc(o.accountTitle)} • ${esc(o.createdAt)}</div>
                    </div>
                    <div style="text-align:right;">
                      <span class="badge badge-available">Đã thanh toán</span>
                      <div style="font-weight:800; color:var(--primary); margin-top:4px;">${S.formatVND(o.finalAmount)}</div>
                    </div>
                  </div>
                  <div class="cred-box">
                    <div class="cred-row">
                      <span>Tài khoản game:</span>
                      <span class="cred-val">${esc(o.credentials.username)}</span>
                      <button class="btn btn-sm btn-soft" data-copy="${esc(o.credentials.username)}">Copy</button>
                    </div>
                    <div class="cred-row">
                      <span>Mật khẩu:</span>
                      <span class="cred-val">${esc(o.credentials.password)}</span>
                      <button class="btn btn-sm btn-soft" data-copy="${esc(o.credentials.password)}">Copy</button>
                    </div>
                    <div class="cred-row">
                      <span>Email kèm:</span>
                      <span class="cred-val">${esc(o.credentials.email)}</span>
                    </div>
                  </div>
                </div>
              `).join('') : `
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
            ) : `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Mã GD</th><th>Loại</th><th>Số tiền</th><th>Nội dung</th><th>Thời gian</th></tr></thead>
                  <tbody>
                    ${st.transactions.map((tx) => `
                      <tr>
                        <td><strong>${esc(tx.id)}</strong></td>
                        <td>${tx.type === 'DEPOSIT' ? 'Nạp tiền' : 'Mua acc'}</td>
                        <td style="font-weight:700; color:${tx.amount >= 0 ? 'var(--secondary)' : 'var(--primary)'};">
                          ${tx.amount >= 0 ? '+' : ''}${S.formatVND(tx.amount)}
                        </td>
                        <td>${esc(tx.note)}</td>
                        <td class="text-muted">${esc(tx.createdAt)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `}
          </div>
        </div>
      </section>
    `;

    document.getElementById('login-open-btn')?.addEventListener('click', () => openAuthModal('login'));
    document.getElementById('logout-btn')?.addEventListener('click', async () => {
      await S.signOut();
      showToast('Đã đăng xuất.');
      renderProfile();
    });
    document.querySelectorAll('[data-ptab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        profileTab = btn.getAttribute('data-ptab');
        renderProfile();
      });
    });
    document.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy')));
    });
    bindFavoriteButtons();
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
              ${!st.user.id ? `<button class="btn btn-primary mt-2" id="admin-login-btn">Đăng nhập Admin</button>` : `<a href="#/" class="btn btn-outline mt-2">Về trang chủ</a>`}
            </div>
          </div>
        </section>
      `;
      document.getElementById('admin-login-btn')?.addEventListener('click', () => openAuthModal('login'));
      return;
    }

    const revenue = st.orders.reduce((s, o) => s + o.finalAmount, 0);
    const available = st.accounts.filter((a) => a.status === 'AVAILABLE').length;
    const pendingConsign = st.consignments.filter((c) => c.status === 'PENDING').length;

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>Quản trị shopacctghv (Admin)</h2>
              <p>Thêm/sửa acc, duyệt Thu mua &amp; Ký gửi, cộng/trừ tiền ví thành viên</p>
            </div>
            <button class="btn btn-primary" id="admin-add-acc-btn">+ Đăng acc mới</button>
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
              <div><div class="val">${st.orders.length}</div><div class="lbl">Đơn hàng</div></div>
            </div>
            <div class="stat-card">
              <div class="stat-icon gold">📩</div>
              <div><div class="val">${pendingConsign}</div><div class="lbl">Phiếu ký gửi chờ duyệt</div></div>
            </div>
          </div>

          <div class="tabs">
            <button class="tab-btn ${adminTab === 'accounts' ? 'active' : ''}" data-atab="accounts">Kho acc (${st.accounts.length})</button>
            <button class="tab-btn ${adminTab === 'consignments' ? 'active' : ''}" data-atab="consignments">Thu mua / Ký gửi (${st.consignments.length})</button>
            <button class="tab-btn ${adminTab === 'orders' ? 'active' : ''}" data-atab="orders">Đơn hàng (${st.orders.length})</button>
            <button class="tab-btn ${adminTab === 'users' ? 'active' : ''}" data-atab="users">Người dùng &amp; Ví (${st.adminUsers.length})</button>
          </div>

          ${adminTab === 'accounts' ? `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Mã</th><th>Tiêu đề</th><th>Server</th><th>VIP</th><th>Giá bán</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                <tbody>
                  ${st.accounts.map((a) => `
                    <tr>
                      <td><strong>${esc(a.code)}</strong></td>
                      <td style="max-width:260px;">${esc(a.title)}</td>
                      <td>${esc(a.server.split(' - ')[0])}</td>
                      <td>VIP ${a.vipLevel}</td>
                      <td><strong>${S.formatVND(a.price)}</strong></td>
                      <td>${statusBadge(a.status)}</td>
                      <td>
                        <div class="flex-gap" style="gap:6px;">
                          <button class="btn btn-sm btn-outline" data-edit-acc="${esc(a.id)}">Sửa</button>
                          <button class="btn btn-sm btn-danger" data-del-acc="${esc(a.id)}">Xóa</button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : adminTab === 'consignments' ? `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Mã</th><th>Loại</th><th>Thông số</th><th>Giá mong muốn</th><th>Zalo</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                <tbody>
                  ${st.consignments.map((c) => `
                    <tr>
                      <td><strong>${esc(c.code || c.id)}</strong></td>
                      <td>${c.type === 'CONSIGN' ? 'Ký gửi (10%)' : 'Thu mua'}</td>
                      <td>${esc(c.server)} • Lv.${c.level} • VIP ${c.vipLevel}</td>
                      <td><strong>${S.formatVND(c.expectedPrice)}</strong></td>
                      <td>${esc(c.contactZalo)}</td>
                      <td>${statusBadge(c.status)}</td>
                      <td>
                        <div class="flex-gap" style="gap:6px;">
                          ${c.status !== 'PUBLISHED' ? `<button class="btn btn-sm btn-secondary" data-pub-consign="${esc(c.id)}">Đăng bán ngay</button>` : ''}
                          ${c.status === 'PENDING' ? `<button class="btn btn-sm btn-danger" data-rej-consign="${esc(c.id)}">Từ chối</button>` : ''}
                        </div>
                      </td>
                    </tr>
                  `).join('')}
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
                          <button class="btn btn-sm btn-secondary" data-adj-user="${esc(u.id)}" data-adj-email="${esc(u.email)}" data-adj-bal="${u.balance}">+ / - Tiền</button>
                          ${u.id !== st.user.id ? `<button class="btn btn-sm btn-outline" data-role-user="${esc(u.id)}" data-next-role="${u.role === 'ADMIN' ? 'USER' : 'ADMIN'}">${u.role === 'ADMIN' ? 'Hạ USER' : 'Đặt ADMIN'}</button>` : ''}
                        </div>
                      </td>
                    </tr>
                  `).join('') : `<tr><td colspan="5" style="text-align:center;" class="text-muted">Đang tải danh sách người dùng...</td></tr>`}
                </tbody>
              </table>
            </div>
          ` : `
            ${st.orders.length ? `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Mã đơn</th><th>Acc</th><th>Giảm giá</th><th>Thực thu</th><th>Phương thức</th><th>Thời gian</th></tr></thead>
                  <tbody>
                    ${st.orders.map((o) => `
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
            ` : `<div class="empty-state"><div class="emoji">📋</div><h3>Chưa có đơn hàng nào</h3></div>`}
          `}
        </div>
      </section>
    `;

    document.querySelectorAll('[data-atab]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        adminTab = btn.getAttribute('data-atab');
        if (adminTab === 'users') {
          const res = await S.fetchAdminUsers();
          if (!res.ok) showToast(res.message, 'error');
        }
        renderAdmin();
      });
    });

    document.querySelectorAll('[data-adj-user]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-adj-user');
        const email = btn.getAttribute('data-adj-email');
        const curBal = Number(btn.getAttribute('data-adj-bal'));
        openModal(`
          <div class="modal-head">
            <h3>Điều chỉnh số dư ví</h3>
            <button class="icon-btn" onclick="document.getElementById('modal-backdrop').classList.remove('open')">✕</button>
          </div>
          <p class="text-muted" style="margin-top:0;">Tài khoản: <strong>${esc(email)}</strong> • Hiện có: <strong>${S.formatVND(curBal)}</strong></p>
          <form id="adj-bal-form">
            <div class="field mb-2">
              <label>Số tiền (+ để cộng, - để trừ, VD: 100000 hoặc -50000)</label>
              <input type="number" class="input" name="amount" placeholder="100000" required />
            </div>
            <div class="field mb-3">
              <label>Lý do / Ghi chú</label>
              <input class="input" name="note" placeholder="VD: Cộng tiền nạp tay / Hoàn tiền đơn..." />
            </div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Xác nhận cập nhật</button>
          </form>
        `);
        document.getElementById('adj-bal-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const res = await S.adminAdjustBalance(uid, Number(fd.get('amount')), fd.get('note'));
          if (!res.ok) return showToast(res.message, 'error');
          closeModal();
          showToast(`Đã cập nhật ví thành công! Số dư mới: ${S.formatVND(res.balance)}`, 'success');
          renderAdmin();
        });
      });
    });

    document.querySelectorAll('[data-role-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = btn.getAttribute('data-role-user');
        const nextRole = btn.getAttribute('data-next-role');
        const res = await S.adminSetRole(uid, nextRole);
        showToast(res.ok ? `Đã đổi quyền thành ${nextRole}.` : res.message, res.ok ? 'success' : 'error');
        renderAdmin();
      });
    });

    document.getElementById('admin-add-acc-btn').addEventListener('click', () => openAccountModal(null));
    document.querySelectorAll('[data-edit-acc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const acc = S.getState().accounts.find((a) => a.id === btn.getAttribute('data-edit-acc'));
        openAccountModal(acc);
      });
    });
    document.querySelectorAll('[data-del-acc]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await S.deleteAccount(btn.getAttribute('data-del-acc'));
        showToast(res.ok ? 'Đã xóa tài khoản khỏi Supabase.' : res.message, res.ok ? 'success' : 'error');
        renderAdmin();
      });
    });
    document.querySelectorAll('[data-pub-consign]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await S.publishFromConsignment(btn.getAttribute('data-pub-consign'));
        showToast(res.ok ? `Đã đăng bán thành công với mã ${res.code}!` : res.message, res.ok ? 'success' : 'error');
        renderAdmin();
      });
    });
    document.querySelectorAll('[data-rej-consign]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await S.updateConsignmentStatus(btn.getAttribute('data-rej-consign'), 'REJECTED', 'Không đạt tiêu chí liên kết sạch.');
        showToast(res.ok ? 'Đã từ chối phiếu.' : res.message, res.ok ? 'info' : 'error');
        renderAdmin();
      });
    });
  }

  function openAccountModal(acc) {
    const isEdit = Boolean(acc);
    openModal(`
      <div class="modal-head">
        <h3>${isEdit ? 'Sửa tài khoản ' + esc(acc.code) : 'Đăng tài khoản mới'}</h3>
        <button class="icon-btn" onclick="document.getElementById('modal-backdrop').classList.remove('open')">✕</button>
      </div>
      <form id="admin-acc-form">
        <div class="field mb-2">
          <label>Tiêu đề hiển thị</label>
          <input class="input" name="title" value="${esc(acc?.title || '')}" placeholder="VD: VIP 6 S1 • 15 Bộ Hoa Hiếm" required />
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field">
            <label>Danh mục</label>
            <select class="select" name="categoryId">
              ${SEED.categories.map((c) => `<option value="${c.id}" ${acc?.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Server</label>
            <select class="select" name="server">
              ${SEED.servers.map((sv) => `<option value="${esc(sv)}" ${acc?.server === sv ? 'selected' : ''}>${esc(sv)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field">
            <label>Giá bán (VNĐ)</label>
            <input type="number" class="input" name="price" value="${acc?.price || 350000}" required />
          </div>
          <div class="field">
            <label>Trạng thái</label>
            <select class="select" name="status">
              <option value="AVAILABLE" ${acc?.status === 'AVAILABLE' ? 'selected' : ''}>Còn hàng</option>
              <option value="RESERVED" ${acc?.status === 'RESERVED' ? 'selected' : ''}>Đang giữ chỗ</option>
              <option value="SOLD" ${acc?.status === 'SOLD' ? 'selected' : ''}>Đã bán</option>
            </select>
          </div>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field"><label>Level</label><input type="number" class="input" name="level" value="${acc?.level || 45}" /></div>
          <div class="field"><label>VIP</label><input type="number" class="input" name="vipLevel" value="${acc?.vipLevel || 4}" /></div>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field"><label>Số bộ trang phục</label><input type="number" class="input" name="outfitCount" value="${acc?.outfitCount || 10}" /></div>
          <div class="field"><label>Kim nguyên bảo</label><input type="number" class="input" name="gems" value="${acc?.gems || 5000}" /></div>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field">
            <label>Liên kết</label>
            <select class="select" name="bindType">
              <option value="Trắng thông tin" ${acc?.bindType === 'Trắng thông tin' ? 'selected' : ''}>Trắng thông tin</option>
              <option value="Full Gmail phụ" ${acc?.bindType === 'Full Gmail phụ' ? 'selected' : ''}>Full Gmail phụ</option>
            </select>
          </div>
          <div class="field">
            <label>Ảnh bìa mẫu</label>
            <select class="select" name="image">
              <option value="assets/hero-garden.svg">Khu vườn sáng</option>
              <option value="assets/acc-vip-garden.svg">Vườn Sen Vàng VIP</option>
              <option value="assets/acc-outfit-collection.svg">Tủ đồ Trang Phục Hoa</option>
            </select>
          </div>
        </div>
        <div class="form-grid-2 mb-2">
          <div class="field"><label>Tài khoản bàn giao</label><input class="input" name="username" value="${esc(acc?.credentials?.username || '')}" placeholder="user_tghv" /></div>
          <div class="field"><label>Mật khẩu bàn giao</label><input class="input" name="password" value="${esc(acc?.credentials?.password || '')}" placeholder="Pass@2026" /></div>
        </div>
        <div class="field mb-3">
          <label>Mô tả</label>
          <textarea class="textarea" name="description">${esc(acc?.description || '')}</textarea>
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">${isEdit ? 'Lưu thay đổi' : 'Đăng bán ngay'}</button>
      </form>
    `, true);

    document.getElementById('admin-acc-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target).entries());
      if (isEdit) data.id = acc.id;
      const res = await S.saveAccount(data);
      if (!res.ok) return showToast(res.message, 'error');
      closeModal();
      showToast(isEdit ? 'Đã cập nhật tài khoản trên Supabase.' : 'Đã đăng tài khoản mới lên Supabase!', 'success');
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
              <li>Vào <a href="#/tai-khoan" class="text-primary"><strong>Kho acc</strong></a>, lọc theo server / VIP / trang phục / giá và bấm xem chi tiết.</li>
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

          <div class="panel-card">
            <h3>3. Chính sách bảo hành &amp; Ký gửi</h3>
            <ul class="text-muted mt-2" style="line-height:1.85;">
              <li><strong>Bảo hành sai mô tả:</strong> Hoàn 100% giá trị đơn vào ví nếu tài khoản không đúng thông tin shop đăng.</li>
              <li><strong>Bảo hành tranh chấp:</strong> Hỗ trợ xử lý &amp; hoàn tiền nếu tài khoản bị thu hồi do lỗi từ phía người bán cũ.</li>
              <li><strong>Phí ký gửi:</strong> 10% trên giá bán thành công, thanh toán cho người gửi sau khi hoàn tất bàn giao.</li>
            </ul>
          </div>
        </div>
      </section>
    `;
  }

  function bindFavoriteButtons() {
    document.querySelectorAll('[data-fav]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const added = S.toggleFavorite(btn.getAttribute('data-fav'));
        btn.classList.toggle('active', added);
        btn.textContent = added ? '♥' : '♡';
        showToast(added ? 'Đã thêm vào yêu thích.' : 'Đã bỏ yêu thích.');
      });
    });
  }

  // ---------- Router ----------
  function render() {
    const { path, params } = getCurrentRoute();
    updateHeader();

    if (path === '/' || path === '') return renderHome();
    if (path === '/tai-khoan') return renderCatalog(params);
    if (path.startsWith('/tai-khoan/')) {
      activeGalleryIdx = 0;
      return renderDetail(path.replace('/tai-khoan/', ''));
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
        <button class="icon-btn" onclick="document.getElementById('modal-backdrop').classList.remove('open')">✕</button>
      </div>
      <form id="auth-form">
        ${!isLogin ? `
          <div class="field mb-2">
            <label>Tên hiển thị</label>
            <input class="input" name="fullName" placeholder="VD: Ngọc Anh" required />
          </div>
        ` : ''}
        <div class="field mb-2">
          <label>Email</label>
          <input type="email" class="input" name="email" placeholder="ban@example.com" required />
        </div>
        <div class="field mb-3">
          <label>Mật khẩu</label>
          <input type="password" class="input" name="password" minlength="6" placeholder="Ít nhất 6 ký tự" required />
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%;">
          ${isLogin ? 'Đăng nhập' : 'Tạo tài khoản'}
        </button>
      </form>
      <div class="mt-3" style="text-align:center; font-size:0.86rem;">
        ${isLogin
          ? 'Chưa có tài khoản? <a href="javascript:void(0)" id="switch-auth" class="text-primary"><strong>Đăng ký ngay</strong></a>'
          : 'Đã có tài khoản? <a href="javascript:void(0)" id="switch-auth" class="text-primary"><strong>Đăng nhập</strong></a>'}
      </div>
    `);
    document.getElementById('switch-auth').addEventListener('click', () => openAuthModal(isLogin ? 'signup' : 'login'));
    document.getElementById('auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const res = isLogin
        ? await S.signIn(fd.get('email'), fd.get('password'))
        : await S.signUp(fd.get('email'), fd.get('password'), fd.get('fullName'));
      showToast(res.message, res.ok ? 'success' : 'error');
      if (res.ok) {
        closeModal();
        updateHeader();
        render();
      }
    });
  }

  // Global bindings
  document.getElementById('header-wallet-btn').addEventListener('click', () => navigate('#/nap-tien'));
  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    document.getElementById('mobile-nav').classList.toggle('open');
  });
  document.getElementById('footer-reset-demo')?.addEventListener('click', async () => {
    await S.refresh();
    showToast('Đã đồng bộ lại dữ liệu từ Supabase.', 'success');
    render();
  });

  S.subscribe(() => {
    updateHeader();
  });
  window.addEventListener('hashchange', render);
  render();
  S.init().then(() => render());
})();
