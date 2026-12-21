// =========================================================
// shopacctghv — Lucky Wheel Module (SVG 60fps + Server RPC)
// Random hoàn toàn phía PostgreSQL RPC spin_lucky_wheel().
// Hỗ trợ theme Giáng Sinh & prefers-reduced-motion.
// =========================================================

(function () {
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  let currentRotation = 0;
  let spinning = false;
  let soundOn = true;

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function playTickSound() {
    if (!soundOn) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
    } catch {}
  }

  function buildWheelSvg(prizes) {
    const n = prizes.length || 1;
    const isXmas = document.body.classList.contains('theme-christmas');
    const cx = 180;
    const cy = 180;
    const r = 164;
    const sliceAngle = (2 * Math.PI) / n;

    const xmasPalette = [
      { bg: '#edf4f0', fg: '#1f4f3c' },
      { bg: '#fae8ea', fg: '#7c1c28' },
      { bg: '#faf1de', fg: '#6b480a' },
      { bg: '#1f4f3c', fg: '#fdfaf6' },
      { bg: '#fdfaf6', fg: '#2b211e' },
      { bg: '#a82838', fg: '#fdfaf6' }
    ];

    const fontSize = n >= 10 ? 9.5 : n >= 8 ? 10.5 : 11.5;

    const slices = prizes.map((p, i) => {
      const a0 = i * sliceAngle - Math.PI / 2;
      const a1 = a0 + sliceAngle;
      const x0 = cx + r * Math.cos(a0);
      const y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1);
      const y1 = cy + r * Math.sin(a1);
      const large = sliceAngle > Math.PI ? 1 : 0;
      const mid = a0 + sliceAngle / 2;
      const tx = cx + r * 0.62 * Math.cos(mid);
      const ty = cy + r * 0.62 * Math.sin(mid);
      const deg = (mid * 180) / Math.PI;

      const xColor = xmasPalette[i % xmasPalette.length];
      const bg = isXmas ? xColor.bg : (p.color || (i % 2 === 0 ? '#e9f3ec' : '#fcecf1'));
      const fg = isXmas ? xColor.fg : '#2c201e';
      const rawLabel = String(p.label || '');
      const label = rawLabel.length > 14 ? rawLabel.slice(0, 13) + '…' : rawLabel;
      const scaledSize = label.length > 11 ? Math.max(8.5, fontSize - 1.5) : fontSize;

      return `
        <path d="M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z"
              fill="${esc(bg)}" stroke="#ffffff" stroke-width="2.5"></path>
        <text x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" fill="${esc(fg)}" font-size="${scaledSize}" font-weight="700"
              text-anchor="middle" dominant-baseline="middle"
              transform="rotate(${deg.toFixed(1)} ${tx.toFixed(2)} ${ty.toFixed(2)})">${esc(label)}</text>
      `;
    }).join('');

    const centerBadge = isXmas
      ? `<circle cx="${cx}" cy="${cy}" r="31" fill="#a82838" stroke="#c99535" stroke-width="3.5"></circle>
         <circle cx="${cx}" cy="${cy}" r="25" fill="#fdfaf6"></circle>
         <path d="M174 176 c3-6 9-6 12 0 M180 170 v4" stroke="#1f4f3c" stroke-width="2" fill="none" stroke-linecap="round"/>
         <text x="${cx}" y="${cy + 5}" text-anchor="middle" dominant-baseline="middle" font-size="9.5" font-weight="800" fill="#1f4f3c">NOEL</text>`
      : `<circle cx="${cx}" cy="${cy}" r="28" fill="#ffffff" stroke="#d4a24c" stroke-width="3"></circle>
         <text x="${cx}" y="${cy + 1}" text-anchor="middle" dominant-baseline="middle" font-size="11" font-weight="800" fill="#3f6e50">QUAY</text>`;

    return `
      <svg viewBox="0 0 360 360" width="360" height="360" class="wheel-svg" id="wheel-svg">
        <circle cx="${cx}" cy="${cy}" r="${r + 10}" fill="${isXmas ? '#faf1de' : '#fbf3e2'}" stroke="${isXmas ? '#c99535' : '#d4a24c'}" stroke-width="5"></circle>
        ${isXmas ? `<circle cx="${cx}" cy="${cy}" r="${r + 4}" fill="none" stroke="#a82838" stroke-width="1.5" stroke-dasharray="6 6"></circle>` : ''}
        ${slices}
        ${centerBadge}
      </svg>
    `;
  }

  function render({ appEl, S, showToast, openModal, openAuthModal }) {
    const st = S.getState();
    const isXmas = document.body.classList.contains('theme-christmas');

    if (!st.v2Ready) {
      appEl.innerHTML = `
        <section class="section">
          <div class="container" style="max-width:720px;">
            <div class="empty-state">
              <div class="emoji">${isXmas ? '🎄' : '🎡'}</div>
              <h3>Vòng Quay May Mắn đang chờ đồng bộ dữ liệu V2</h3>
              <p>Admin vui lòng chạy file <code>supabase/migration_v2_features.sql</code> trong Supabase SQL Editor để bật Vòng Quay May Mắn và Điểm Danh.</p>
              <a href="#/" class="btn btn-primary mt-2">Về trang chủ</a>
            </div>
          </div>
        </section>
      `;
      return;
    }

    const prizes = st.wheelPrizes.length ? st.wheelPrizes : [];
    const totalWeight = prizes.reduce((s, p) => s + Math.max(0, Number(p.weight) || 0), 0);
    const canSpin = prizes.length > 0 && totalWeight > 0;
    const econ = st.settings.economy || {};
    const walletEnabled = Boolean(econ.wheel_wallet_enabled);
    const ticketPrice = Number(econ.wheel_ticket_price) || 15000;
    const myLogs = st.userWheelLogs || [];

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>${isXmas ? '🎄 Vòng Quay Giáng Sinh' : 'Vòng Quay May Mắn Hoa Viên'}</h2>
              <p>Kết quả được quay minh bạch 100% trên server Supabase • <strong>Tồn kho &amp; tỷ lệ công khai</strong></p>
            </div>
            <div class="flex-gap">
              <span class="badge badge-available">Vé quay: <strong class="tabular">${st.user.spinTickets || 0}</strong></span>
              <span class="badge badge-vip">Hoa Xu: <strong class="tabular">${st.user.rewardPoints || 0}</strong></span>
              <button type="button" class="btn btn-outline btn-sm" id="wheel-sound-btn">${soundOn ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}</button>
            </div>
          </div>

          <div class="two-col">
            <div class="panel-card" style="text-align:center;">
              <div class="wheel-stage">
                <div class="wheel-pointer" aria-hidden="true">▼</div>
                <div class="wheel-rotator" id="wheel-rotator" style="transform: rotate(${currentRotation}deg);">
                  ${prizes.length ? buildWheelSvg(prizes) : '<p class="text-muted">Chưa có ô thưởng nào.</p>'}
                </div>
              </div>

              ${!canSpin ? `<div class="demo-note mt-2">Vòng quay hiện đang tạm ngưng (chưa có ô thưởng khả dụng hoặc tổng trọng số = 0).</div>` : ''}

              <div class="flex-gap mt-3" style="justify-content:center;">
                <button type="button" class="btn btn-secondary btn-lg" id="spin-ticket-1" ${(spinning || !canSpin) ? 'disabled' : ''}>
                  Quay bằng Vé (x1)
                </button>
                ${walletEnabled ? `
                  <button type="button" class="btn btn-primary" id="spin-wallet-1" ${(spinning || !canSpin) ? 'disabled' : ''}>
                    Quay bằng Ví • <span class="tabular">${S.formatVND(ticketPrice)}</span>
                  </button>
                  <button type="button" class="btn btn-outline" id="spin-wallet-5" ${(spinning || !canSpin) ? 'disabled' : ''}>
                    Quay x5 • <span class="tabular">${S.formatVND(ticketPrice * 5)}</span>
                  </button>
                ` : ''}
              </div>
              ${!st.user.id ? `<p class="text-muted mt-2" style="font-size:0.86rem;">Vui lòng <button type="button" class="link-btn text-primary" id="wheel-login-link"><strong>đăng nhập</strong></button> để tham gia quay thưởng.</p>` : ''}
            </div>

            <div>
              <div class="panel-card mb-3">
                <h3 class="mb-2">Bảng tỷ lệ &amp; tồn kho minh bạch</h3>
                <div class="table-wrap">
                  <table style="min-width:100%;">
                    <thead><tr><th>Phần thưởng</th><th>Tỷ lệ</th><th>Tồn kho</th></tr></thead>
                    <tbody>
                      ${prizes.length ? prizes.map((p) => {
                        const pct = totalWeight > 0 ? ((Math.max(0, Number(p.weight) || 0) / totalWeight) * 100).toFixed(1) : '0.0';
                        return `
                          <tr>
                            <td><strong>${esc(p.label)}</strong></td>
                            <td class="tabular">${pct}%</td>
                            <td>${p.stock === null || p.stock === undefined ? 'Không giới hạn' : p.stock}</td>
                          </tr>
                        `;
                      }).join('') : `<tr><td colspan="3" class="text-muted" style="text-align:center;">Chưa có phần thưởng.</td></tr>`}
                    </tbody>
                  </table>
                </div>
              </div>

              <div class="panel-card mb-3">
                <h3 class="mb-2">Lượt trúng gần đây</h3>
                ${st.wheelLogs.length ? `
                  <div style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto;">
                    ${st.wheelLogs.slice(0, 12).map((l) => `
                      <div class="flex-between" style="font-size:0.84rem;padding:6px 10px;background:var(--bg-soft);border-radius:10px;">
                        <span><strong>${esc(l.masked_name)}</strong> vừa trúng <strong class="text-primary">${esc(l.prize_label)}</strong></span>
                        <span class="text-muted tabular">${new Date(l.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    `).join('')}
                  </div>
                ` : `<p class="text-muted" style="margin:0;font-size:0.88rem;">Chưa có lượt quay nào.</p>`}
              </div>

              ${st.user.id ? `
                <div class="panel-card">
                  <h3 class="mb-2">Lịch sử quay của bạn (${myLogs.length})</h3>
                  ${myLogs.length ? `
                    <div style="display:flex;flex-direction:column;gap:7px;max-height:200px;overflow-y:auto;">
                      ${myLogs.slice(0, 15).map((l) => `
                        <div class="flex-between" style="font-size:0.83rem;padding:6px 10px;background:var(--surface-tint);border:1px solid var(--border);border-radius:10px;">
                          <span><strong class="text-secondary">${esc(l.prize_label)}</strong> <small class="text-muted">(${l.pay_mode === 'WALLET' ? 'Ví' : 'Vé'})</small></span>
                          <span class="text-muted tabular">${new Date(l.created_at).toLocaleString('vi-VN')}</span>
                        </div>
                      `).join('')}
                    </div>
                  ` : `<p class="text-muted" style="margin:0;font-size:0.86rem;">Bạn chưa có lượt quay nào.</p>`}
                </div>
              ` : ''}
            </div>
          </div>
        </div>
      </section>
    `;

    document.getElementById('wheel-login-link')?.addEventListener('click', () => openAuthModal('login'));
    document.getElementById('wheel-sound-btn').addEventListener('click', (e) => {
      soundOn = !soundOn;
      e.currentTarget.textContent = soundOn ? 'Âm thanh: Bật' : 'Âm thanh: Tắt';
    });

    async function doSpin(payMode, count) {
      if (spinning || !canSpin) return;
      if (!st.user.id) return openAuthModal('login');

      spinning = true;
      appEl.querySelectorAll('#spin-ticket-1, #spin-wallet-1, #spin-wallet-5').forEach((b) => { b.disabled = true; });
      const res = await S.spinWheel(payMode, count);
      if (!res.ok) {
        spinning = false;
        appEl.querySelectorAll('#spin-ticket-1, #spin-wallet-1, #spin-wallet-5').forEach((b) => { b.disabled = false; });
        return showToast(res.message, 'error');
      }

      const results = res.data?.results || [];
      const first = results[0];
      const idx = Math.max(0, Math.min(prizes.length - 1, Number(first?.prize_index) || 0));
      const sliceDeg = 360 / prizes.length;
      const targetCenter = idx * sliceDeg + sliceDeg / 2;
      const desiredMod = (360 - targetCenter) % 360;
      const curMod = currentRotation % 360;
      const reduced = prefersReducedMotion();
      const delta = ((desiredMod - curMod + 360) % 360) + 360 * (reduced ? 1 : 5);
      currentRotation += delta;

      const rotator = document.getElementById('wheel-rotator');
      if (rotator) {
        rotator.style.transition = reduced ? 'transform 0.2s ease-out' : 'transform 4s cubic-bezier(0.16, 0.88, 0.22, 1)';
        rotator.style.transform = `rotate(${currentRotation}deg)`;
      }
      playTickSound();

      setTimeout(() => {
        spinning = false;
        openModal(`
          <div class="modal-head">
            <h3>${isXmas ? '🎄 Kết quả Vòng Quay Noel' : '🎉 Kết quả Vòng Quay'}</h3>
            <button class="icon-btn" type="button" data-close-modal aria-label="Đóng">✕</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${results.map((r, i) => `
              <div class="spec-box flex-between">
                <span>Lượt ${i + 1}</span>
                <strong class="text-primary">${esc(r.label)}</strong>
              </div>
            `).join('')}
          </div>
          <div class="flex-gap mt-3">
            <button type="button" class="btn btn-primary" data-close-modal>Tuyệt vời!</button>
            <a href="#/ho-so" class="btn btn-outline" data-close-modal>Xem Ví Voucher / Xu</a>
          </div>
        `);
        render({ appEl, S, showToast, openModal, openAuthModal });
      }, reduced ? 260 : 4100);
    }

    document.getElementById('spin-ticket-1')?.addEventListener('click', () => doSpin('TICKET', 1));
    document.getElementById('spin-wallet-1')?.addEventListener('click', () => doSpin('WALLET', 1));
    document.getElementById('spin-wallet-5')?.addEventListener('click', () => doSpin('WALLET', 5));
  }

  window.TGHVWheel = { render };
})();
