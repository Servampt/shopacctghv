-- =========================================================
-- shopacctghv — Supabase (PostgreSQL) Schema + RLS + Atomic RPC
-- Chạy toàn bộ file này trong Supabase Dashboard -> SQL Editor -> New Query
-- =========================================================

-- 1. Bảng Profiles (mở rộng từ auth.users của Supabase)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  role text not null default 'USER' check (role in ('USER', 'ADMIN')),
  balance bigint not null default 0 check (balance >= 0),
  created_at timestamptz not null default now()
);

-- Tự động tạo profile khi người dùng đăng ký
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Bảng Tài khoản game (thông tin công khai)
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  category_id text not null default 'vip',
  server text not null,
  level integer not null default 1,
  vip_level integer not null default 0,
  outfit_count integer not null default 0,
  gems integer not null default 0,
  rare_flowers text default '',
  bind_type text not null default 'Trắng thông tin',
  price bigint not null check (price >= 0),
  original_price bigint not null default 0,
  status text not null default 'AVAILABLE' check (status in ('AVAILABLE', 'RESERVED', 'SOLD', 'HIDDEN')),
  featured boolean not null default false,
  images text[] not null default '{}',
  description text default '',
  reserved_until timestamptz,
  created_at timestamptz not null default now()
);

-- 3. Bảng Thông tin đăng nhập nhạy cảm (TÁCH RIÊNG để bảo mật bằng RLS)
create table if not exists public.account_credentials (
  account_id uuid primary key references public.accounts(id) on delete cascade,
  username text not null,
  password text not null,
  email text default 'Chưa liên kết (Trắng TT)',
  email_password text default '—',
  note text default '',
  updated_at timestamptz not null default now()
);

-- 4. Bảng Mã giảm giá
create table if not exists public.coupons (
  code text primary key,
  discount_type text not null check (discount_type in ('PERCENT', 'FIXED')),
  value bigint not null,
  max_discount bigint,
  min_order bigint not null default 0,
  max_uses integer,
  used_count integer not null default 0,
  active boolean not null default true,
  expires_at timestamptz
);

insert into public.coupons (code, discount_type, value, max_discount, min_order, active)
values
  ('HOAVIEN10', 'PERCENT', 10, 100000, 0, true),
  ('TANTHU30K', 'FIXED', 30000, 30000, 0, true),
  ('VIP50K', 'FIXED', 50000, 50000, 300000, true)
on conflict (code) do nothing;

-- 5. Bảng Đơn hàng
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  user_id uuid not null references public.profiles(id),
  account_id uuid not null references public.accounts(id),
  amount bigint not null,
  discount_amount bigint not null default 0,
  final_amount bigint not null,
  coupon_code text references public.coupons(code),
  payment_method text not null default 'WALLET' check (payment_method in ('WALLET', 'VIETQR')),
  status text not null default 'PAID' check (status in ('PENDING', 'PAID', 'CANCELLED', 'REFUNDED')),
  created_at timestamptz not null default now()
);

-- 6. Bảng Lịch sử ví (có reference_code unique chống webhook cộng tiền lặp)
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  type text not null check (type in ('DEPOSIT', 'PURCHASE', 'REFUND', 'ADMIN_ADJUST')),
  amount bigint not null,
  balance_before bigint not null,
  balance_after bigint not null,
  reference_code text unique,
  note text default '',
  created_at timestamptz not null default now()
);

-- 7. Bảng Thu mua / Ký gửi acc
create table if not exists public.consignments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  user_id uuid references public.profiles(id),
  type text not null check (type in ('SELL_TO_SHOP', 'CONSIGN')),
  server text not null,
  level integer not null default 1,
  vip_level integer not null default 0,
  outfit_count integer not null default 0,
  bind_type text not null,
  expected_price bigint not null default 0,
  commission_rate integer not null default 10,
  contact_zalo text not null,
  description text default '',
  images text[] not null default '{}',
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'PUBLISHED', 'REJECTED')),
  admin_note text default '',
  created_at timestamptz not null default now()
);

-- =========================================================
-- Helper kiểm tra ADMIN
-- =========================================================
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'ADMIN'
  );
$$;

-- =========================================================
-- Row Level Security (RLS)
-- =========================================================
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.account_credentials enable row level security;
alter table public.orders enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.consignments enable row level security;
alter table public.coupons enable row level security;

-- Profiles
create policy "User reads own profile" on public.profiles
  for select using (auth.uid() = id or public.is_admin());

-- Accounts (ai cũng xem được acc không bị ẩn; chỉ admin được thêm/sửa/xóa)
create policy "Public reads visible accounts" on public.accounts
  for select using (status <> 'HIDDEN' or public.is_admin());
create policy "Admin manages accounts" on public.accounts
  for all using (public.is_admin()) with check (public.is_admin());

-- Credentials (CHỈ ADMIN hoặc ĐÚNG NGƯỜI ĐÃ MUA thành công mới đọc được!)
create policy "Buyer or admin reads credentials" on public.account_credentials
  for select using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.account_id = account_credentials.account_id
        and o.user_id = auth.uid()
        and o.status = 'PAID'
    )
  );
create policy "Admin manages credentials" on public.account_credentials
  for all using (public.is_admin()) with check (public.is_admin());

-- Orders
create policy "User reads own orders" on public.orders
  for select using (auth.uid() = user_id or public.is_admin());

-- Wallet Transactions
create policy "User reads own wallet transactions" on public.wallet_transactions
  for select using (auth.uid() = user_id or public.is_admin());

-- Coupons
create policy "Public reads active coupons" on public.coupons
  for select using (active = true or public.is_admin());
create policy "Admin manages coupons" on public.coupons
  for all using (public.is_admin()) with check (public.is_admin());

-- Consignments
create policy "Anyone can submit consignment" on public.consignments
  for insert with check (true);
create policy "User reads own consignments or admin" on public.consignments
  for select using (auth.uid() = user_id or public.is_admin());
create policy "Admin updates consignments" on public.consignments
  for update using (public.is_admin());

-- =========================================================
-- Atomic RPC 1: Mua acc bằng ví (chống mua trùng / race condition)
-- =========================================================
create or replace function public.purchase_account(
  p_account_id uuid,
  p_coupon_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_acc public.accounts%rowtype;
  v_coupon public.coupons%rowtype;
  v_discount bigint := 0;
  v_final bigint;
  v_order_code text;
  v_order_id uuid;
begin
  if v_user_id is null then
    raise exception 'Bạn cần đăng nhập để mua tài khoản.';
  end if;

  -- Khóa dòng acc và user để chống race condition
  select * into v_acc from public.accounts where id = p_account_id for update;
  if not found or v_acc.status <> 'AVAILABLE' then
    raise exception 'Tài khoản này không còn sẵn hàng.';
  end if;

  select * into v_profile from public.profiles where id = v_user_id for update;
  if not found then
    raise exception 'Không tìm thấy hồ sơ người dùng.';
  end if;

  -- Kiểm tra mã giảm giá (nếu có)
  if p_coupon_code is not null and btrim(p_coupon_code) <> '' then
    select * into v_coupon from public.coupons
    where code = upper(btrim(p_coupon_code)) and active = true
      and (expires_at is null or expires_at > now())
    for update;

    if not found then
      raise exception 'Mã giảm giá không hợp lệ hoặc đã hết hạn.';
    end if;
    if v_acc.price < v_coupon.min_order then
      raise exception 'Đơn hàng chưa đạt mức tối thiểu để dùng mã này.';
    end if;
    if v_coupon.max_uses is not null and v_coupon.used_count >= v_coupon.max_uses then
      raise exception 'Mã giảm giá đã hết lượt sử dụng.';
    end if;

    if v_coupon.discount_type = 'PERCENT' then
      v_discount := (v_acc.price * v_coupon.value) / 100;
    else
      v_discount := v_coupon.value;
    end if;
    v_discount := least(v_discount, coalesce(v_coupon.max_discount, v_discount), v_acc.price);

    update public.coupons set used_count = used_count + 1 where code = v_coupon.code;
  end if;

  v_final := greatest(0, v_acc.price - v_discount);
  if v_profile.balance < v_final then
    raise exception 'Số dư ví không đủ. Vui lòng nạp thêm tiền.';
  end if;

  -- Trừ ví, cập nhật acc, tạo đơn hàng & ghi lịch sử ví trong cùng 1 transaction
  update public.profiles set balance = balance - v_final where id = v_user_id;
  update public.accounts set status = 'SOLD' where id = v_acc.id;

  v_order_code := 'DH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.orders (order_code, user_id, account_id, amount, discount_amount, final_amount, coupon_code, payment_method, status)
  values (v_order_code, v_user_id, v_acc.id, v_acc.price, v_discount, v_final, v_coupon.code, 'WALLET', 'PAID')
  returning id into v_order_id;

  insert into public.wallet_transactions (user_id, type, amount, balance_before, balance_after, reference_code, note)
  values (
    v_user_id, 'PURCHASE', -v_final,
    v_profile.balance, v_profile.balance - v_final,
    v_order_code, 'Mua acc ' || v_acc.code
  );

  return jsonb_build_object(
    'ok', true,
    'order_id', v_order_id,
    'order_code', v_order_code,
    'final_amount', v_final,
    'account_code', v_acc.code
  );
end;
$$;

-- =========================================================
-- Atomic RPC 2: Cộng tiền nạp VietQR (chỉ gọi từ Server/Webhook với Service Role!)
-- =========================================================
create or replace function public.process_vietqr_deposit(
  p_user_id uuid,
  p_amount bigint,
  p_reference_code text,
  p_note text default 'Nạp ví qua VietQR'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
begin
  if p_amount <= 0 then
    raise exception 'Số tiền nạp phải lớn hơn 0.';
  end if;

  -- Idempotency: nếu mã giao dịch ngân hàng đã xử lý thì bỏ qua
  if exists (select 1 from public.wallet_transactions where reference_code = p_reference_code) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Không tìm thấy user ID.';
  end if;

  update public.profiles set balance = balance + p_amount where id = p_user_id;

  insert into public.wallet_transactions (user_id, type, amount, balance_before, balance_after, reference_code, note)
  values (
    p_user_id, 'DEPOSIT', p_amount,
    v_profile.balance, v_profile.balance + p_amount,
    p_reference_code, p_note
  );

  return jsonb_build_object('ok', true, 'new_balance', v_profile.balance + p_amount);
end;
$$;

-- Chặn người dùng thường tự gọi hàm cộng tiền
revoke execute on function public.process_vietqr_deposit(uuid, bigint, text, text) from public, anon, authenticated;
grant execute on function public.process_vietqr_deposit(uuid, bigint, text, text) to service_role;
