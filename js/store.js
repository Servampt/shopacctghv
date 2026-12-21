// =========================================================
// shopacctghv — Live Supabase Store Layer
// Kết nối trực tiếp Supabase PostgreSQL + Auth + Atomic RPC.
// Tự động fallback an toàn nếu mất mạng.
// =========================================================

(function () {
  const FAV_KEY = 'shopacctghv_favorites_v1';
  const sb = window.sb;

  function loadFavs() {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveFavs(favs) {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favs));
    } catch {}
  }

  function mapAccount(row) {
    return {
      id: row.id,
      code: row.code,
      slug: row.code.toLowerCase(),
      title: row.title,
      categoryId: row.category_id || 'vip',
      server: row.server,
      level: Number(row.level) || 1,
      vipLevel: Number(row.vip_level) || 0,
      outfitCount: Number(row.outfit_count) || 0,
      gems: Number(row.gems) || 0,
      rareFlowers: row.rare_flowers || '',
      bindType: row.bind_type || 'Trắng thông tin',
      price: Number(row.price) || 0,
      originalPrice: Number(row.original_price) || Number(row.price) || 0,
      status: row.status || 'AVAILABLE',
      featured: Boolean(row.featured),
      images: Array.isArray(row.images) && row.images.length ? row.images : ['assets/hero-garden.svg'],
      description: row.description || '',
      credentials: row.credentials || {
        username: 'Đăng nhập & mua để mở khóa',
        password: '••••••••',
        email: '••••••••',
        emailPassword: '—',
        note: 'Thông tin đăng nhập được bảo vệ bằng PostgreSQL RLS — chỉ người mua thành công hoặc Admin mới đọc được.'
      }
    };
  }

  function mapConsignment(row) {
    return {
      id: row.id,
      code: row.code,
      type: row.type,
      server: row.server,
      level: Number(row.level) || 1,
      vipLevel: Number(row.vip_level) || 0,
      outfitCount: Number(row.outfit_count) || 0,
      bindType: row.bind_type,
      expectedPrice: Number(row.expected_price) || 0,
      commissionRate: Number(row.commission_rate) || 10,
      contactZalo: row.contact_zalo,
      description: row.description || '',
      status: row.status,
      adminNote: row.admin_note || '',
      createdAt: row.created_at ? new Date(row.created_at).toLocaleString('vi-VN') : ''
    };
  }

  const state = {
    live: Boolean(sb),
    ready: false,
    session: null,
    user: {
      id: null,
      name: 'Chưa đăng nhập',
      email: '',
      role: 'USER',
      balance: 0
    },
    accounts: JSON.parse(JSON.stringify(window.TGHV_SEED.accounts)),
    coupons: JSON.parse(JSON.stringify(window.TGHV_SEED.coupons)),
    consignments: [],
    orders: [],
    transactions: [],
    adminUsers: [],
    favorites: loadFavs()
  };

  const listeners = new Set();
  function emit() {
    listeners.forEach((fn) => fn(state));
  }

  function formatVND(n) {
    return new Intl.NumberFormat('vi-VN').format(Math.max(0, Number(n) || 0)) + 'đ';
  }

  function calcDiscount(price, couponCode) {
    if (!couponCode) return { amount: 0, coupon: null, error: null };
    const code = couponCode.trim().toUpperCase();
    const coupon = state.coupons.find((c) => c.code === code);
    if (!coupon) return { amount: 0, coupon: null, error: 'Mã giảm giá không tồn tại.' };
    if (coupon.minOrder && price < coupon.minOrder) {
      return { amount: 0, coupon: null, error: `Mã ${code} chỉ áp dụng cho đơn từ ${formatVND(coupon.minOrder)}.` };
    }
    let discount =
      coupon.discountType === 'PERCENT'
        ? Math.round((price * coupon.value) / 100)
        : coupon.value;
    discount = Math.min(discount, coupon.maxDiscount || discount, price);
    return { amount: discount, coupon, error: null };
  }

  async function refreshPublicData() {
    if (!sb) return;
    const [accRes, cpnRes] = await Promise.all([
      sb.from('accounts').select('*').order('created_at', { ascending: false }),
      sb.from('coupons').select('*').eq('active', true)
    ]);

    if (!accRes.error && Array.isArray(accRes.data)) {
      state.accounts = accRes.data.map(mapAccount);
    }
    if (!cpnRes.error && Array.isArray(cpnRes.data)) {
      state.coupons = cpnRes.data.map((c) => ({
        code: c.code,
        discountType: c.discount_type,
        value: Number(c.value),
        maxDiscount: c.max_discount ? Number(c.max_discount) : null,
        minOrder: Number(c.min_order) || 0
      }));
    }
  }

  async function refreshUserData() {
    if (!sb || !state.session?.user) {
      state.user = { id: null, name: 'Chưa đăng nhập', email: '', role: 'USER', balance: 0 };
      state.orders = [];
      state.transactions = [];
      state.consignments = [];
      return;
    }

    const uid = state.session.user.id;
    const [profRes, ordRes, txRes, conRes] = await Promise.all([
      sb.from('profiles').select('*').eq('id', uid).maybeSingle(),
      sb.from('orders').select('*, accounts(code, title, server)').order('created_at', { ascending: false }),
      sb.from('wallet_transactions').select('*').order('created_at', { ascending: false }).limit(30),
      sb.from('consignments').select('*').order('created_at', { ascending: false })
    ]);

    if (profRes.data) {
      state.user = {
        id: profRes.data.id,
        name: profRes.data.full_name || profRes.data.email,
        email: profRes.data.email,
        role: profRes.data.role || 'USER',
        balance: Number(profRes.data.balance) || 0
      };
    }

    if (!ordRes.error && Array.isArray(ordRes.data)) {
      // Lấy thông tin đăng nhập cho các đơn đã mua (được RLS bảo vệ)
      const accIds = ordRes.data.map((o) => o.account_id);
      let credMap = {};
      if (accIds.length) {
        const credRes = await sb.from('account_credentials').select('*').in('account_id', accIds);
        if (!credRes.error && Array.isArray(credRes.data)) {
          credRes.data.forEach((c) => { credMap[c.account_id] = c; });
        }
      }

      state.orders = ordRes.data.map((o) => {
        const cr = credMap[o.account_id] || {};
        return {
          id: o.order_code,
          accountId: o.account_id,
          accountCode: o.accounts?.code || 'ACC',
          accountTitle: o.accounts?.title || '',
          server: o.accounts?.server || '',
          amount: Number(o.amount),
          discountAmount: Number(o.discount_amount),
          finalAmount: Number(o.final_amount),
          paymentMethod: o.payment_method,
          status: o.status,
          createdAt: new Date(o.created_at).toLocaleString('vi-VN'),
          credentials: {
            username: cr.username || '—',
            password: cr.password || '—',
            email: cr.email || '—',
            emailPassword: cr.email_password || '—',
            note: cr.note || ''
          }
        };
      });
    }

    if (!txRes.error && Array.isArray(txRes.data)) {
      state.transactions = txRes.data.map((t) => ({
        id: t.reference_code || t.id.slice(0, 8).toUpperCase(),
        type: t.type,
        amount: Number(t.amount),
        note: t.note || '',
        createdAt: new Date(t.created_at).toLocaleString('vi-VN')
      }));
    }

    if (!conRes.error && Array.isArray(conRes.data)) {
      state.consignments = conRes.data.map(mapConsignment);
    }
  }

  async function init() {
    if (!sb) {
      state.ready = true;
      emit();
      return;
    }
    try {
      const { data: { session } } = await sb.auth.getSession();
      state.session = session;
      await Promise.all([refreshPublicData(), refreshUserData()]);
      sb.auth.onAuthStateChange(async (_event, session) => {
        state.session = session;
        await Promise.all([refreshPublicData(), refreshUserData()]);
        emit();
      });
    } catch (e) {
      console.error('Lỗi khởi tạo Supabase:', e);
    }
    state.ready = true;
    emit();
  }

  window.TGHVStore = {
    getState: () => state,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    formatVND,
    calcDiscount,
    init,
    refresh: async () => {
      await Promise.all([refreshPublicData(), refreshUserData()]);
      emit();
    },

    async signIn(email, password) {
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) return { ok: false, message: error.message };
      state.session = data.session;
      await Promise.all([refreshPublicData(), refreshUserData()]);
      emit();
      return { ok: true, message: 'Đăng nhập thành công!' };
    },

    async signUp(email, password, fullName) {
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } }
      });
      if (error) return { ok: false, message: error.message };
      if (!data.session) {
        return { ok: true, message: 'Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản.' };
      }
      state.session = data.session;
      await Promise.all([refreshPublicData(), refreshUserData()]);
      emit();
      return { ok: true, message: 'Đăng ký & đăng nhập thành công!' };
    },

    async signOut() {
      if (sb) await sb.auth.signOut();
      state.session = null;
      await refreshUserData();
      emit();
    },

    toggleFavorite(accId) {
      const idx = state.favorites.indexOf(accId);
      if (idx >= 0) state.favorites.splice(idx, 1);
      else state.favorites.push(accId);
      saveFavs(state.favorites);
      emit();
      return idx < 0;
    },

    async buyAccount(accId, couponCode = '') {
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      if (!state.session?.user) {
        return { ok: false, code: 'NEED_LOGIN', message: 'Vui lòng đăng nhập để mua tài khoản.' };
      }

      const { data, error } = await sb.rpc('purchase_account', {
        p_account_id: accId,
        p_coupon_code: couponCode || null
      });
      if (error) {
        return { ok: false, message: error.message };
      }

      await Promise.all([refreshPublicData(), refreshUserData()]);
      emit();

      const order = state.orders.find((o) => o.id === data.order_code) || state.orders[0];
      return {
        ok: true,
        order,
        message: `Mua thành công ${data.account_code}! Thông tin đăng nhập đã sẵn sàng.`
      };
    },

    async addConsignment(payload) {
      const prefix = payload.type === 'SELL_TO_SHOP' ? 'TM' : 'KG';
      const code = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };

      const { error } = await sb.from('consignments').insert({
        code,
        user_id: state.session?.user?.id || null,
        type: payload.type,
        server: payload.server,
        level: Number(payload.level) || 1,
        vip_level: Number(payload.vipLevel) || 0,
        outfit_count: Number(payload.outfitCount) || 0,
        bind_type: payload.bindType,
        expected_price: Number(payload.expectedPrice) || 0,
        commission_rate: payload.type === 'CONSIGN' ? 10 : 0,
        contact_zalo: payload.contactZalo,
        description: payload.description,
        status: 'PENDING'
      });

      if (error) return { ok: false, message: error.message };
      await refreshUserData();
      emit();
      return { ok: true, id: code };
    },

    async updateConsignmentStatus(id, status, adminNote) {
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      const { error } = await sb
        .from('consignments')
        .update({ status, admin_note: adminNote })
        .eq('id', id);
      if (error) return { ok: false, message: error.message };
      await refreshUserData();
      emit();
      return { ok: true };
    },

    async publishFromConsignment(consignmentId) {
      const c = state.consignments.find((x) => x.id === consignmentId);
      if (!c || !sb) return { ok: false, message: 'Không tìm thấy phiếu ký gửi.' };
      const code = `TGHV-${String(Math.floor(100 + Math.random() * 899))}`;
      const res = await this.saveAccount({
        code,
        title: `${c.type === 'CONSIGN' ? 'Ký Gửi' : 'Thu Mua'} ${c.server} • VIP ${c.vipLevel} • ${c.outfitCount} Bộ Hoa`,
        categoryId: c.vipLevel >= 6 ? 'vip' : 'outfit',
        server: c.server,
        price: c.expectedPrice || 300000,
        originalPrice: Math.round((c.expectedPrice || 300000) * 1.15),
        level: c.level,
        vipLevel: c.vipLevel,
        outfitCount: c.outfitCount,
        gems: 0,
        bindType: c.bindType,
        status: 'AVAILABLE',
        image: 'assets/acc-outfit-collection.svg',
        description: c.description,
        username: 'dang_cap_nhat',
        password: 'ChangeMe@2026'
      });
      if (!res.ok) return res;
      await this.updateConsignmentStatus(consignmentId, 'PUBLISHED', `Đã đăng bán với mã ${res.account.code}`);
      return { ok: true, code: res.account.code };
    },

    async saveAccount(data) {
      if (!sb || state.user.role !== 'ADMIN') {
        return { ok: false, message: 'Chỉ tài khoản ADMIN mới có quyền quản lý kho acc.' };
      }

      const payload = {
        title: data.title,
        category_id: data.categoryId || 'vip',
        server: data.server || 'S1 - Anh Đào',
        price: Number(data.price) || 0,
        original_price: Number(data.originalPrice) || Number(data.price) || 0,
        level: Number(data.level) || 1,
        vip_level: Number(data.vipLevel) || 0,
        outfit_count: Number(data.outfitCount) || 0,
        gems: Number(data.gems) || 0,
        bind_type: data.bindType || 'Trắng thông tin',
        status: data.status || 'AVAILABLE',
        description: data.description || '',
        images: data.image ? [data.image] : ['assets/hero-garden.svg']
      };

      let account;
      if (data.id) {
        const { data: updated, error } = await sb
          .from('accounts')
          .update(payload)
          .eq('id', data.id)
          .select()
          .single();
        if (error) return { ok: false, message: error.message };
        account = updated;
      } else {
        payload.code = data.code || `TGHV-${Math.floor(100 + Math.random() * 899)}`;
        const { data: inserted, error } = await sb
          .from('accounts')
          .insert(payload)
          .select()
          .single();
        if (error) return { ok: false, message: error.message };
        account = inserted;
      }

      if (data.username) {
        await sb.from('account_credentials').upsert({
          account_id: account.id,
          username: data.username,
          password: data.password || 'Pass@2026',
          email: data.email || 'Chưa liên kết (Trắng TT)',
          email_password: data.emailPassword || '—',
          note: 'Vui lòng đổi mật khẩu và bảo mật ngay sau khi nhận tài khoản.'
        });
      }

      await refreshPublicData();
      emit();
      return { ok: true, account: mapAccount(account) };
    },

    async deleteAccount(id) {
      if (!sb || state.user.role !== 'ADMIN') {
        return { ok: false, message: 'Chỉ tài khoản ADMIN mới có quyền xóa acc.' };
      }
      const { error } = await sb.from('accounts').delete().eq('id', id);
      if (error) return { ok: false, message: error.message };
      await refreshPublicData();
      emit();
      return { ok: true };
    },

    async fetchAdminUsers() {
      if (!state.session?.access_token || state.user.role !== 'ADMIN') {
        return { ok: false, message: 'Không có quyền Admin.' };
      }
      try {
        const res = await fetch('/api/admin', {
          headers: { Authorization: `Bearer ${state.session.access_token}` }
        });
        const data = await res.json();
        if (!res.ok) return { ok: false, message: data.error || 'Lỗi tải danh sách người dùng.' };
        state.adminUsers = data.users || [];
        return { ok: true, users: state.adminUsers };
      } catch (e) {
        return { ok: false, message: 'Không kết nối được /api/admin.' };
      }
    },

    async adminAdjustBalance(userId, amount, note) {
      if (!state.session?.access_token || state.user.role !== 'ADMIN') {
        return { ok: false, message: 'Không có quyền Admin.' };
      }
      try {
        const res = await fetch('/api/admin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${state.session.access_token}`
          },
          body: JSON.stringify({ action: 'ADJUST_BALANCE', userId, amount, note })
        });
        const data = await res.json();
        if (!res.ok) return { ok: false, message: data.error || 'Lỗi điều chỉnh số dư.' };
        await Promise.all([refreshUserData(), this.fetchAdminUsers()]);
        emit();
        return { ok: true, balance: data.balance };
      } catch {
        return { ok: false, message: 'Không kết nối được /api/admin.' };
      }
    },

    async adminSetRole(userId, role) {
      if (!state.session?.access_token || state.user.role !== 'ADMIN') {
        return { ok: false, message: 'Không có quyền Admin.' };
      }
      try {
        const res = await fetch('/api/admin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${state.session.access_token}`
          },
          body: JSON.stringify({ action: 'SET_ROLE', userId, role })
        });
        const data = await res.json();
        if (!res.ok) return { ok: false, message: data.error || 'Lỗi đổi quyền.' };
        await this.fetchAdminUsers();
        emit();
        return { ok: true };
      } catch {
        return { ok: false, message: 'Không kết nối được /api/admin.' };
      }
    }
  };
})();
