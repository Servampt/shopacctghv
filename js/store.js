// =========================================================
// shopacctghv — Live Supabase Store Layer
// Kết nối trực tiếp Supabase PostgreSQL + Auth + Atomic RPC.
// Hỗ trợ Loading / Error states, cache nhẹ và không flash dữ liệu giả.
// =========================================================

(function () {
  const FAV_KEY = 'shopacctghv_favorites_v1';
  const sb = window.sb;

  const ACCOUNT_PUBLIC_COLS =
    'id,code,title,category_id,server,level,vip_level,outfit_count,gems,rare_flowers,bind_type,price,original_price,status,featured,images,description,created_at';
  const COUPON_COLS = 'code,discount_type,value,max_discount,min_order';
  const PROFILE_COLS = 'id,email,full_name,role,balance';
  const ORDER_COLS =
    'id,order_code,account_id,amount,discount_amount,final_amount,payment_method,status,created_at,accounts(code,title,server)';
  const CRED_COLS = 'account_id,username,password,email,email_password,note';
  const TX_COLS = 'id,type,amount,reference_code,note,created_at';
  const CONSIGN_COLS =
    'id,code,type,server,level,vip_level,outfit_count,bind_type,expected_price,commission_rate,contact_zalo,description,images,status,admin_note,created_at';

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

  function safeJsonParse(raw) {
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function mapAccount(row) {
    return {
      id: row.id,
      code: row.code,
      slug: String(row.code || row.id).toLowerCase(),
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
      createdAt: row.created_at || null,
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
      images: Array.isArray(row.images) ? row.images : [],
      status: row.status,
      adminNote: row.admin_note || '',
      createdAt: row.created_at ? new Date(row.created_at).toLocaleString('vi-VN') : ''
    };
  }

  const state = {
    live: Boolean(sb),
    ready: false,
    loading: Boolean(sb),
    error: null,
    session: null,
    user: {
      id: null,
      name: 'Chưa đăng nhập',
      email: '',
      role: 'USER',
      balance: 0
    },
    // Không flash seed khi đã nối Supabase thật
    accounts: sb ? [] : JSON.parse(JSON.stringify(window.TGHV_SEED.accounts)),
    coupons: sb ? [] : JSON.parse(JSON.stringify(window.TGHV_SEED.coupons)),
    consignments: [],
    adminConsignments: [],
    orders: [],
    adminOrders: [],
    transactions: [],
    adminUsers: [],
    adminUsersLoaded: false,
    favorites: loadFavs()
  };

  let authSyncToken = null;
  let suppressNextAuthRefresh = false;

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
    if (!sb) return { ok: true };
    const [accRes, cpnRes] = await Promise.all([
      sb.from('accounts').select(ACCOUNT_PUBLIC_COLS).order('created_at', { ascending: false }),
      sb.from('coupons').select(COUPON_COLS).eq('active', true)
    ]);

    if (accRes.error) {
      state.error = 'Không thể tải danh sách tài khoản từ máy chủ. Vui lòng thử lại.';
      return { ok: false, error: accRes.error };
    }
    state.error = null;
    if (Array.isArray(accRes.data)) {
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
    return { ok: true };
  }

  async function refreshUserData() {
    // Luôn dọn sạch dữ liệu cũ trước khi nạp user mới để tránh lẫn dữ liệu giữa các tài khoản
    state.orders = [];
    state.adminOrders = [];
    state.transactions = [];
    state.consignments = [];
    state.adminConsignments = [];

    if (!sb || !state.session?.user) {
      state.user = { id: null, name: 'Chưa đăng nhập', email: '', role: 'USER', balance: 0 };
      state.adminUsers = [];
      state.adminUsersLoaded = false;
      return;
    }

    const uid = state.session.user.id;
    // Chỉ lấy đúng dữ liệu CỦA RIÊNG uid hiện tại cho trang Hồ sơ & Nạp tiền
    const [profRes, ordRes, txRes, conRes] = await Promise.all([
      sb.from('profiles').select(PROFILE_COLS).eq('id', uid).maybeSingle(),
      sb.from('orders').select(ORDER_COLS).eq('user_id', uid).order('created_at', { ascending: false }),
      sb.from('wallet_transactions').select(TX_COLS).eq('user_id', uid).order('created_at', { ascending: false }).limit(30),
      sb.from('consignments').select(CONSIGN_COLS).eq('user_id', uid).order('created_at', { ascending: false })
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
      const accIds = [...new Set(ordRes.data.map((o) => o.account_id).filter(Boolean))];
      let credMap = {};
      if (accIds.length) {
        const credRes = await sb.from('account_credentials').select(CRED_COLS).in('account_id', accIds);
        if (!credRes.error && Array.isArray(credRes.data)) {
          credRes.data.forEach((c) => {
            credMap[c.account_id] = c;
          });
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

    // Nếu là ADMIN, tải riêng toàn bộ đơn hàng & phiếu ký gửi cho trang /admin
    if (state.user.role === 'ADMIN') {
      const [allOrdRes, allConRes] = await Promise.all([
        sb.from('orders').select(ORDER_COLS).order('created_at', { ascending: false }).limit(100),
        sb.from('consignments').select(CONSIGN_COLS).order('created_at', { ascending: false }).limit(100)
      ]);
      if (!allOrdRes.error && Array.isArray(allOrdRes.data)) {
        state.adminOrders = allOrdRes.data.map((o) => ({
          id: o.order_code,
          accountId: o.account_id,
          accountCode: o.accounts?.code || 'ACC',
          accountTitle: o.accounts?.title || '',
          amount: Number(o.amount),
          discountAmount: Number(o.discount_amount),
          finalAmount: Number(o.final_amount),
          paymentMethod: o.payment_method,
          status: o.status,
          createdAt: new Date(o.created_at).toLocaleString('vi-VN')
        }));
      }
      if (!allConRes.error && Array.isArray(allConRes.data)) {
        state.adminConsignments = allConRes.data.map(mapConsignment);
      }
    }
  }

  async function init() {
    if (!sb) {
      state.loading = false;
      state.ready = true;
      emit();
      return;
    }
    state.loading = true;
    state.error = null;
    try {
      const { data: { session } } = await sb.auth.getSession();
      state.session = session;
      authSyncToken = session?.access_token || null;
      await Promise.all([refreshPublicData(), refreshUserData()]);

      sb.auth.onAuthStateChange(async (event, nextSession) => {
        if (suppressNextAuthRefresh) {
          suppressNextAuthRefresh = false;
          authSyncToken = nextSession?.access_token || null;
          return;
        }
        const nextToken = nextSession?.access_token || null;
        if (event === 'INITIAL_SESSION' && nextToken === authSyncToken) return;
        authSyncToken = nextToken;
        state.session = nextSession;
        await Promise.all([refreshPublicData(), refreshUserData()]);
        emit();
      });
    } catch (e) {
      console.error('Lỗi khởi tạo Supabase:', e);
      state.error = 'Không thể kết nối máy chủ Supabase. Vui lòng kiểm tra mạng và thử lại.';
    }
    state.loading = false;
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
      state.error = null;
      await Promise.all([refreshPublicData(), refreshUserData()]);
      emit();
    },

    async signIn(email, password) {
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      suppressNextAuthRefresh = true;
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        suppressNextAuthRefresh = false;
        return { ok: false, message: error.message };
      }
      state.session = data.session;
      authSyncToken = data.session?.access_token || null;
      await Promise.all([refreshPublicData(), refreshUserData()]);
      emit();
      return { ok: true, message: 'Đăng nhập thành công!' };
    },

    async signUp(email, password, fullName) {
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      suppressNextAuthRefresh = true;
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } }
      });
      if (error) {
        suppressNextAuthRefresh = false;
        return { ok: false, message: error.message };
      }
      if (!data.session) {
        suppressNextAuthRefresh = false;
        return { ok: true, message: 'Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản.' };
      }
      state.session = data.session;
      authSyncToken = data.session?.access_token || null;
      await Promise.all([refreshPublicData(), refreshUserData()]);
      emit();
      return { ok: true, message: 'Đăng ký & đăng nhập thành công!' };
    },

    async signOut() {
      suppressNextAuthRefresh = true;
      if (sb) await sb.auth.signOut();
      state.session = null;
      authSyncToken = null;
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

      const images = Array.isArray(payload.images) ? payload.images.slice(0, 6) : [];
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
        contact_zalo: String(payload.contactZalo || '').trim(),
        description: String(payload.description || '').trim(),
        images,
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

    // Không tự động đăng bán acc với mật khẩu giả; tạo bản nháp để Admin kiểm tra & điền credentials thật
    buildDraftFromConsignment(consignmentId) {
      const c =
        state.adminConsignments.find((x) => x.id === consignmentId) ||
        state.consignments.find((x) => x.id === consignmentId);
      if (!c) return null;
      const code = `TGHV-${String(Math.floor(100 + Math.random() * 899))}`;
      return {
        consignmentId: c.id,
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
        rareFlowers: '',
        bindType: c.bindType,
        status: 'RESERVED',
        featured: false,
        images: Array.isArray(c.images) && c.images.length ? c.images : ['assets/acc-outfit-collection.svg'],
        description: c.description || '',
        credentials: {
          username: '',
          password: '',
          email: c.bindType === 'Trắng thông tin' ? 'Chưa liên kết (Trắng TT)' : '',
          emailPassword: '',
          note: `Chuyển từ phiếu ${c.code || c.id}. Vui lòng đổi mật khẩu và bảo mật ngay sau khi nhận tài khoản.`
        }
      };
    },

    async saveAccount(data) {
      if (!sb || state.user.role !== 'ADMIN') {
        return { ok: false, message: 'Chỉ tài khoản ADMIN mới có quyền quản lý kho acc.' };
      }

      const existing = data.id ? state.accounts.find((a) => a.id === data.id) : null;
      const parsedImages = Array.isArray(data.images)
        ? data.images.map((s) => String(s).trim()).filter(Boolean)
        : String(data.imagesText || '')
            .split(/\r?\n|,/)
            .map((s) => s.trim())
            .filter(Boolean);

      const images = parsedImages.length
        ? parsedImages
        : existing?.images?.length
          ? existing.images
          : data.image
            ? [data.image]
            : ['assets/hero-garden.svg'];

      const payload = {
        title: String(data.title || '').trim(),
        category_id: data.categoryId || 'vip',
        server: data.server || 'S1 - Anh Đào',
        price: Math.max(0, Number(data.price) || 0),
        original_price: Math.max(0, Number(data.originalPrice) || Number(data.price) || 0),
        level: Math.max(1, Number(data.level) || 1),
        vip_level: Math.max(0, Number(data.vipLevel) || 0),
        outfit_count: Math.max(0, Number(data.outfitCount) || 0),
        gems: Math.max(0, Number(data.gems) || 0),
        rare_flowers: String(data.rareFlowers || '').trim(),
        bind_type: data.bindType || 'Trắng thông tin',
        status: data.status || 'AVAILABLE',
        featured: Boolean(data.featured),
        description: String(data.description || '').trim(),
        images
      };

      let account;
      if (data.id) {
        const { data: updated, error } = await sb
          .from('accounts')
          .update(payload)
          .eq('id', data.id)
          .select(ACCOUNT_PUBLIC_COLS)
          .single();
        if (error) return { ok: false, message: error.message };
        account = updated;
      } else {
        payload.code = String(data.code || '').trim() || `TGHV-${Math.floor(100 + Math.random() * 899)}`;
        const { data: inserted, error } = await sb
          .from('accounts')
          .insert(payload)
          .select(ACCOUNT_PUBLIC_COLS)
          .single();
        if (error) return { ok: false, message: error.message };
        account = inserted;
      }

      if (data.username && String(data.username).trim()) {
        const { error: credErr } = await sb.from('account_credentials').upsert({
          account_id: account.id,
          username: String(data.username).trim(),
          password: String(data.password || '').trim() || '—',
          email: String(data.email || '').trim() || 'Chưa liên kết (Trắng TT)',
          email_password: String(data.emailPassword || '').trim() || '—',
          note: String(data.note || '').trim() || 'Vui lòng đổi mật khẩu và bảo mật ngay sau khi nhận tài khoản.'
        });
        if (credErr) {
          return { ok: false, message: `Đã lưu acc nhưng lỗi lưu thông tin bàn giao: ${credErr.message}` };
        }
      }

      if (data.consignmentId) {
        await this.updateConsignmentStatus(
          data.consignmentId,
          'PUBLISHED',
          `Đã tạo bài đăng mã ${account.code} (${payload.status})`
        );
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
        const data = safeJsonParse(await res.text());
        if (!res.ok) return { ok: false, message: data?.error || 'Lỗi tải danh sách người dùng.' };
        state.adminUsers = data?.users || [];
        state.adminUsersLoaded = true;
        return { ok: true, users: state.adminUsers };
      } catch {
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
        const data = safeJsonParse(await res.text());
        if (!res.ok) return { ok: false, message: data?.error || 'Lỗi điều chỉnh số dư.' };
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
        const data = safeJsonParse(await res.text());
        if (!res.ok) return { ok: false, message: data?.error || 'Lỗi đổi quyền.' };
        await this.fetchAdminUsers();
        emit();
        return { ok: true };
      } catch {
        return { ok: false, message: 'Không kết nối được /api/admin.' };
      }
    }
  };
})();
