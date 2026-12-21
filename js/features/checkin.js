// =========================================================
// shopacctghv — Daily Check-in (Advent Calendar Noel), Missions & Rewards Store
// Tính ngày điểm danh phía server theo Asia/Ho_Chi_Minh.
// =========================================================

(function () {
  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function getTodayVN() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  }

  function getCountdownToMidnightVN() {
    const now = new Date();
    const vnStr = now.toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' });
    const vnNow = new Date(vnStr);
    const tomorrow = new Date(vnNow);
    tomorrow.setHours(24, 0, 0, 0);
    const diff = Math.max(0, tomorrow.getTime() - vnNow.getTime());
    const h = String(Math.floor(diff / 3600000)).padStart(2, '0');
    const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
    const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  let tickTimer = null;

  function stopTimer() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function render({ appEl, S, showToast, openModal, openConfirmModal, openAuthModal }) {
    stopTimer();
    const st = S.getState();
    const isXmas = document.body.classList.contains('theme-christmas');

    if (!st.v2Ready) {
      appEl.innerHTML = `
        <section class="section">
          <div class="container" style="max-width:720px;">
            <div class="empty-state">
              <div class="emoji">${isXmas ? '🎁' : '🌱'}</div>
              <h3>${isXmas ? 'Hộp Quà Giáng Sinh 7 Ngày' : 'Tưới Cây Điểm Danh'} đang chờ đồng bộ DB V2</h3>
              <p>Chạy file <code>supabase/migration_v2_features.sql</code> trong Supabase SQL Editor để kích hoạt điểm danh 7 ngày, nhiệm vụ và tiệm đổi Hoa Xu.</p>
              <a href="#/" class="btn btn-primary mt-2">Về trang chủ</a>
            </div>
          </div>
        </section>
      `;
      return;
    }

    const econ = st.settings.economy || window.SHOP_ECONOMY_DEFAULT;
    const rewards = Array.isArray(econ.checkin_rewards) ? econ.checkin_rewards : window.SHOP_ECONOMY_DEFAULT.checkin_rewards;
    const todayVN = getTodayVN();
    const checkedToday = st.user.lastCheckinDate === todayVN;
    const streak = Number(st.user.checkinStreak) || 0;
    const activeDay = checkedToday ? (((streak - 1) % 7) + 1) : ((streak % 7) + 1);

    appEl.innerHTML = `
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <h2>${isXmas ? '🎁 Advent Calendar — Điểm Danh Noel 7 Ngày' : 'Tưới Cây Điểm Danh 7 Ngày'}</h2>
              <p>Chuỗi hiện tại: <strong class="text-secondary tabular">${streak} ngày</strong> • Sang ngày mới sau: <strong class="tabular" id="vn-midnight-cd">${getCountdownToMidnightVN()}</strong></p>
            </div>
            <div class="flex-gap">
              <span class="badge badge-vip">Hoa Xu: <strong class="tabular">${st.user.rewardPoints || 0}</strong></span>
              <span class="badge badge-available">Vé quay: <strong class="tabular">${st.user.spinTickets || 0}</strong></span>
            </div>
          </div>

          <div class="panel-card mb-3">
            <div class="checkin-grid">
              ${rewards.map((r) => {
                const isDone = checkedToday ? r.day <= activeDay : r.day < activeDay;
                const isToday = r.day === activeDay && !checkedToday;
                return `
                  <div class="checkin-day ${isDone ? 'done' : ''} ${isToday ? 'today' : ''}">
                    <small>Ngày ${r.day}</small>
                    <div class="checkin-icon">${r.type === 'TICKET' ? (isXmas ? '🎄' : '🎟️') : (isXmas ? '🎁' : '🌸')}</div>
                    <strong class="tabular">+${r.amount} ${r.type === 'TICKET' ? 'Vé' : 'Xu'}</strong>
                    ${isDone ? '<span class="badge badge-available">Đã nhận</span>' : isToday ? '<span class="badge badge-primary">Hôm nay</span>' : ''}
                  </div>
                `;
              }).join('')}
            </div>

            <div class="mt-3" style="text-align:center;">
              ${st.user.id ? `
                <button type="button" class="btn btn-secondary btn-lg" id="btn-checkin" ${checkedToday ? 'disabled' : ''}>
                  ${checkedToday ? '✓ Hôm nay bạn đã điểm danh' : (isXmas ? `🎁 Mở hộp quà Ngày ${activeDay}` : `💧 Tưới cây nhận quà Ngày ${activeDay}`)}
                </button>
              ` : `
                <button type="button" class="btn btn-primary btn-lg" id="checkin-login-btn">Đăng nhập để điểm danh</button>
              `}
            </div>
          </div>

          <div class="two-col">
            <div class="panel-card">
              <h3 class="mb-2">Tiệm Đổi Hoa Xu</h3>
              <div style="display:flex;flex-direction:column;gap:10px;">
                ${st.storeItems.map((it) => `
                  <div class="spec-box flex-between">
                    <div>
                      <strong>${esc(it.name)}</strong>
                      <small>${esc(it.description)}</small>
                    </div>
                    <button type="button" class="btn btn-sm btn-primary"
                      data-redeem="${esc(it.id)}"
                      data-redeem-name="${esc(it.name)}"
                      data-redeem-cost="${it.cost_points}"
                      ${!st.user.id || (st.user.rewardPoints || 0) < it.cost_points ? 'disabled' : ''}>
                      Đổi • <span class="tabular">${it.cost_points}</span> Xu
                    </button>
                  </div>
                `).join('') || '<p class="text-muted">Chưa có vật phẩm đổi thưởng.</p>'}
              </div>
            </div>

            <div class="panel-card">
              <h3 class="mb-2">Nhiệm Vụ Nhận Thưởng</h3>
              <div style="display:flex;flex-direction:column;gap:10px;">
                ${st.missions.map((m) => {
                  const claimed = st.userMissions.includes(m.id);
                  return `
                    <div class="spec-box flex-between">
                      <div>
                        <strong>${esc(m.title)}</strong>
                        <small>${esc(m.description)} • Thưởng: +${m.reward_amount} ${m.reward_type === 'TICKET' ? 'Vé' : 'Xu'}</small>
                      </div>
                      <button type="button" class="btn btn-sm ${claimed ? 'btn-outline' : 'btn-secondary'}" data-claim-mission="${esc(m.id)}" ${claimed || !st.user.id ? 'disabled' : ''}>
                        ${claimed ? 'Đã nhận' : 'Nhận thưởng'}
                      </button>
                    </div>
                  `;
                }).join('') || '<p class="text-muted">Chưa có nhiệm vụ.</p>'}
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    tickTimer = setInterval(() => {
      const el = document.getElementById('vn-midnight-cd');
      if (!el) { stopTimer(); return; }
      el.textContent = getCountdownToMidnightVN();
    }, 1000);

    document.getElementById('checkin-login-btn')?.addEventListener('click', () => openAuthModal('login'));
    document.getElementById('btn-checkin')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      const res = await S.claimCheckin();
      if (!res.ok) { btn.disabled = false; return showToast(res.message, 'error'); }
      const d = res.data;
      showToast(`Điểm danh thành công! +${d.reward_amount} ${d.reward_type === 'TICKET' ? 'Vé quay' : 'Hoa Xu'} (Chuỗi ${d.streak} ngày)`, 'success');
      render({ appEl, S, showToast, openModal, openConfirmModal, openAuthModal });
    });

    appEl.querySelectorAll('[data-redeem]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const itemId = btn.getAttribute('data-redeem');
        const name = btn.getAttribute('data-redeem-name');
        const cost = Number(btn.getAttribute('data-redeem-cost')) || 0;
        const doRedeem = async () => {
          const res = await S.redeemReward(itemId);
          if (!res.ok) return showToast(res.message, 'error');
          const msg = res.data?.type === 'VOUCHER'
            ? `Đổi thành công! Mã voucher của bạn: ${res.data.code} (xem trong Ví Voucher)`
            : `Đổi thành công +${res.data?.amount} Vé Vòng Quay!`;
          showToast(msg, 'success');
          render({ appEl, S, showToast, openModal, openConfirmModal, openAuthModal });
        };

        if (typeof openConfirmModal === 'function') {
          openConfirmModal({
            title: 'Xác nhận đổi Hoa Xu',
            message: `Bạn muốn dùng ${cost} Hoa Xu để đổi "${name}"?`,
            confirmLabel: `Đổi ngay (-${cost} Xu)`,
            danger: false,
            onConfirm: doRedeem
          });
        } else {
          doRedeem();
        }
      });
    });

    appEl.querySelectorAll('[data-claim-mission]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const res = await S.claimMission(btn.getAttribute('data-claim-mission'));
        if (!res.ok) { btn.disabled = false; return showToast(res.message, 'error'); }
        showToast('Đã nhận thưởng nhiệm vụ!', 'success');
        render({ appEl, S, showToast, openModal, openConfirmModal, openAuthModal });
      });
    });
  }

  window.TGHVCheckin = { render, stopTimer };
})();
