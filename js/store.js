// =========================================================
// shopacctghv — Store & Persistence Layer (localStorage)
// Thiết kế tách lớp để sau này dễ thay thế bằng API + DB.
// =========================================================

(function () {
  const STORAGE_KEY = 'shopacctghv_state_v1';

  function nowStr() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function createInitialState() {
    const seed = window.TGHV_SEED;
    return {
      user: {
        name: 'Khách Hoa Viên',
        email: 'khach@shopacctghv.vn',
        balance: 500000 // Tặng sẵn 500k demo để test mua acc tự động
      },
      accounts: JSON.parse(JSON.stringify(seed.accounts)),
      consignments: JSON.parse(JSON.stringify(seed.consignments)),
      orders: [],
      transactions: [
        {
          id: 'TX-INIT',
          type: 'DEPOSIT',
          amount: 500000,
          note: 'Số dư ví dùng thử (Demo)',
          createdAt: nowStr()
        }
      ],
      favorites: ['acc-1'],
      nextCodeNum: 9
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.accounts)) return createInitialState();
      return parsed;
    } catch {
      return createInitialState();
    }
  }

  let state = loadState();
  const listeners = new Set();

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Không thể lưu localStorage:', e);
    }
    listeners.forEach((fn) => fn(state));
  }

  function formatVND(n) {
    return new Intl.NumberFormat('vi-VN').format(Math.max(0, Number(n) || 0)) + 'đ';
  }

  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  function calcDiscount(price, couponCode) {
    if (!couponCode) return { amount: 0, coupon: null, error: null };
    const code = couponCode.trim().toUpperCase();
    const coupon = window.TGHV_SEED.coupons.find((c) => c.code === code);
    if (!coupon) return { amount: 0, coupon: null, error: 'Mã giảm giá không tồn tại.' };
    if (code === 'VIP50K' && price < 300000) {
      return { amount: 0, coupon: null, error: 'Mã VIP50K chỉ áp dụng cho đơn từ 300.000đ.' };
    }
    let discount =
      coupon.discountType === 'PERCENT'
        ? Math.round((price * coupon.value) / 100)
        : coupon.value;
    discount = Math.min(discount, coupon.maxDiscount || discount, price);
    return { amount: discount, coupon, error: null };
  }

  window.TGHVStore = {
    getState: () => state,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    formatVND,
    calcDiscount,

    resetDemo() {
      state = createInitialState();
      save();
    },

    toggleFavorite(accId) {
      const idx = state.favorites.indexOf(accId);
      if (idx >= 0) state.favorites.splice(idx, 1);
      else state.favorites.push(accId);
      save();
      return idx < 0;
    },

    deposit(amount, note = 'Nạp ví qua VietQR tự động (Demo)') {
      const val = Number(amount);
      if (!val || val < 10000) return { ok: false, message: 'Số tiền nạp tối thiểu 10.000đ.' };
      state.user.balance += val;
      state.transactions.unshift({
        id: 'TX-' + Date.now().toString().slice(-6),
        type: 'DEPOSIT',
        amount: val,
        note,
        createdAt: nowStr()
      });
      save();
      return { ok: true, message: `Đã cộng ${formatVND(val)} vào ví.` };
    },

    buyAccount(accId, couponCode = '', paymentMethod = 'WALLET') {
      const acc = state.accounts.find((a) => a.id === accId);
      if (!acc) return { ok: false, message: 'Không tìm thấy tài khoản.' };
      if (acc.status !== 'AVAILABLE') {
        return { ok: false, message: 'Tài khoản này đã được bán hoặc đang giữ chỗ.' };
      }

      const disc = calcDiscount(acc.price, couponCode);
      if (couponCode && disc.error) return { ok: false, message: disc.error };
      const finalAmount = Math.max(0, acc.price - disc.amount);

      if (paymentMethod === 'WALLET') {
        if (state.user.balance < finalAmount) {
          return {
            ok: false,
            code: 'INSUFFICIENT_BALANCE',
            needed: finalAmount - state.user.balance,
            message: `Số dư ví chưa đủ. Bạn cần nạp thêm ${formatVND(finalAmount - state.user.balance)}.`
          };
        }
        state.user.balance -= finalAmount;
        state.transactions.unshift({
          id: 'TX-' + Date.now().toString().slice(-6),
          type: 'PURCHASE',
          amount: -finalAmount,
          note: `Mua acc ${acc.code}${disc.coupon ? ' (Mã ' + disc.coupon.code + ')' : ''}`,
          createdAt: nowStr()
        });
      }

      acc.status = 'SOLD';
      const order = {
        id: 'DH-' + Date.now().toString().slice(-6),
        accountId: acc.id,
        accountCode: acc.code,
        accountTitle: acc.title,
        server: acc.server,
        amount: acc.price,
        discountAmount: disc.amount,
        finalAmount,
        couponCode: disc.coupon ? disc.coupon.code : null,
        paymentMethod,
        status: 'PAID',
        credentials: JSON.parse(JSON.stringify(acc.credentials)),
        createdAt: nowStr()
      };
      state.orders.unshift(order);
      save();
      return { ok: true, order, message: `Mua thành công ${acc.code}! Thông tin đăng nhập đã sẵn sàng.` };
    },

    addConsignment(payload) {
      const prefix = payload.type === 'SELL_TO_SHOP' ? 'TM' : 'KG';
      const item = {
        id: `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`,
        type: payload.type,
        server: payload.server,
        level: Number(payload.level) || 1,
        vipLevel: Number(payload.vipLevel) || 0,
        outfitCount: Number(payload.outfitCount) || 0,
        bindType: payload.bindType,
        expectedPrice: Number(payload.expectedPrice) || 0,
        commissionRate: payload.type === 'CONSIGN' ? 10 : 0,
        contactZalo: payload.contactZalo,
        description: payload.description,
        status: 'PENDING',
        adminNote: 'Đã tiếp nhận, chờ admin định giá.',
        createdAt: nowStr()
      };
      state.consignments.unshift(item);
      save();
      return item;
    },

    updateConsignmentStatus(id, status, adminNote) {
      const item = state.consignments.find((c) => c.id === id);
      if (!item) return null;
      item.status = status;
      if (typeof adminNote === 'string') item.adminNote = adminNote;
      save();
      return item;
    },

    publishFromConsignment(consignmentId) {
      const c = state.consignments.find((x) => x.id === consignmentId);
      if (!c) return null;
      const num = String(state.nextCodeNum++).padStart(3, '0');
      const code = `TGHV-${num}`;
      const newAcc = {
        id: 'acc-' + Date.now(),
        code,
        slug: slugify(`${code} ${c.server} vip ${c.vipLevel}`),
        title: `${c.type === 'CONSIGN' ? 'Ký Gửi' : 'Thu Mua'} ${c.server} • VIP ${c.vipLevel} • ${c.outfitCount} Bộ Hoa`,
        categoryId: c.vipLevel >= 6 ? 'vip' : 'outfit',
        price: c.expectedPrice || 300000,
        originalPrice: Math.round((c.expectedPrice || 300000) * 1.15),
        status: 'AVAILABLE',
        server: c.server,
        level: c.level,
        vipLevel: c.vipLevel,
        outfitCount: c.outfitCount,
        rareFlowers: 'Cập nhật từ phiếu ' + c.id,
        gems: 0,
        bindType: c.bindType,
        featured: false,
        views: 1,
        images: ['assets/acc-outfit-collection.svg', 'assets/hero-garden.svg'],
        description: c.description || 'Tài khoản đã được admin kiểm duyệt từ mục Thu mua / Ký gửi.',
        credentials: {
          username: 'dang_cap_nhat_' + num,
          password: 'ChangeMe@2026',
          email: c.bindType === 'Trắng thông tin' ? 'Chưa liên kết (Trắng TT)' : 'Cập nhật sau',
          emailPassword: '—',
          note: `Chuyển từ phiếu ${c.id}. Admin cần cập nhật mật khẩu thật trước khi mở bán.`
        }
      };
      state.accounts.unshift(newAcc);
      c.status = 'PUBLISHED';
      c.adminNote = `Đã đăng bán với mã ${code}`;
      save();
      return newAcc;
    },

    saveAccount(data) {
      if (data.id) {
        const existing = state.accounts.find((a) => a.id === data.id);
        if (existing) {
          Object.assign(existing, {
            title: data.title,
            categoryId: data.categoryId,
            server: data.server,
            price: Number(data.price),
            originalPrice: Number(data.originalPrice) || Number(data.price),
            level: Number(data.level) || 1,
            vipLevel: Number(data.vipLevel) || 0,
            outfitCount: Number(data.outfitCount) || 0,
            gems: Number(data.gems) || 0,
            rareFlowers: data.rareFlowers || 'Chưa cập nhật',
            bindType: data.bindType,
            status: data.status,
            description: data.description,
            images: data.image ? [data.image] : existing.images
          });
          if (data.username) {
            existing.credentials = {
              username: data.username,
              password: data.password || existing.credentials.password,
              email: data.email || existing.credentials.email,
              emailPassword: data.emailPassword || existing.credentials.emailPassword,
              note: existing.credentials.note || ''
            };
          }
          save();
          return existing;
        }
      }
      const num = String(state.nextCodeNum++).padStart(3, '0');
      const code = `TGHV-${num}`;
      const acc = {
        id: 'acc-' + Date.now(),
        code,
        slug: slugify(`${code} ${data.title}`),
        title: data.title,
        categoryId: data.categoryId || 'vip',
        price: Number(data.price) || 0,
        originalPrice: Number(data.originalPrice) || Number(data.price) || 0,
        status: data.status || 'AVAILABLE',
        server: data.server || 'S1 - Anh Đào',
        level: Number(data.level) || 1,
        vipLevel: Number(data.vipLevel) || 0,
        outfitCount: Number(data.outfitCount) || 0,
        gems: Number(data.gems) || 0,
        rareFlowers: data.rareFlowers || 'Đang cập nhật',
        bindType: data.bindType || 'Trắng thông tin',
        featured: false,
        views: 1,
        images: [data.image || 'assets/hero-garden.svg'],
        description: data.description || '',
        credentials: {
          username: data.username || 'user_' + num,
          password: data.password || 'Pass@2026',
          email: data.email || 'Chưa liên kết (Trắng TT)',
          emailPassword: data.emailPassword || '—',
          note: 'Vui lòng đổi mật khẩu và bảo mật ngay sau khi nhận tài khoản.'
        }
      };
      state.accounts.unshift(acc);
      save();
      return acc;
    },

    deleteAccount(id) {
      state.accounts = state.accounts.filter((a) => a.id !== id);
      state.favorites = state.favorites.filter((fid) => fid !== id);
      save();
    }
  };
})();
