// =========================================================
// shopacctghv — Lucky Wheel Module (SVG 60fps + Server RPC)
// Random hoàn toàn phía PostgreSQL RPC spin_lucky_wheel().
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
    const cx = 180;
    const cy = 180;
    const r = 166;
    const sliceAngle = (2 * Math.PI) / n;

    const slices = prizes.map((p, i) => {
      const a0 = i * sliceAngle - Math.PI / 2;
      const a1 = a0 + sliceAngle;
      const x0 = cx + r * Math.cos(a0);
      const y0 = cy + r * Math.sin(a0);
      const x1 = cx + r * Math.cos(a1);
      const y1 = cy + r * Math.sin(a1);
      const large = sliceAngle > Math.PI ? 1 : 0;
      const mid = a0 + sliceAngle / 2;
      const tx = cx + r * 0.63 * Math.cos(mid);
      const ty = cy + r * 0.63 * Math.sin(mid);
      const deg = (mid * 180) / Math.PI;
      const color = p.color || (i % 2 === 0 ? '#e9f3ec' : '#fcecf1');
      return `
        <path d="M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z"
              fill="${esc(color)}" stroke="#ffffff" stroke-width="2.5"></path>
        <text x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" fill="#2c201e" font-size="12" font-weight="700"
              text-anchor="middle" dominant-baseline="middle"
              transform="rotate(${deg.toFixed(1)} ${tx.toFixed(2)} ${ty.toFixed(2)})">${esc(p.label)}</text>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 360 360" width="360" height="360" class="wheel-svg" id="wheel-svg">
        <circle cx="${cx}" cy="${cy}" r="${r + 8}" fill="#fbf3e2" stroke="#d4a24c" stroke-width="4"></circle>
        ${slices}
        <circle cx="${cx}" cy="${cy}" r="28" fill="#ffffff" stroke="#d4a24c" stroke-width="3"></circle>
        <text x="${cx}" y="${cy + 1}" text-anchor="middle" dominant-baseline="middle" font-size="11" font-weight="800" fill="#3f6e50">QUAY</text>
      </svg>
    `;
  }

  function render({ appEl, S, showToast, openModal, openAuthModal }) {
    const st = S.getState();
    if (!st.v2Ready) {
      appEl.innerHTML = `
        <section class="section">
          <div class="container" style="max-width:720px;">
            <div class="empty-state">
              <div class="emoji">🎡</div>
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
    const totalWeight = prizes.reduce((s, p) => s + (Number(p.weight) || 0), 0) || 1;
    const econ = st.settings.economy || {};
    const walletEnabled = Boolean(econ.wheel_wallet_enabled);
    const ticketPrice = Number(econ.wheel_ticket_price) || 15000;

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>Vòng Quay May Mắn Hoa Viên</h2>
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
                <div class="wheel-rotator" id="wheel-rotator">
                  ${prizes.length ? buildWheelSvg(prizes) : '<p class="text-muted">Chưa có ô thưởng nào.</p>'}
                </div>
              </div>

              <div class="flex-gap mt-3" style="justify-content:center;">
                <button type="button" class="btn btn-secondary btn-lg" id="spin-ticket-1" ${spinning ? 'disabled' : ''}>
                  Quay bằng Vé (x1)
                </button>
                ${walletEnabled ? `
                  <button type="button" class="btn btn-primary" id="spin-wallet-1" ${spinning ? 'disabled' : ''}>
                    Quay bằng Ví • ${S.formatVND(ticketPrice)}
                  </button>
                  <button type="button" class="btn btn-outline" id="spin-wallet-5" ${spinning ? 'disabled' : ''}>
                    Quay x5 • ${S.formatVND(ticketPrice * 5)}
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
                      ${prizes.map((p) => `
                        <tr>
                          <td><strong>${esc(p.label)}</strong></td>
                          <td class="tabular">${((Number(p.weight) / totalWeight) * 100).toFixed(1)}%</td>
                          <td>${p.stock === null || p.stock === undefined ? 'Không giới hạn' : p.stock}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              </div>

              <div class="panel-card">
                <h3 class="mb-2">Lượt trúng gần đây</h3>
                ${st.wheelLogs.length ? `
                  <div style="display:flex;flex-direction:column;gap:8px;max-height:240px;overflow-y:auto;">
                    ${st.wheelLogs.slice(0, 12).map((l) => `
                      <div class="flex-between" style="font-size:0.84rem;padding:6px 10px;background:var(--bg-soft);border-radius:10px;">
                        <span><strong>${esc(l.masked_name)}</strong> vừa trúng <strong class="text-primary">${esc(l.prize_label)}</strong></span>
                        <span class="text-muted">${new Date(l.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    `).join('')}
                  </div>
                ` : `<p class="text-muted" style="margin:0;font-size:0.88rem;">Chưa có lượt quay nào.</p>`}
              </div>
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
      if (spinning) return;
      if (!st.user.id) return openAuthModal('login');
      if (!prizes.length) return showToast('Vòng quay chưa có phần thưởng.', 'error');

      spinning = true;
      const res = await S.spinWheel(payMode, count);
      if (!res.ok) {
        spinning = false;
        return showToast(res.message, 'error');
      }

      const results = res.data?.results || [];
      const first = results[0];
      const idx = Math.max(0, Math.min(prizes.length - 1, Number(first?.prize_index) || 0));
      const sliceDeg = 360 / prizes.length;
      const targetCenter = idx * sliceDeg + sliceDeg / 2;
      const desiredMod = (360 - targetCenter) % 360;
      const curMod = currentRotation % 360;
      const delta = ((desiredMod - curMod + 360) % 360) + 360 * 5;
      currentRotation += delta;

      const rotator = document.getElementById('wheel-rotator');
      if (rotator) rotator.style.transform = `rotate(${currentRotation}deg)`;
      playTickSound();

      setTimeout(() => {
        spinning = false;
        openModal(`
          <div class="modal-head">
            <h3>🎉 Kết quả Vòng Quay</h3>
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
      }, 4100);
    }

    document.getElementById('spin-ticket-1')?.addEventListener('click', () => doSpin('TICKET', 1));
    document.getElementById('spin-wallet-1')?.addEventListener('click', () => doSpin('WALLET', 1));
    document.getElementById('spin-wallet-5')?.addEventListener('click', () => doSpin('WALLET', 5));
  }

  window.TGHVWheel = { render };
})();
