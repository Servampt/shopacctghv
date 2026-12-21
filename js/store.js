// =========================================================
// shopacctghv — Live Supabase Store Layer (V2 + Graceful Fallback)
// Tách biệt dữ liệu cá nhân (.eq('user_id', uid)) & Admin.
// Tự fallback an toàn nếu chưa chạy migration_v2_features.sql.
// =========================================================

(function () {
  const FAV_KEY = 'shopacctghv_favorites_v1';
  const CART_KEY = 'shopacctghv_cart_v2';
  const COMPARE_KEY = 'shopacctghv_compare_v2';
  const RECENT_KEY = 'shopacctghv_recent_v2';
  const sb = window.sb;

  const ACCOUNT_BASE_COLS =
    'id,code,title,category_id,server,level,vip_level,outfit_count,gems,rare_flowers,bind_type,price,original_price,status,featured,images,description,created_at';
  const ACCOUNT_V2_COLS =
    ACCOUNT_BASE_COLS + ',is_consigned,flash_sale_price,flash_sale_ends_at,allow_offer,min_offer_price,reserved_until';
  const COUPON_COLS = 'code,discount_type,value,max_discount,min_order';
  const PROFILE_BASE_COLS = 'id,email,full_name,role,balance';
  const PROFILE_V2_COLS = PROFILE_BASE_COLS + ',reward_points,spin_tickets,checkin_streak,last_checkin_date';
  const ORDER_COLS =
    'id,order_code,account_id,amount,discount_amount,final_amount,payment_method,status,created_at,accounts(code,title,server)';
  const CRED_COLS = 'account_id,username,password,email,email_password,note';
  const TX_COLS = 'id,type,amount,reference_code,note,created_at';
  const CONSIGN_COLS =
    'id,code,type,server,level,vip_level,outfit_count,bind_type,expected_price,commission_rate,contact_zalo,description,images,status,admin_note,created_at';

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }
  function safeJsonParse(raw) {
    try { return raw ? JSON.parse(raw) : null; } catch { return null; }
  }

  function mapAccount(row) {
    const flashEnd = row.flash_sale_ends_at ? new Date(row.flash_sale_ends_at).getTime() : 0;
    const isFlashActive = Boolean(
      row.flash_sale_price &&
      Number(row.flash_sale_price) > 0 &&
      Number(row.flash_sale_price) < Number(row.price) &&
      (!row.flash_sale_ends_at || flashEnd > Date.now())
    );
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
      effectivePrice: isFlashActive ? Number(row.flash_sale_price) : Number(row.price) || 0,
      flashSalePrice: row.flash_sale_price ? Number(row.flash_sale_price) : null,
      flashSaleEndsAt: row.flash_sale_ends_at || null,
      isFlashSale: isFlashActive,
      isConsigned: Boolean(row.is_consigned),
      allowOffer: Boolean(row.allow_offer),
      minOfferPrice: row.min_offer_price ? Number(row.min_offer_price) : null,
      reservedUntil: row.reserved_until || null,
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
    v2Ready: false,
    session: null,
    user: {
      id: null,
      name: 'Chưa đăng nhập',
      email: '',
      role: 'USER',
      balance: 0,
      rewardPoints: 0,
      spinTickets: 0,
      checkinStreak: 0,
      lastCheckinDate: null
    },
    accounts: sb ? [] : JSON.parse(JSON.stringify(window.TGHV_SEED.accounts)).map(mapAccount),
    coupons: sb ? [] : JSON.parse(JSON.stringify(window.TGHV_SEED.coupons)),
    consignments: [],
    adminConsignments: [],
    orders: [],
    adminOrders: [],
    transactions: [],
    adminUsers: [],
    adminUsersLoaded: false,
    // V2 datasets
    settings: {
      economy: JSON.parse(JSON.stringify(window.SHOP_ECONOMY_DEFAULT || {})),
      contact: Object.assign({}, window.SHOP_CONTACT || {})
    },
    randomBoxes: [],
    wheelPrizes: [],
    wheelLogs: [],
    userWheelLogs: [],
    storeItems: [],
    missions: [],
    userMissions: [],
    userVouchers: [],
    rewardTx: [],
    userOffers: [],
    adminOffers: [],
    adminCustomRequests: [],
    adminTickets: [],
    userTickets: [],
    reviews: [],
    // Local client UX collections (no money/security logic)
    favorites: loadJson(FAV_KEY, []),
    cart: loadJson(CART_KEY, []),
    compare: loadJson(COMPARE_KEY, []),
    recent: loadJson(RECENT_KEY, [])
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
    if (!coupon) {
      const uv = state.userVouchers.find((v) => v.code === code && !v.is_used);
      if (uv) {
        if (uv.min_order && price < Number(uv.min_order)) {
          return { amount: 0, coupon: null, error: `Voucher ${code} áp dụng cho đơn từ ${formatVND(uv.min_order)}.` };
        }
        let d = uv.discount_type === 'PERCENT' ? Math.round((price * Number(uv.value)) / 100) : Number(uv.value);
        d = Math.min(d, uv.max_discount ? Number(uv.max_discount) : d, price);
        return { amount: d, coupon: { code: uv.code, isPersonal: true }, error: null };
      }
      return { amount: 0, coupon: null, error: 'Mã giảm giá không tồn tại.' };
    }
    if (coupon.minOrder && price < coupon.minOrder) {
      return { amount: 0, coupon: null, error: `Mã ${code} chỉ áp dụng cho đơn từ ${formatVND(coupon.minOrder)}.` };
    }
    let discount = coupon.discountType === 'PERCENT' ? Math.round((price * coupon.value) / 100) : coupon.value;
    discount = Math.min(discount, coupon.maxDiscount || discount, price);
    return { amount: discount, coupon, error: null };
  }

  async function safeSelect(queryPromise, fallback = []) {
    try {
      const res = await queryPromise;
      if (res.error) return { ok: false, data: fallback, error: res.error };
      return { ok: true, data: Array.isArray(res.data) ? res.data : res.data ?? fallback };
    } catch (e) {
      return { ok: false, data: fallback, error: e };
    }
  }

  async function refreshPublicData() {
    if (!sb) return { ok: true };
    // Thử select V2 trước; nếu DB chưa chạy migration_v2_features.sql thì tự fallback sang cột gốc
    let accRes = await sb.from('accounts').select(ACCOUNT_V2_COLS).order('created_at', { ascending: false });
    if (accRes.error) {
      state.v2Ready = false;
      accRes = await sb.from('accounts').select(ACCOUNT_BASE_COLS).order('created_at', { ascending: false });
    } else {
      state.v2Ready = true;
    }

    if (accRes.error) {
      state.error = 'Không thể tải danh sách tài khoản từ máy chủ. Vui lòng thử lại.';
      return { ok: false, error: accRes.error };
    }
    state.error = null;
    if (Array.isArray(accRes.data)) {
      state.accounts = accRes.data.map(mapAccount);
    }

    const cpnRes = await safeSelect(sb.from('coupons').select(COUPON_COLS).eq('active', true));
    if (cpnRes.ok) {
      state.coupons = cpnRes.data.map((c) => ({
        code: c.code,
        discountType: c.discount_type,
        value: Number(c.value),
        maxDiscount: c.max_discount ? Number(c.max_discount) : null,
        minOrder: Number(c.min_order) || 0
      }));
    }

    if (state.v2Ready) {
      const [setRes, boxRes, prizeRes, logRes, storeRes, misRes, revRes] = await Promise.all([
        safeSelect(sb.from('app_settings').select('key,value')),
        safeSelect(sb.from('random_boxes').select('*').eq('active', true).order('sort_order')),
        safeSelect(sb.from('wheel_prizes').select('*').eq('active', true).order('sort_order')),
        safeSelect(sb.from('wheel_logs').select('masked_name,prize_label,prize_type,created_at').order('created_at', { ascending: false }).limit(20)),
        safeSelect(sb.from('rewards_store_items').select('*').eq('active', true).order('sort_order')),
        safeSelect(sb.from('missions').select('*').eq('active', true).order('sort_order')),
        safeSelect(sb.from('reviews').select('display_name,rating,content,created_at').eq('is_visible', true).order('created_at', { ascending: false }).limit(12))
      ]);
      if (setRes.ok) {
        setRes.data.forEach((row) => {
          if (row.key === 'economy' && row.value) {
            state.settings.economy = Object.assign({}, window.SHOP_ECONOMY_DEFAULT, row.value);
          }
          if (row.key === 'contact_links' && row.value) {
            state.settings.contact = Object.assign({}, window.SHOP_CONTACT, row.value);
            window.SHOP_CONTACT = state.settings.contact;
          }
        });
      }
      if (boxRes.ok) state.randomBoxes = boxRes.data;
      if (prizeRes.ok) state.wheelPrizes = prizeRes.data;
      if (logRes.ok) state.wheelLogs = logRes.data;
      if (storeRes.ok) state.storeItems = storeRes.data;
      if (misRes.ok) state.missions = misRes.data;
      if (revRes.ok) state.reviews = revRes.data;
    }
    return { ok: true };
  }

  async function refreshUserData() {
    state.orders = [];
    state.adminOrders = [];
    state.transactions = [];
    state.consignments = [];
    state.adminConsignments = [];
    state.userVouchers = [];
    state.rewardTx = [];
    state.userMissions = [];
    state.userOffers = [];
    state.userTickets = [];
    state.userWheelLogs = [];

    if (!sb || !state.session?.user) {
      state.user = {
        id: null, name: 'Chưa đăng nhập', email: '', role: 'USER', balance: 0,
        rewardPoints: 0, spinTickets: 0, checkinStreak: 0, lastCheckinDate: null
      };
      state.adminUsers = [];
      state.adminUsersLoaded = false;
      state.adminOffers = [];
      state.adminCustomRequests = [];
      state.adminTickets = [];
      return;
    }

    const uid = state.session.user.id;
    let profRes = await sb.from('profiles').select(state.v2Ready ? PROFILE_V2_COLS : PROFILE_BASE_COLS).eq('id', uid).maybeSingle();
    if (profRes.error) {
      profRes = await sb.from('profiles').select(PROFILE_BASE_COLS).eq('id', uid).maybeSingle();
    }

    const [ordRes, txRes, conRes] = await Promise.all([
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
        balance: Number(profRes.data.balance) || 0,
        rewardPoints: Number(profRes.data.reward_points) || 0,
        spinTickets: Number(profRes.data.spin_tickets) || 0,
        checkinStreak: Number(profRes.data.checkin_streak) || 0,
        lastCheckinDate: profRes.data.last_checkin_date || null
      };
    }

    if (!ordRes.error && Array.isArray(ordRes.data)) {
      const accIds = [...new Set(ordRes.data.map((o) => o.account_id).filter(Boolean))];
      let credMap = {};
      if (accIds.length) {
        const credRes = await sb.from('account_credentials').select(CRED_COLS).in('account_id', accIds);
        if (!credRes.error && Array.isArray(credRes.data)) {
          credRes.data.forEach((c) => { credMap[c.account_id] = c; });
        }
      }
      state.orders = ordRes.data.map((o) => {
        const cr = credMap[o.account_id] || {};
        return {
          id: o.order_code,
          dbId: o.id,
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

    if (state.v2Ready) {
      const [uvRes, rtxRes, umRes, offRes, tkRes, uwRes] = await Promise.all([
        safeSelect(sb.from('user_vouchers').select('*').eq('user_id', uid).order('created_at', { ascending: false })),
        safeSelect(sb.from('reward_transactions').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(30)),
        safeSelect(sb.from('user_missions').select('mission_id').eq('user_id', uid)),
        safeSelect(sb.from('offers').select('*,accounts(code,title,price)').eq('user_id', uid).order('created_at', { ascending: false })),
        safeSelect(sb.from('support_tickets').select('*').eq('user_id', uid).order('created_at', { ascending: false })),
        safeSelect(sb.from('wheel_logs').select('prize_label,prize_type,prize_value,pay_mode,cost_amount,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(20))
      ]);
      if (uvRes.ok) state.userVouchers = uvRes.data;
      if (rtxRes.ok) state.rewardTx = rtxRes.data;
      if (umRes.ok) state.userMissions = umRes.data.map((x) => x.mission_id);
      if (offRes.ok) state.userOffers = offRes.data;
      if (tkRes.ok) state.userTickets = tkRes.data;
      if (uwRes.ok) state.userWheelLogs = uwRes.data;
    }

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

      if (state.v2Ready) {
        const [aOff, aReq, aTk] = await Promise.all([
          safeSelect(sb.from('offers').select('*,accounts(code,title,price)').order('created_at', { ascending: false }).limit(50)),
          safeSelect(sb.from('custom_requests').select('*').order('created_at', { ascending: false }).limit(50)),
          safeSelect(sb.from('support_tickets').select('*').order('created_at', { ascending: false }).limit(50))
        ]);
        if (aOff.ok) state.adminOffers = aOff.data;
        if (aReq.ok) state.adminCustomRequests = aReq.data;
        if (aTk.ok) state.adminTickets = aTk.data;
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
      await refreshPublicData();
      await refreshUserData();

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
        await refreshPublicData();
        await refreshUserData();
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

  async function callRpc(name, params = {}) {
    if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
    if (!state.v2Ready && name !== 'purchase_account') {
      return { ok: false, message: 'Tính năng đang chờ cập nhật DB (chạy supabase/migration_v2_features.sql).' };
    }
    const { data, error } = await sb.rpc(name, params);
    if (error) return { ok: false, message: error.message };
    await refreshPublicData();
    await refreshUserData();
    emit();
    return { ok: true, data };
  }

  window.TGHVStore = {
    getState: () => state,
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    formatVND,
    calcDiscount,
    init,
    refresh: async () => {
      state.error = null;
      await refreshPublicData();
      await refreshUserData();
      emit();
    },

    // Auth
    async signIn(email, password) {
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      suppressNextAuthRefresh = true;
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { suppressNextAuthRefresh = false; return { ok: false, message: error.message }; }
      state.session = data.session;
      authSyncToken = data.session?.access_token || null;
      await refreshPublicData();
      await refreshUserData();
      emit();
      return { ok: true, message: 'Đăng nhập thành công!' };
    },

    async signUp(email, password, fullName) {
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      suppressNextAuthRefresh = true;
      const { data, error } = await sb.auth.signUp({
        email, password, options: { data: { full_name: fullName } }
      });
      if (error) { suppressNextAuthRefresh = false; return { ok: false, message: error.message }; }
      if (!data.session) {
        suppressNextAuthRefresh = false;
        return { ok: true, message: 'Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản.' };
      }
      state.session = data.session;
      authSyncToken = data.session?.access_token || null;
      await refreshPublicData();
      await refreshUserData();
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

    // Client UX lists
    toggleFavorite(accId) {
      const idx = state.favorites.indexOf(accId);
      if (idx >= 0) state.favorites.splice(idx, 1);
      else state.favorites.push(accId);
      saveJson(FAV_KEY, state.favorites);
      emit();
      return idx < 0;
    },
    toggleCart(accId) {
      const idx = state.cart.indexOf(accId);
      if (idx >= 0) state.cart.splice(idx, 1);
      else state.cart.push(accId);
      saveJson(CART_KEY, state.cart);
      emit();
      return idx < 0;
    },
    removeFromCart(accId) {
      state.cart = state.cart.filter((x) => x !== accId);
      saveJson(CART_KEY, state.cart);
      emit();
    },
    clearCart() {
      state.cart = [];
      saveJson(CART_KEY, state.cart);
      emit();
    },
    toggleCompare(accId) {
      const idx = state.compare.indexOf(accId);
      if (idx >= 0) {
        state.compare.splice(idx, 1);
      } else {
        if (state.compare.length >= 3) return { ok: false, message: 'Chỉ so sánh tối đa 3 tài khoản.' };
        state.compare.push(accId);
      }
      saveJson(COMPARE_KEY, state.compare);
      emit();
      return { ok: true, added: idx < 0 };
    },
    clearCompare() {
      state.compare = [];
      saveJson(COMPARE_KEY, state.compare);
      emit();
    },
    pushRecent(accId) {
      state.recent = [accId, ...state.recent.filter((x) => x !== accId)].slice(0, 8);
      saveJson(RECENT_KEY, state.recent);
    },

    // Commerce RPCs
    async buyAccount(accId, couponCode = '') {
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      if (!state.session?.user) return { ok: false, code: 'NEED_LOGIN', message: 'Vui lòng đăng nhập để mua tài khoản.' };
      const { data, error } = await sb.rpc('purchase_account', {
        p_account_id: accId, p_coupon_code: couponCode || null
      });
      if (error) return { ok: false, message: error.message };
      await refreshPublicData();
      await refreshUserData();
      emit();
      const order = state.orders.find((o) => o.id === data.order_code) || state.orders[0];
      return { ok: true, order, message: `Mua thành công ${data.account_code}! Thông tin đăng nhập đã sẵn sàng.` };
    },
    buyCart: (ids, coupon = '', usePoints = false) =>
      callRpc('purchase_cart_accounts', { p_account_ids: ids, p_coupon_code: coupon || null, p_use_points: Boolean(usePoints) }),
    reserveVietQR: (accId, coupon = '', usePoints = false) =>
      callRpc('reserve_account_vietqr', { p_account_id: accId, p_coupon_code: coupon || null, p_use_points: Boolean(usePoints) }),
    openRandomBox: (boxId) => callRpc('open_random_box', { p_box_id: boxId }),
    claimCheckin: () => callRpc('claim_daily_checkin'),
    redeemReward: (itemId) => callRpc('redeem_reward_item', { p_item_id: itemId }),
    spinWheel: (payMode = 'TICKET', count = 1) => callRpc('spin_lucky_wheel', { p_pay_mode: payMode, p_count: count }),
    claimMission: (missionId) => callRpc('claim_mission', { p_mission_id: missionId }),
    submitOffer: (accountId, price, message = '') =>
      callRpc('submit_offer', { p_account_id: accountId, p_offered_price: Number(price), p_message: message }),
    reviewOffer: (offerId, action, note = '') =>
      callRpc('review_offer', { p_offer_id: offerId, p_action: action, p_admin_note: note }),

    // Custom requests / Tickets / Reviews
    async submitCustomRequest(payload) {
      if (!sb || !state.v2Ready) return { ok: false, message: 'Tính năng đang chờ cập nhật DB V2.' };
      const { error } = await sb.from('custom_requests').insert({
        user_id: state.session?.user?.id || null,
        server: payload.server,
        budget: Number(payload.budget) || 0,
        min_vip: Number(payload.minVip) || 0,
        requirements: payload.requirements,
        contact_zalo: payload.contactZalo,
        status: 'PENDING'
      });
      if (error) return { ok: false, message: error.message };
      return { ok: true };
    },
    async submitSupportTicket(payload) {
      if (!sb || !state.v2Ready || !state.session?.user) return { ok: false, message: 'Vui lòng đăng nhập để gửi yêu cầu hỗ trợ.' };
      const { error } = await sb.from('support_tickets').insert({
        user_id: state.session.user.id,
        order_id: payload.orderId || null,
        order_code: payload.orderCode || '',
        subject: payload.subject,
        message: payload.message,
        status: 'OPEN'
      });
      if (error) return { ok: false, message: error.message };
      await refreshUserData();
      emit();
      return { ok: true };
    },
    async submitReview(payload) {
      if (!sb || !state.v2Ready || !state.session?.user) return { ok: false, message: 'Vui lòng đăng nhập.' };
      const { error } = await sb.from('reviews').insert({
        order_id: payload.orderId,
        user_id: state.session.user.id,
        display_name: state.user.name || 'Khách hàng',
        rating: Number(payload.rating) || 5,
        content: payload.content
      });
      if (error) return { ok: false, message: error.message };
      await refreshPublicData();
      emit();
      return { ok: true };
    },

    // Admin settings & V2 management
    async saveSetting(key, value) {
      if (!sb || state.user.role !== 'ADMIN') return { ok: false, message: 'Chỉ ADMIN mới có quyền lưu cấu hình.' };
      if (!state.v2Ready) return { ok: false, message: 'Hãy chạy supabase/migration_v2_features.sql trước.' };
      const { error } = await sb.from('app_settings').upsert({ key, value, updated_at: new Date().toISOString() });
      if (error) return { ok: false, message: error.message };
      await refreshPublicData();
      emit();
      return { ok: true };
    },
    async updateTicketStatus(id, status, adminReply = '') {
      if (!sb || state.user.role !== 'ADMIN' || !state.v2Ready) return { ok: false, message: 'Không thể cập nhật ticket.' };
      const { error } = await sb.from('support_tickets').update({ status, admin_reply: adminReply }).eq('id', id);
      if (error) return { ok: false, message: error.message };
      await refreshUserData();
      emit();
      return { ok: true };
    },
    async updateCustomRequestStatus(id, status, adminNote = '') {
      if (!sb || state.user.role !== 'ADMIN' || !state.v2Ready) return { ok: false, message: 'Không thể cập nhật yêu cầu.' };
      const { error } = await sb.from('custom_requests').update({ status, admin_note: adminNote }).eq('id', id);
      if (error) return { ok: false, message: error.message };
      await refreshUserData();
      emit();
      return { ok: true };
    },
    async saveRandomBox(box) {
      if (!sb || state.user.role !== 'ADMIN' || !state.v2Ready) return { ok: false, message: 'Chỉ ADMIN (khi đã chạy SQL V2).' };
      const payload = {
        code: String(box.code || '').trim().toUpperCase() || `BOX-${Math.floor(100 + Math.random() * 899)}`,
        name: String(box.name || '').trim(),
        description: String(box.description || '').trim(),
        price: Math.max(0, Number(box.price) || 0),
        tier: String(box.tier || 'STANDARD').trim().toUpperCase(),
        lv_range: String(box.lv_range || 'Lv.15 – Lv.70').trim(),
        vip_range: String(box.vip_range || 'VIP 0 – VIP 8').trim(),
        active: box.active !== false
      };
      const query = box.id
        ? sb.from('random_boxes').update(payload).eq('id', box.id)
        : sb.from('random_boxes').insert(payload);
      const { error } = await query;
      if (error) return { ok: false, message: error.message };
      await refreshPublicData();
      emit();
      return { ok: true };
    },
    async addRandomPoolItem(item) {
      if (!sb || state.user.role !== 'ADMIN' || !state.v2Ready) return { ok: false, message: 'Chỉ ADMIN (khi đã chạy SQL V2).' };
      const { error } = await sb.from('random_pool_items').insert({
        box_id: item.box_id,
        label: String(item.label || '').trim(),
        tier: String(item.tier || 'COMMON').trim().toUpperCase(),
        username: String(item.username || '').trim(),
        password: String(item.password || '').trim(),
        email: String(item.email || 'Chưa liên kết (Trắng TT)').trim(),
        email_password: String(item.email_password || '—').trim(),
        note: String(item.note || '').trim(),
        status: 'AVAILABLE'
      });
      if (error) return { ok: false, message: error.message };
      return { ok: true };
    },
    async saveWheelPrize(prize) {
      if (!sb || state.user.role !== 'ADMIN' || !state.v2Ready) return { ok: false, message: 'Chỉ ADMIN (khi đã chạy SQL V2).' };
      const payload = {
        label: String(prize.label || '').trim(),
        prize_type: prize.prize_type || 'POINTS',
        prize_value: Math.max(0, Number(prize.prize_value) || 0),
        weight: Math.max(0, Number(prize.weight) || 0),
        stock: prize.stock === '' || prize.stock === null || prize.stock === undefined ? null : Math.max(0, Number(prize.stock)),
        color: String(prize.color || '#e9f3ec').trim(),
        sort_order: Number(prize.sort_order) || 1,
        active: prize.active !== false
      };
      const query = prize.id
        ? sb.from('wheel_prizes').update(payload).eq('id', prize.id)
        : sb.from('wheel_prizes').insert(payload);
      const { error } = await query;
      if (error) return { ok: false, message: error.message };
      await refreshPublicData();
      emit();
      return { ok: true };
    },
    async deleteWheelPrize(id) {
      if (!sb || state.user.role !== 'ADMIN' || !state.v2Ready) return { ok: false, message: 'Không có quyền xóa.' };
      const { error } = await sb.from('wheel_prizes').delete().eq('id', id);
      if (error) return { ok: false, message: error.message };
      await refreshPublicData();
      emit();
      return { ok: true };
    },

    // Consignments
    async addConsignment(payload) {
      const prefix = payload.type === 'SELL_TO_SHOP' ? 'TM' : payload.type === 'TRADE_IN' ? 'TD' : 'KG';
      const code = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      const images = Array.isArray(payload.images) ? payload.images.slice(0, 4) : [];
      const row = {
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
      };
      if (state.v2Ready && payload.targetAccountId) row.target_account_id = payload.targetAccountId;
      const { error } = await sb.from('consignments').insert(row);
      if (error) return { ok: false, message: error.message };
      await refreshUserData();
      emit();
      return { ok: true, id: code };
    },
    async updateConsignmentStatus(id, status, adminNote) {
      if (!sb) return { ok: false, message: 'Chưa kết nối Supabase.' };
      const { error } = await sb.from('consignments').update({ status, admin_note: adminNote }).eq('id', id);
      if (error) return { ok: false, message: error.message };
      await refreshUserData();
      emit();
      return { ok: true };
    },
    buildDraftFromConsignment(consignmentId) {
      const c = state.adminConsignments.find((x) => x.id === consignmentId) || state.consignments.find((x) => x.id === consignmentId);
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
        isConsigned: c.type === 'CONSIGN',
        images: Array.isArray(c.images) && c.images.length ? c.images : ['assets/acc-outfit-collection.svg'],
        description: c.description || '',
        credentials: {
          username: '', password: '',
          email: c.bindType === 'Trắng thông tin' ? 'Chưa liên kết (Trắng TT)' : '',
          emailPassword: '',
          note: `Chuyển từ phiếu ${c.code || c.id}. Vui lòng đổi mật khẩu và bảo mật ngay sau khi nhận tài khoản.`
        }
      };
    },

    // Accounts CRUD
    async saveAccount(data) {
      if (!sb || state.user.role !== 'ADMIN') return { ok: false, message: 'Chỉ tài khoản ADMIN mới có quyền quản lý kho acc.' };
      const existing = data.id ? state.accounts.find((a) => a.id === data.id) : null;
      const parsedImages = Array.isArray(data.images)
        ? data.images.map((s) => String(s).trim()).filter(Boolean)
        : String(data.imagesText || '').split(/\r?\n|,/).map((s) => s.trim()).filter(Boolean);
      const images = parsedImages.length ? parsedImages : existing?.images?.length ? existing.images : data.image ? [data.image] : ['assets/hero-garden.svg'];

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
      if (state.v2Ready) {
        payload.is_consigned = Boolean(data.isConsigned);
        payload.allow_offer = Boolean(data.allowOffer);
        payload.min_offer_price = data.minOfferPrice ? Number(data.minOfferPrice) : null;
        payload.flash_sale_price = data.flashSalePrice ? Number(data.flashSalePrice) : null;
        payload.flash_sale_ends_at = data.flashSaleEndsAt || null;
      }

      const cols = state.v2Ready ? ACCOUNT_V2_COLS : ACCOUNT_BASE_COLS;
      let account;
      if (data.id) {
        const { data: updated, error } = await sb.from('accounts').update(payload).eq('id', data.id).select(cols).single();
        if (error) return { ok: false, message: error.message };
        account = updated;
      } else {
        payload.code = String(data.code || '').trim() || `TGHV-${Math.floor(100 + Math.random() * 899)}`;
        const { data: inserted, error } = await sb.from('accounts').insert(payload).select(cols).single();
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
        if (credErr) return { ok: false, message: `Đã lưu acc nhưng lỗi lưu thông tin bàn giao: ${credErr.message}` };
      }

      if (data.consignmentId) {
        await this.updateConsignmentStatus(data.consignmentId, 'PUBLISHED', `Đã tạo bài đăng mã ${account.code} (${payload.status})`);
      }

      await refreshPublicData();
      emit();
      return { ok: true, account: mapAccount(account) };
    },
    async deleteAccount(id) {
      if (!sb || state.user.role !== 'ADMIN') return { ok: false, message: 'Chỉ tài khoản ADMIN mới có quyền xóa acc.' };
      const { error } = await sb.from('accounts').delete().eq('id', id);
      if (error) return { ok: false, message: error.message };
      await refreshPublicData();
      emit();
      return { ok: true };
    },

    // Admin Users API (/api/admin)
    async fetchAdminUsers() {
      if (!state.session?.access_token || state.user.role !== 'ADMIN') return { ok: false, message: 'Không có quyền Admin.' };
      try {
        const res = await fetch('/api/admin', { headers: { Authorization: `Bearer ${state.session.access_token}` } });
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
      if (!state.session?.access_token || state.user.role !== 'ADMIN') return { ok: false, message: 'Không có quyền Admin.' };
      try {
        const res = await fetch('/api/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.session.access_token}` },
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
      if (!state.session?.access_token || state.user.role !== 'ADMIN') return { ok: false, message: 'Không có quyền Admin.' };
      try {
        const res = await fetch('/api/admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${state.session.access_token}` },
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
