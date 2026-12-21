// =========================================================
// shopacctghv — Cozy Winter Botanical / Boutique Noel Theme
// Default: ON • Lightweight 60fps Canvas Snowfall (0 DOM churn)
// Respects prefers-reduced-motion & document.hidden
// =========================================================

(function () {
  const THEME_KEY = 'shopacctghv_xmas_theme_v1';
  const SNOW_KEY = 'shopacctghv_xmas_snow_v1';
  const BANNER_DISMISS_KEY = 'shopacctghv_xmas_banner_closed_v1';

  let rafId = null;
  let canvas = null;
  let ctx = null;
  let flakes = [];
  let resizeTimer = null;

  function loadBool(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      if (v === null) return fallback;
      return v === '1';
    } catch {
      return fallback;
    }
  }

  function saveBool(key, val) {
    try { localStorage.setItem(key, val ? '1' : '0'); } catch {}
  }

  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  let themeEnabled = loadBool(THEME_KEY, true);
  let snowEnabled = loadBool(SNOW_KEY, true);

  function syncBodyClasses() {
    document.body.classList.toggle('theme-christmas', themeEnabled);
    document.body.classList.toggle('xmas-snow-off', !snowEnabled || !themeEnabled);
  }

  function injectAnnouncementBar() {
    if (document.getElementById('xmas-announce-bar')) return;
    if (loadBool(BANNER_DISMISS_KEY, false)) return;
    const header = document.querySelector('.site-header');
    if (!header || !header.parentNode) return;

    const bar = document.createElement('div');
    bar.id = 'xmas-announce-bar';
    bar.className = 'xmas-announce';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Thông báo Giáng Sinh');
    bar.innerHTML = `
      <div class="container xmas-announce-inner">
        <span>🎄 <strong>Mùa Giáng Sinh 2026</strong> — Săn Deal Hoa Tuyết, Mở Túi Mù &amp; Quay Vòng Quay Noel ngay tại <strong>shopacctghv</strong></span>
        <a href="#/san-deal" class="xmas-announce-link">Xem ưu đãi →</a>
        <button type="button" class="xmas-announce-close" id="xmas-announce-close" aria-label="Đóng thông báo">×</button>
      </div>
    `;
    header.parentNode.insertBefore(bar, header);

    document.getElementById('xmas-announce-close')?.addEventListener('click', () => {
      saveBool(BANNER_DISMISS_KEY, true);
      bar.remove();
    });
  }

  function injectGarland() {
    const header = document.querySelector('.site-header');
    if (!header || document.getElementById('xmas-garland')) return;

    const garland = document.createElement('div');
    garland.id = 'xmas-garland';
    garland.className = 'xmas-garland';
    garland.setAttribute('aria-hidden', 'true');
    // Minimal delicate fairy light bulbs SVG repeating gently
    garland.innerHTML = `
      <svg viewBox="0 0 1200 18" preserveAspectRatio="none" width="1200" height="18">
        <path d="M0,2 Q75,14 150,3 T300,3 T450,3 T600,3 T750,3 T900,3 T1050,3 T1200,2" fill="none" stroke="rgba(31,79,60,0.38)" stroke-width="1.4"/>
        <g class="xmas-bulb-group">
          <circle cx="75" cy="9" r="3" fill="#e9c46a" class="xmas-bulb b1"/>
          <circle cx="150" cy="4" r="2.6" fill="#c85360" class="xmas-bulb b2"/>
          <circle cx="225" cy="9" r="3" fill="#f7e2a8" class="xmas-bulb b3"/>
          <circle cx="300" cy="4" r="2.6" fill="#4f8b70" class="xmas-bulb b1"/>
          <circle cx="375" cy="9" r="3" fill="#e9c46a" class="xmas-bulb b2"/>
          <circle cx="450" cy="4" r="2.6" fill="#c85360" class="xmas-bulb b3"/>
          <circle cx="525" cy="9" r="3" fill="#f7e2a8" class="xmas-bulb b1"/>
          <circle cx="600" cy="4" r="2.6" fill="#4f8b70" class="xmas-bulb b2"/>
          <circle cx="675" cy="9" r="3" fill="#e9c46a" class="xmas-bulb b3"/>
          <circle cx="750" cy="4" r="2.6" fill="#c85360" class="xmas-bulb b1"/>
          <circle cx="825" cy="9" r="3" fill="#f7e2a8" class="xmas-bulb b2"/>
          <circle cx="900" cy="4" r="2.6" fill="#4f8b70" class="xmas-bulb b3"/>
          <circle cx="975" cy="9" r="3" fill="#e9c46a" class="xmas-bulb b1"/>
          <circle cx="1050" cy="4" r="2.6" fill="#c85360" class="xmas-bulb b2"/>
          <circle cx="1125" cy="9" r="3" fill="#f7e2a8" class="xmas-bulb b3"/>
        </g>
      </svg>
    `;
    header.appendChild(garland);
  }

  function injectBrandHolly() {
    document.querySelectorAll('.brand-mark').forEach((mark) => {
      if (mark.querySelector('.xmas-holly')) return;
      const holly = document.createElement('span');
      holly.className = 'xmas-holly';
      holly.setAttribute('aria-hidden', 'true');
      holly.innerHTML = `<svg width="16" height="16" viewBox="0 0 20 20" fill="none">
        <path d="M9 10 C4 9, 2 5, 5 3 C7 5, 8 7, 9 10Z" fill="#2f6f54"/>
        <path d="M11 10 C16 9, 18 5, 15 3 C13 5, 12 7, 11 10Z" fill="#1f4f3c"/>
        <circle cx="10" cy="10.5" r="2.3" fill="#c43445"/>
        <circle cx="7.8" cy="12" r="1.7" fill="#a82838"/>
        <circle cx="12.2" cy="12" r="1.7" fill="#a82838"/>
      </svg>`;
      mark.appendChild(holly);
    });
  }

  function createFlakes() {
    const isMobile = window.innerWidth <= 640;
    const count = isMobile ? 12 : 26;
    const w = window.innerWidth;
    const h = window.innerHeight;
    flakes = Array.from({ length: count }).map(() => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 2.4 + 1.1,
      vy: Math.random() * 0.45 + 0.25,
      vx: Math.random() * 0.28 - 0.14,
      alpha: Math.random() * 0.42 + 0.22,
      sway: Math.random() * Math.PI * 2
    }));
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawSnow() {
    if (!canvas || !ctx || document.hidden || !themeEnabled || !snowEnabled || reducedMotion()) {
      rafId = null;
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.sway += 0.012;
      f.y += f.vy;
      f.x += f.vx + Math.sin(f.sway) * 0.18;

      if (f.y > h + 6) { f.y = -6; f.x = Math.random() * w; }
      if (f.x > w + 6) f.x = -6;
      if (f.x < -6) f.x = w + 6;

      ctx.beginPath();
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle champagne glint on larger flakes
      if (f.r > 2.6) {
        ctx.beginPath();
        ctx.fillStyle = `rgba(201, 149, 53, ${f.alpha * 0.35})`;
        ctx.arc(f.x, f.y, f.r * 1.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    rafId = requestAnimationFrame(drawSnow);
  }

  function startSnow() {
    if (reducedMotion() || !themeEnabled || !snowEnabled) {
      stopSnow();
      return;
    }
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'xmas-snow-canvas';
      canvas.className = 'xmas-snow-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      ctx = canvas.getContext('2d');
      resizeCanvas();
      createFlakes();

      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          resizeCanvas();
          createFlakes();
        }, 200);
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopSnow();
        else if (themeEnabled && snowEnabled && !reducedMotion()) startSnow();
      });
    }
    canvas.style.display = 'block';
    if (!rafId) rafId = requestAnimationFrame(drawSnow);
  }

  function stopSnow() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (canvas && ctx) {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      canvas.style.display = 'none';
    }
  }

  function renderFooterControls() {
    const slot = document.getElementById('footer-theme-controls');
    if (!slot) return;
    slot.innerHTML = `
      <button type="button" class="xmas-toggle-pill ${themeEnabled ? 'active' : ''}" id="toggle-xmas-theme">
        ${themeEnabled ? '🎄 Chế độ Noel: Bật' : '🌿 Chế độ Noel: Tắt'}
      </button>
      ${themeEnabled ? `
        <button type="button" class="xmas-toggle-pill ${snowEnabled ? 'active' : ''}" id="toggle-xmas-snow">
          ${snowEnabled ? '❄️ Tuyết rơi: Bật' : '❄️ Tuyết rơi: Tắt'}
        </button>
      ` : ''}
    `;
    document.getElementById('toggle-xmas-theme')?.addEventListener('click', () => toggleTheme());
    document.getElementById('toggle-xmas-snow')?.addEventListener('click', () => toggleSnow());
  }

  function toggleTheme(force) {
    themeEnabled = typeof force === 'boolean' ? force : !themeEnabled;
    saveBool(THEME_KEY, themeEnabled);
    syncBodyClasses();
    if (themeEnabled) {
      startSnow();
    } else {
      stopSnow();
    }
    renderFooterControls();
    window.dispatchEvent(new CustomEvent('tghv:themechange', { detail: { christmas: themeEnabled, snow: snowEnabled } }));
  }

  function toggleSnow(force) {
    snowEnabled = typeof force === 'boolean' ? force : !snowEnabled;
    saveBool(SNOW_KEY, snowEnabled);
    syncBodyClasses();
    if (snowEnabled && themeEnabled) startSnow();
    else stopSnow();
    renderFooterControls();
  }

  function mount() {
    syncBodyClasses();
    injectAnnouncementBar();
    injectGarland();
    injectBrandHolly();
    renderFooterControls();
    if (themeEnabled && snowEnabled) startSnow();
  }

  window.TGHVChristmas = {
    mount,
    toggleTheme,
    toggleSnow,
    renderFooterControls,
    isEnabled: () => themeEnabled,
    isSnowEnabled: () => snowEnabled
  };
})();
