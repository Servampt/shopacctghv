// =========================================================
// shopacctghv — Contact, Social & Community Hub Module
// Tự ẩn link rỗng, tuyệt đối không sinh URL giả.
// Idempotent floating widget + click-outside / ESC close.
// =========================================================

(function () {
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function safeUrl(u) {
    const val = String(u || '').trim();
    if (!val) return '';
    if (/^https?:\/\//i.test(val) || /^tel:/i.test(val)) return val;
    return '';
  }

  function getContact() {
    const st = window.TGHVStore?.getState?.();
    return Object.assign({}, window.SHOP_CONTACT || {}, st?.settings?.contact || {});
  }

  const ICONS = {
    zalo: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
    fb: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>',
    msg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a10 10 0 0 0-8.4 15.4L2 22l4.8-1.5A10 10 0 1 0 12 2z"/><path d="M8 13l3-3 2 2 3-3"/></svg>',
    group: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    social: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
    shield: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>'
  };

  let savedOpenModal = null;
  let globalListenersBound = false;

  function getActiveLinks() {
    const c = getContact();
    const list = [
      { key: 'zaloUrl', label: 'Chat Zalo Admin', url: safeUrl(c.zaloUrl), icon: ICONS.zalo, desc: 'Tư vấn & kiểm tra acc nhanh' },
      { key: 'messengerUrl', label: 'Messenger Fanpage', url: safeUrl(c.messengerUrl), icon: ICONS.msg, desc: 'Nhắn tin trực tiếp qua FB' },
      { key: 'fanpageUrl', label: 'Fanpage Facebook', url: safeUrl(c.fanpageUrl), icon: ICONS.fb, desc: 'Cập nhật acc mới & deal' },
      { key: 'adminFbUrl', label: 'Facebook Admin', url: safeUrl(c.adminFbUrl), icon: ICONS.fb, desc: 'Xác minh chính chủ giao dịch' },
      { key: 'zaloGroupUrl', label: 'Nhóm Zalo săn deal', url: safeUrl(c.zaloGroupUrl), icon: ICONS.group, desc: 'Nhận thông báo Flash Sale' },
      { key: 'fbGroupUrl', label: 'Group Facebook cộng đồng', url: safeUrl(c.fbGroupUrl), icon: ICONS.group, desc: 'Giao lưu Thế Giới Hoa Viên' },
      { key: 'tiktokUrl', label: 'TikTok', url: safeUrl(c.tiktokUrl), icon: ICONS.social, desc: 'Video review acc thực tế' },
      { key: 'youtubeUrl', label: 'YouTube', url: safeUrl(c.youtubeUrl), icon: ICONS.social, desc: 'Clip show tủ đồ & vườn' },
      { key: 'discordUrl', label: 'Discord', url: safeUrl(c.discordUrl), icon: ICONS.social, desc: 'Cộng đồng Discord' },
      { key: 'telegramUrl', label: 'Telegram', url: safeUrl(c.telegramUrl), icon: ICONS.social, desc: 'Kênh thông báo nhanh' }
    ];
    return list.filter((x) => Boolean(x.url));
  }

  function renderCommunitySection() {
    const c = getContact();
    const links = getActiveLinks();
    if (!links.length) {
      return `
        <div class="community-card">
          <div>
            <span class="badge badge-available mb-2">Kênh chính thức</span>
            <h3>Kênh liên hệ &amp; Cộng đồng shopacctghv</h3>
            <p class="text-muted mt-1" style="margin-bottom:0;">
              Giờ hỗ trợ: <strong>${esc(c.workingHours || '08:00 – 23:30')}</strong>. Admin có thể gắn link Facebook / Zalo thật trong <strong>Admin → Cấu hình &amp; Liên hệ</strong>.
            </p>
          </div>
          <a href="#/huong-dan" class="btn btn-outline btn-sm">Xem chính sách an toàn</a>
        </div>
      `;
    }
    return `
      <div class="section-head">
        <div>
          <h2>Kênh liên hệ &amp; Cộng đồng chính thức</h2>
          <p>Giờ hỗ trợ: <strong>${esc(c.workingHours || '08:00 – 23:30')}</strong>${c.hotline ? ` • Hotline: <strong>${esc(c.hotline)}</strong>` : ''}</p>
        </div>
      </div>
      <div class="community-grid">
        ${links.map((l) => `
          <a class="community-item" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
            <span class="community-icon">${l.icon}</span>
            <div>
              <strong>${esc(l.label)}</strong>
              <small>${esc(l.desc)}</small>
            </div>
          </a>
        `).join('')}
      </div>
      <div class="demo-note mt-2">
        <strong>Lưu ý phòng tránh giả mạo:</strong> Chỉ giao dịch qua đúng các đường dẫn Facebook / Zalo hiển thị tại website chính thức <strong>shopacctghv</strong>.
      </div>
    `;
  }

  function renderFooterLinks() {
    const el = document.getElementById('footer-contact-links');
    if (!el) return;
    const c = getContact();
    const links = getActiveLinks().slice(0, 5);
    if (!links.length) {
      el.innerHTML = `<span class="text-muted">Hỗ trợ: ${esc(c.workingHours || '08:00 – 23:30')}</span>`;
      return;
    }
    el.innerHTML = links
      .map((l) => `<a class="footer-social-pill" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${l.icon}<span>${esc(l.label)}</span></a>`)
      .join('');
  }

  function closeFloatingMenu() {
    const menu = document.getElementById('contact-menu');
    const fab = document.getElementById('contact-fab-btn');
    if (menu) menu.classList.remove('open');
    if (fab) fab.setAttribute('aria-expanded', 'false');
  }

  function renderFloatingWidgetMenu() {
    const menu = document.getElementById('contact-menu');
    if (!menu) return;
    const links = getActiveLinks();
    const c = getContact();
    menu.innerHTML = `
      <div class="contact-menu-head">
        <strong>Hỗ trợ shopacctghv</strong>
        <small>${esc(c.workingHours || '08:00 – 23:30')}${c.hotline ? ` • ${esc(c.hotline)}` : ''}</small>
      </div>
      ${links.length ? links.slice(0, 6).map((l) => `
        <a class="contact-menu-item" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
          <span>${l.icon}</span>
          <span>${esc(l.label)}</span>
        </a>
      `).join('') : `
        <button type="button" class="contact-menu-item" id="contact-empty-info">
          <span>${ICONS.shield}</span>
          <span>Hướng dẫn cấu hình link FB/Zalo</span>
        </button>
      `}
      <a class="contact-menu-item" href="#/ho-so">
        <span>${ICONS.shield}</span>
        <span>Bảo hành &amp; Hỗ trợ đơn hàng</span>
      </a>
    `;

    menu.querySelectorAll('a.contact-menu-item').forEach((a) => {
      a.addEventListener('click', closeFloatingMenu);
    });
    document.getElementById('contact-empty-info')?.addEventListener('click', () => {
      closeFloatingMenu();
      if (typeof savedOpenModal === 'function') {
        savedOpenModal(`
          <div class="modal-head">
            <h3>Cấu hình kênh liên hệ</h3>
            <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
          </div>
          <p class="text-muted">Hiện chưa gắn đường dẫn Facebook / Zalo thật. Để đảm bảo uy tín, hệ thống không hiển thị link giả.</p>
          <p class="text-muted">Admin có thể cập nhật tại <strong>Admin → Cấu hình &amp; Liên hệ</strong> hoặc sửa file <code>js/config.js</code>.</p>
          <div class="flex-gap mt-3"><a href="#/admin" class="btn btn-primary" data-close-modal>Mở trang Admin</a><button class="btn btn-outline" type="button" data-close-modal>Đóng</button></div>
        `);
      }
    });
  }

  function mountFloatingWidget(openModal) {
    if (typeof openModal === 'function') savedOpenModal = openModal;

    let root = document.getElementById('contact-fab-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'contact-fab-root';
      root.className = 'contact-fab-root';
      root.innerHTML = `
        <div class="contact-menu" id="contact-menu" aria-label="Kênh hỗ trợ"></div>
        <button type="button" class="contact-fab" id="contact-fab-btn" aria-label="Mở kênh liên hệ hỗ trợ" aria-expanded="false">
          ${ICONS.zalo}
        </button>
      `;
      document.body.appendChild(root);

      const fab = document.getElementById('contact-fab-btn');
      const menu = document.getElementById('contact-menu');
      fab.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = !menu.classList.contains('open');
        menu.classList.toggle('open', open);
        fab.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      menu.addEventListener('click', (e) => e.stopPropagation());
    }

    if (!globalListenersBound) {
      globalListenersBound = true;
      document.addEventListener('click', closeFloatingMenu);
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeFloatingMenu();
      });
    }

    renderFloatingWidgetMenu();
  }

  function renderAccountContactButtons(acc, copyText) {
    const c = getContact();
    const zalo = safeUrl(c.zaloUrl);
    const msg = safeUrl(c.messengerUrl) || safeUrl(c.fanpageUrl);
    const shareText = `Acc ${acc.code} - ${acc.title} - Giá ${window.TGHVStore.formatVND(acc.effectivePrice || acc.price)} - ${location.href}`;
    const fbShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(location.href)}`;

    const html = `
      ${(zalo || msg) ? `
        <div class="flex-gap mt-2" style="width:100%;">
          ${zalo ? `<a class="btn btn-secondary btn-sm" style="flex:1;" href="${esc(zalo)}" target="_blank" rel="noopener noreferrer" data-ask-copy="${esc(shareText)}">Chat Zalo hỏi acc</a>` : ''}
          ${msg ? `<a class="btn btn-outline btn-sm" style="flex:1;" href="${esc(msg)}" target="_blank" rel="noopener noreferrer" data-ask-copy="${esc(shareText)}">Nhắn Messenger</a>` : ''}
        </div>
      ` : ''}
      <div class="flex-gap mt-1" style="width:100%;">
        <button class="btn btn-soft btn-sm" type="button" style="flex:1;" data-copy-share="${esc(shareText)}">Copy tin rao acc</button>
        <a class="btn btn-outline btn-sm" href="${esc(fbShareUrl)}" target="_blank" rel="noopener noreferrer">Chia sẻ FB</a>
      </div>
    `;
    return {
      html,
      bind(scope) {
        scope.querySelectorAll('[data-ask-copy]').forEach((el) => {
          el.addEventListener('click', () => {
            copyText(el.getAttribute('data-ask-copy'), 'Đã copy mã acc — hãy dán vào tin nhắn');
          });
        });
        scope.querySelectorAll('[data-copy-share]').forEach((el) => {
          el.addEventListener('click', () => {
            copyText(el.getAttribute('data-copy-share'), 'Đã copy thông tin rao acc');
          });
        });
      }
    };
  }

  window.TGHVContact = {
    getContact,
    getActiveLinks,
    renderCommunitySection,
    renderFooterLinks,
    renderFloatingWidgetMenu,
    closeFloatingMenu,
    mountFloatingWidget,
    renderAccountContactButtons
  };
})();
