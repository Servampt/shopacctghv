-- =========================================================
-- shopacctghv — Migration V2 Features (Additive & Safe)
-- Chạy trong Supabase Dashboard -> SQL Editor -> New Query.
-- KHÔNG xóa hay phá dữ liệu đang có.
-- =========================================================

-- 1. Mở rộng bảng profiles
alter table public.profiles
  add column if not exists reward_points integer not null default 0 check (reward_points >= 0),
  add column if not exists spin_tickets integer not null default 0 check (spin_tickets >= 0),
  add column if not exists checkin_streak integer not null default 0 check (checkin_streak >= 0),
  add column if not exists last_checkin_date date;

-- 2. Mở rộng bảng accounts
alter table public.accounts
  add column if not exists is_consigned boolean not null default false,
  add column if not exists flash_sale_price bigint,
  add column if not exists flash_sale_ends_at timestamptz,
  add column if not exists allow_offer boolean not null default false,
  add column if not exists min_offer_price bigint,
  add column if not exists reserved_until timestamptz,
  add column if not exists reserved_by uuid references public.profiles(id);

-- 3. Mở rộng bảng orders
alter table public.orders
  add column if not exists source text not null default 'DIRECT'
    check (source in ('DIRECT', 'CART', 'RANDOM_BOX', 'WHEEL', 'OFFER')),
  add column if not exists points_used integer not null default 0,
  add column if not exists points_discount bigint not null default 0,
  add column if not exists payment_reference text;

-- 4. Mở rộng bảng consignments (hỗ trợ TRADE_IN)
do $$
begin
  alter table public.consignments drop constraint if exists consignments_type_check;
  alter table public.consignments
    add constraint consignments_type_check
    check (type in ('SELL_TO_SHOP', 'CONSIGN', 'TRADE_IN'));
exception when others then null;
end $$;

alter table public.consignments
  add column if not exists target_account_id uuid references public.accounts(id);

-- 5. Bảng cấu hình động app_settings (bao gồm contact_links)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value)
values
  ('economy', jsonb_build_object(
    'wheel_wallet_enabled', true,
    'wheel_ticket_price', 15000,
    'points_rate_per_1000', 1,
    'points_value_vnd', 100,
    'max_points_discount_pct', 20,
    'checkin_rewards', jsonb_build_array(
      jsonb_build_object('day', 1, 'type', 'POINTS', 'amount', 10),
      jsonb_build_object('day', 2, 'type', 'POINTS', 'amount', 15),
      jsonb_build_object('day', 3, 'type', 'POINTS', 'amount', 20),
      jsonb_build_object('day', 4, 'type', 'TICKET', 'amount', 1),
      jsonb_build_object('day', 5, 'type', 'POINTS', 'amount', 30),
      jsonb_build_object('day', 6, 'type', 'POINTS', 'amount', 40),
      jsonb_build_object('day', 7, 'type', 'TICKET', 'amount', 2)
    )
  )),
  ('contact_links', jsonb_build_object(
    'fanpageUrl', '',
    'adminFbUrl', '',
    'messengerUrl', '',
    'zaloUrl', '',
    'zaloGroupUrl', '',
    'fbGroupUrl', '',
    'tiktokUrl', '',
    'youtubeUrl', '',
    'discordUrl', '',
    'telegramUrl', '',
    'hotline', '',
    'workingHours', '08:00 – 23:30'
  ))
on conflict (key) do nothing;

-- 6. Túi mù (Random Boxes) & Kho acc trong túi mù
create table if not exists public.random_boxes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text default '',
  price bigint not null check (price >= 0),
  tier text not null default 'STANDARD',
  lv_range text default 'Lv.15 – Lv.70',
  vip_range text default 'VIP 0 – VIP 8',
  drop_rates jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.random_pool_items (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references public.random_boxes(id) on delete cascade,
  label text not null,
  tier text not null default 'COMMON',
  username text not null,
  password text not null,
  email text default 'Chưa liên kết (Trắng TT)',
  email_password text default '—',
  note text default '',
  status text not null default 'AVAILABLE' check (status in ('AVAILABLE', 'CLAIMED')),
  claimed_by uuid references public.profiles(id),
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 7. Trả giá (Offers)
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  offered_price bigint not null check (offered_price > 0),
  message text default '',
  status text not null default 'PENDING' check (status in ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED')),
  admin_note text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Đặt tìm acc theo yêu cầu (Custom Requests)
create table if not exists public.custom_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  server text not null,
  budget bigint not null default 0,
  min_vip integer not null default 0,
  requirements text not null,
  contact_zalo text not null,
  status text not null default 'PENDING' check (status in ('PENDING', 'SEARCHING', 'FOUND', 'CLOSED')),
  admin_note text default '',
  created_at timestamptz not null default now()
);

-- 9. Hỗ trợ / Bảo hành theo đơn
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  order_code text default '',
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null,
  message text not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')),
  admin_reply text default '',
  created_at timestamptz not null default now()
);

-- 10. Đánh giá xác thực (gắn order_id)
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  display_name text not null,
  rating integer not null check (rating between 1 and 5),
  content text not null,
  is_visible boolean not null default true,
  created_at timestamptz not null default now()
);

-- 11. Ví Voucher cá nhân hóa
create table if not exists public.user_vouchers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  code text not null,
  discount_type text not null check (discount_type in ('PERCENT', 'FIXED')),
  value bigint not null check (value > 0),
  max_discount bigint,
  min_order bigint not null default 0,
  source text not null default 'REWARD',
  is_used boolean not null default false,
  used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- 12. Điểm danh, Giao dịch Hoa Xu, Tiệm đổi quà
create table if not exists public.checkin_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  checkin_date date not null,
  streak_day integer not null,
  reward_type text not null,
  reward_amount integer not null,
  created_at timestamptz not null default now(),
  unique (user_id, checkin_date)
);

create table if not exists public.reward_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('POINTS', 'TICKET')),
  amount integer not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.rewards_store_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text default '',
  cost_points integer not null check (cost_points > 0),
  reward_type text not null check (reward_type in ('TICKET', 'VOUCHER_FIXED', 'VOUCHER_PERCENT')),
  reward_value integer not null,
  max_discount bigint,
  min_order bigint not null default 0,
  stock integer,
  active boolean not null default true,
  sort_order integer not null default 0
);

-- 13. Vòng quay may mắn
create table if not exists public.wheel_prizes (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  prize_type text not null check (prize_type in ('POINTS', 'TICKET', 'VOUCHER', 'RANDOM_ACC', 'NONE')),
  prize_value integer not null default 0,
  weight integer not null default 10 check (weight >= 0),
  stock integer,
  color text not null default '#e9f3ec',
  sort_order integer not null default 0,
  active boolean not null default true
);

create table if not exists public.wheel_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  masked_name text not null,
  prize_id uuid references public.wheel_prizes(id),
  prize_label text not null,
  prize_type text not null,
  prize_value integer not null default 0,
  pay_mode text not null check (pay_mode in ('TICKET', 'WALLET')),
  cost_amount bigint not null default 0,
  created_at timestamptz not null default now()
);

-- 14. Nhiệm vụ nhận thưởng
create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  description text default '',
  requirement_type text not null check (requirement_type in ('CHECKIN_3', 'FIRST_ORDER', 'SUBMIT_REVIEW', 'CONSIGN_ONCE')),
  reward_type text not null check (reward_type in ('POINTS', 'TICKET')),
  reward_amount integer not null,
  active boolean not null default true,
  sort_order integer not null default 0
);

create table if not exists public.user_missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  claimed_at timestamptz not null default now(),
  unique (user_id, mission_id)
);

-- Seed mặc định tối thiểu cho trải nghiệm Vòng quay / Tiệm đổi điểm / Nhiệm vụ
insert into public.wheel_prizes (label, prize_type, prize_value, weight, stock, color, sort_order)
select * from (values
  ('+10 Hoa Xu', 'POINTS', 10, 32, null::int, '#e9f3ec', 1),
  ('+25 Hoa Xu', 'POINTS', 25, 22, null::int, '#fff4df', 2),
  ('+50 Hoa Xu', 'POINTS', 50, 12, null::int, '#fcecf1', 3),
  ('1 Vé Quay', 'TICKET', 1, 10, null::int, '#e5f0e7', 4),
  ('Voucher 20k', 'VOUCHER', 20000, 8, 50, '#fbf3e2', 5),
  ('Voucher 50k', 'VOUCHER', 50000, 3, 20, '#f8dde6', 6),
  ('Chúc may mắn', 'NONE', 0, 13, null::int, '#f3eee8', 7)
) as v(label, prize_type, prize_value, weight, stock, color, sort_order)
where not exists (select 1 from public.wheel_prizes);

insert into public.rewards_store_items (name, description, cost_points, reward_type, reward_value, max_discount, min_order, sort_order)
select * from (values
  ('1 Vé Vòng Quay', 'Dùng để quay miễn phí 1 lượt tại Vòng Quay May Mắn', 60, 'TICKET', 1, null::bigint, 0::bigint, 1),
  ('Voucher giảm 20.000đ', 'Áp dụng cho đơn từ 150.000đ', 120, 'VOUCHER_FIXED', 20000, 20000::bigint, 150000::bigint, 2),
  ('Voucher giảm 50.000đ', 'Áp dụng cho đơn từ 350.000đ', 260, 'VOUCHER_FIXED', 50000, 50000::bigint, 350000::bigint, 3),
  ('Voucher giảm 10%', 'Giảm tối đa 80.000đ cho mọi đơn hàng', 300, 'VOUCHER_PERCENT', 10, 80000::bigint, 0::bigint, 4)
) as v(name, description, cost_points, reward_type, reward_value, max_discount, min_order, sort_order)
where not exists (select 1 from public.rewards_store_items);

insert into public.missions (code, title, description, requirement_type, reward_type, reward_amount, sort_order)
values
  ('CHECKIN_3', 'Chăm tưới cây 3 ngày', 'Đạt chuỗi điểm danh 3 ngày liên tiếp', 'CHECKIN_3', 'TICKET', 1, 1),
  ('FIRST_ORDER', 'Đơn hàng đầu tiên', 'Hoàn tất 1 đơn mua acc thành công tại shop', 'FIRST_ORDER', 'POINTS', 50, 2),
  ('SUBMIT_REVIEW', 'Chia sẻ cảm nhận', 'Gửi đánh giá xác thực cho 1 đơn đã mua', 'SUBMIT_REVIEW', 'POINTS', 30, 3),
  ('CONSIGN_ONCE', 'Gửi phiếu ký gửi / thu mua', 'Gửi ít nhất 1 yêu cầu bán/ký gửi acc', 'CONSIGN_ONCE', 'POINTS', 20, 4)
on conflict (code) do nothing;

-- =========================================================
-- Indexes hiệu năng
-- =========================================================
create index if not exists idx_accounts_status_created_at on public.accounts (status, created_at desc);
create index if not exists idx_accounts_flash_sale on public.accounts (flash_sale_ends_at) where flash_sale_price is not null;
create index if not exists idx_orders_user_created_at on public.orders (user_id, created_at desc);
create index if not exists idx_offers_user_status on public.offers (user_id, status);
create index if not exists idx_random_pool_box_status on public.random_pool_items (box_id, status);
create index if not exists idx_wheel_logs_created_at on public.wheel_logs (created_at desc);
create index if not exists idx_reward_tx_user_created_at on public.reward_transactions (user_id, created_at desc);
create index if not exists idx_support_tickets_user on public.support_tickets (user_id, created_at desc);

-- =========================================================
-- RLS cho toàn bộ bảng mới
-- =========================================================
alter table public.app_settings enable row level security;
alter table public.random_boxes enable row level security;
alter table public.random_pool_items enable row level security;
alter table public.offers enable row level security;
alter table public.custom_requests enable row level security;
alter table public.support_tickets enable row level security;
alter table public.reviews enable row level security;
alter table public.user_vouchers enable row level security;
alter table public.checkin_logs enable row level security;
alter table public.reward_transactions enable row level security;
alter table public.rewards_store_items enable row level security;
alter table public.wheel_prizes enable row level security;
alter table public.wheel_logs enable row level security;
alter table public.missions enable row level security;
alter table public.user_missions enable row level security;

-- app_settings
drop policy if exists "Public reads app_settings" on public.app_settings;
drop policy if exists "Admin writes app_settings" on public.app_settings;
create policy "Public reads app_settings" on public.app_settings for select to anon, authenticated using (true);
create policy "Admin writes app_settings" on public.app_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- random_boxes & pool (pool CHỈ người trúng hoặc ADMIN mới đọc được)
drop policy if exists "Public reads active boxes" on public.random_boxes;
drop policy if exists "Admin manages boxes" on public.random_boxes;
create policy "Public reads active boxes" on public.random_boxes for select to anon, authenticated using (active = true or public.is_admin());
create policy "Admin manages boxes" on public.random_boxes for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Winner or admin reads pool items" on public.random_pool_items;
drop policy if exists "Admin manages pool items" on public.random_pool_items;
create policy "Winner or admin reads pool items" on public.random_pool_items for select to authenticated
  using (claimed_by = (select auth.uid()) or public.is_admin());
create policy "Admin manages pool items" on public.random_pool_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- offers
drop policy if exists "User reads own offers or admin" on public.offers;
drop policy if exists "User creates own offer" on public.offers;
drop policy if exists "Admin updates offers" on public.offers;
create policy "User reads own offers or admin" on public.offers for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy "User creates own offer" on public.offers for insert to authenticated with check (user_id = (select auth.uid()) and status = 'PENDING');
create policy "Admin updates offers" on public.offers for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- custom_requests
drop policy if exists "Anyone submits custom_request" on public.custom_requests;
drop policy if exists "User reads own custom_request or admin" on public.custom_requests;
drop policy if exists "Admin updates custom_request" on public.custom_requests;
create policy "Anyone submits custom_request" on public.custom_requests for insert to anon, authenticated with check (status = 'PENDING');
create policy "User reads own custom_request or admin" on public.custom_requests for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy "Admin updates custom_request" on public.custom_requests for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- support_tickets
drop policy if exists "User manages own tickets or admin" on public.support_tickets;
create policy "User reads own tickets" on public.support_tickets for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy "User creates own ticket" on public.support_tickets for insert to authenticated with check (user_id = (select auth.uid()) and status = 'OPEN');
create policy "Admin updates tickets" on public.support_tickets for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- reviews
drop policy if exists "Public reads visible reviews" on public.reviews;
drop policy if exists "User creates own review" on public.reviews;
drop policy if exists "Admin manages reviews" on public.reviews;
create policy "Public reads visible reviews" on public.reviews for select to anon, authenticated using (is_visible = true or public.is_admin());
create policy "User creates own review" on public.reviews for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid()) and o.status = 'PAID'));
create policy "Admin manages reviews" on public.reviews for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- user_vouchers, checkin_logs, reward_transactions
drop policy if exists "User reads own vouchers" on public.user_vouchers;
create policy "User reads own vouchers" on public.user_vouchers for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists "Admin manages vouchers" on public.user_vouchers;
create policy "Admin manages vouchers" on public.user_vouchers for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "User reads own checkins" on public.checkin_logs;
create policy "User reads own checkins" on public.checkin_logs for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "User reads own reward_tx" on public.reward_transactions;
create policy "User reads own reward_tx" on public.reward_transactions for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

-- rewards_store_items, wheel_prizes, wheel_logs, missions, user_missions
drop policy if exists "Public reads store items" on public.rewards_store_items;
drop policy if exists "Admin manages store items" on public.rewards_store_items;
create policy "Public reads store items" on public.rewards_store_items for select to anon, authenticated using (active = true or public.is_admin());
create policy "Admin manages store items" on public.rewards_store_items for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public reads wheel prizes" on public.wheel_prizes;
drop policy if exists "Admin manages wheel prizes" on public.wheel_prizes;
create policy "Public reads wheel prizes" on public.wheel_prizes for select to anon, authenticated using (active = true or public.is_admin());
create policy "Admin manages wheel prizes" on public.wheel_prizes for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Public reads wheel logs" on public.wheel_logs;
create policy "Public reads wheel logs" on public.wheel_logs for select to anon, authenticated using (true);

drop policy if exists "Public reads missions" on public.missions;
drop policy if exists "Admin manages missions" on public.missions;
create policy "Public reads missions" on public.missions for select to anon, authenticated using (active = true or public.is_admin());
create policy "Admin manages missions" on public.missions for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "User reads own missions" on public.user_missions;
create policy "User reads own missions" on public.user_missions for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

-- Grants tối thiểu
grant select on public.app_settings, public.random_boxes, public.rewards_store_items, public.wheel_prizes, public.wheel_logs, public.missions, public.reviews to anon, authenticated;
grant select on public.random_pool_items, public.offers, public.custom_requests, public.support_tickets, public.user_vouchers, public.checkin_logs, public.reward_transactions, public.user_missions to authenticated;
grant insert on public.custom_requests to anon, authenticated;
grant insert on public.offers, public.support_tickets, public.reviews to authenticated;
grant all on public.app_settings, public.random_boxes, public.random_pool_items, public.offers, public.custom_requests, public.support_tickets, public.reviews, public.user_vouchers, public.rewards_store_items, public.wheel_prizes, public.missions to authenticated;

-- =========================================================
-- ATOMIC RPCs (Server-side Economy & Anti-Cheat)
-- =========================================================

-- RPC: Điểm danh 7 ngày theo giờ Việt Nam (Asia/Ho_Chi_Minh)
create or replace function public.claim_daily_checkin()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_profile public.profiles%rowtype;
  v_streak int;
  v_day int;
  v_econ jsonb;
  v_reward jsonb;
  v_type text;
  v_amount int;
begin
  if v_uid is null then raise exception 'Vui lòng đăng nhập để điểm danh.'; end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then raise exception 'Không tìm thấy hồ sơ.'; end if;

  if v_profile.last_checkin_date = v_today then
    raise exception 'Hôm nay bạn đã điểm danh rồi. Hẹn gặp lại ngày mai!';
  end if;

  if v_profile.last_checkin_date = (v_today - 1) then
    v_streak := v_profile.checkin_streak + 1;
  else
    v_streak := 1;
  end if;
  v_day := ((v_streak - 1) % 7) + 1;

  select value into v_econ from public.app_settings where key = 'economy';
  select elem into v_reward
  from jsonb_array_elements(coalesce(v_econ->'checkin_rewards', '[]'::jsonb)) elem
  where (elem->>'day')::int = v_day
  limit 1;

  v_type := coalesce(v_reward->>'type', 'POINTS');
  v_amount := coalesce((v_reward->>'amount')::int, 10);

  if v_type = 'TICKET' then
    update public.profiles
    set spin_tickets = spin_tickets + v_amount, checkin_streak = v_streak, last_checkin_date = v_today
    where id = v_uid;
  else
    update public.profiles
    set reward_points = reward_points + v_amount, checkin_streak = v_streak, last_checkin_date = v_today
    where id = v_uid;
  end if;

  insert into public.checkin_logs (user_id, checkin_date, streak_day, reward_type, reward_amount)
  values (v_uid, v_today, v_day, v_type, v_amount);

  insert into public.reward_transactions (user_id, kind, amount, reason)
  values (v_uid, v_type, v_amount, 'Điểm danh ngày ' || v_day);

  return jsonb_build_object('ok', true, 'streak', v_streak, 'day', v_day, 'reward_type', v_type, 'reward_amount', v_amount);
end;
$$;
revoke execute on function public.claim_daily_checkin() from public, anon;
grant execute on function public.claim_daily_checkin() to authenticated;

-- RPC: Đổi Hoa Xu lấy Vé / Voucher
create or replace function public.redeem_reward_item(p_item_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_item public.rewards_store_items%rowtype;
  v_profile public.profiles%rowtype;
  v_code text;
begin
  if v_uid is null then raise exception 'Vui lòng đăng nhập.'; end if;
  select * into v_item from public.rewards_store_items where id = p_item_id and active = true for update;
  if not found then raise exception 'Vật phẩm đổi thưởng không tồn tại.'; end if;
  if v_item.stock is not null and v_item.stock <= 0 then raise exception 'Vật phẩm đã hết lượt đổi.'; end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.reward_points < v_item.cost_points then
    raise exception 'Bạn chưa đủ Hoa Xu.';
  end if;

  update public.profiles set reward_points = reward_points - v_item.cost_points where id = v_uid;
  if v_item.stock is not null then
    update public.rewards_store_items set stock = stock - 1 where id = p_item_id;
  end if;

  insert into public.reward_transactions (user_id, kind, amount, reason)
  values (v_uid, 'POINTS', -v_item.cost_points, 'Đổi quà: ' || v_item.name);

  if v_item.reward_type = 'TICKET' then
    update public.profiles set spin_tickets = spin_tickets + v_item.reward_value where id = v_uid;
    insert into public.reward_transactions (user_id, kind, amount, reason)
    values (v_uid, 'TICKET', v_item.reward_value, 'Đổi từ Hoa Xu: ' || v_item.name);
    return jsonb_build_object('ok', true, 'type', 'TICKET', 'amount', v_item.reward_value);
  else
    v_code := 'XU-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    insert into public.user_vouchers (user_id, code, discount_type, value, max_discount, min_order, source, expires_at)
    values (
      v_uid, v_code,
      case when v_item.reward_type = 'VOUCHER_PERCENT' then 'PERCENT' else 'FIXED' end,
      v_item.reward_value, v_item.max_discount, v_item.min_order, 'REDEEM', now() + interval '30 days'
    );
    return jsonb_build_object('ok', true, 'type', 'VOUCHER', 'code', v_code);
  end if;
end;
$$;
revoke execute on function public.redeem_reward_item(uuid) from public, anon;
grant execute on function public.redeem_reward_item(uuid) to authenticated;

-- RPC: Quay Vòng Quay May Mắn (random phía server)
create or replace function public.spin_lucky_wheel(p_pay_mode text default 'TICKET', p_count int default 1)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.profiles%rowtype;
  v_econ jsonb;
  v_wallet_enabled boolean;
  v_ticket_price bigint;
  v_prizes public.wheel_prizes[];
  v_total_w int := 0;
  v_roll int;
  v_acc_w int;
  v_idx int;
  v_chosen public.wheel_prizes%rowtype;
  v_results jsonb := '[]'::jsonb;
  v_i int;
  v_masked text;
  v_total_cost bigint := 0;
  v_code text;
begin
  if v_uid is null then raise exception 'Vui lòng đăng nhập để quay thưởng.'; end if;
  if p_count not in (1, 5) then raise exception 'Số lượt quay chỉ hỗ trợ 1 hoặc 5.'; end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then raise exception 'Không tìm thấy hồ sơ.'; end if;

  select value into v_econ from public.app_settings where key = 'economy';
  v_wallet_enabled := coalesce((v_econ->>'wheel_wallet_enabled')::boolean, false);
  v_ticket_price := coalesce((v_econ->>'wheel_ticket_price')::bigint, 15000);

  if p_pay_mode = 'TICKET' then
    if v_profile.spin_tickets < p_count then raise exception 'Bạn chưa đủ vé quay miễn phí.'; end if;
    update public.profiles set spin_tickets = spin_tickets - p_count where id = v_uid;
    insert into public.reward_transactions (user_id, kind, amount, reason)
    values (v_uid, 'TICKET', -p_count, 'Quay Vòng Quay May Mắn x' || p_count);
  elsif p_pay_mode = 'WALLET' then
    if not v_wallet_enabled then raise exception 'Chức năng quay bằng ví hiện đang tạm tắt.'; end if;
    v_total_cost := v_ticket_price * p_count;
    if v_profile.balance < v_total_cost then raise exception 'Số dư ví không đủ để quay.'; end if;
    update public.profiles set balance = balance - v_total_cost where id = v_uid;
    insert into public.wallet_transactions (user_id, type, amount, balance_before, balance_after, reference_code, note)
    values (v_uid, 'PURCHASE', -v_total_cost, v_profile.balance, v_profile.balance - v_total_cost,
      'WHL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), 'Quay Vòng Quay May Mắn x' || p_count);
  else
    raise exception 'Phương thức quay không hợp lệ.';
  end if;

  v_masked := left(coalesce(nullif(v_profile.full_name, ''), split_part(v_profile.email, '@', 1)), 2) || '***';

  select array_agg(p order by sort_order, id) into v_prizes
  from public.wheel_prizes p
  where active = true and weight > 0 and (stock is null or stock > 0);

  if v_prizes is null or array_length(v_prizes, 1) = 0 then
    raise exception 'Vòng quay chưa có phần thưởng khả dụng.';
  end if;

  for v_i in 1..p_count loop
    v_total_w := 0;
    for v_idx in 1..array_length(v_prizes, 1) loop
      if v_prizes[v_idx].stock is null or v_prizes[v_idx].stock > 0 then
        v_total_w := v_total_w + v_prizes[v_idx].weight;
      end if;
    end loop;

    v_roll := floor(random() * v_total_w)::int + 1;
    v_acc_w := 0;
    for v_idx in 1..array_length(v_prizes, 1) loop
      if v_prizes[v_idx].stock is null or v_prizes[v_idx].stock > 0 then
        v_acc_w := v_acc_w + v_prizes[v_idx].weight;
        if v_roll <= v_acc_w then
          v_chosen := v_prizes[v_idx];
          exit;
        end if;
      end if;
    end loop;

    if v_chosen.stock is not null then
      update public.wheel_prizes set stock = greatest(0, stock - 1) where id = v_chosen.id;
    end if;

    if v_chosen.prize_type = 'POINTS' then
      update public.profiles set reward_points = reward_points + v_chosen.prize_value where id = v_uid;
      insert into public.reward_transactions (user_id, kind, amount, reason)
      values (v_uid, 'POINTS', v_chosen.prize_value, 'Trúng Vòng Quay: ' || v_chosen.label);
    elsif v_chosen.prize_type = 'TICKET' then
      update public.profiles set spin_tickets = spin_tickets + v_chosen.prize_value where id = v_uid;
      insert into public.reward_transactions (user_id, kind, amount, reason)
      values (v_uid, 'TICKET', v_chosen.prize_value, 'Trúng Vòng Quay: ' || v_chosen.label);
    elsif v_chosen.prize_type = 'VOUCHER' then
      v_code := 'VQ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
      insert into public.user_vouchers (user_id, code, discount_type, value, max_discount, min_order, source, expires_at)
      values (v_uid, v_code, 'FIXED', v_chosen.prize_value, v_chosen.prize_value, 0, 'WHEEL', now() + interval '14 days');
    end if;

    insert into public.wheel_logs (user_id, masked_name, prize_id, prize_label, prize_type, prize_value, pay_mode, cost_amount)
    values (v_uid, v_masked, v_chosen.id, v_chosen.label, v_chosen.prize_type, v_chosen.prize_value, p_pay_mode,
      case when p_pay_mode = 'WALLET' then v_ticket_price else 0 end);

    v_results := v_results || jsonb_build_object(
      'prize_id', v_chosen.id,
      'prize_index', v_idx - 1,
      'label', v_chosen.label,
      'type', v_chosen.prize_type,
      'value', v_chosen.prize_value
    );
  end loop;

  return jsonb_build_object('ok', true, 'results', v_results);
end;
$$;
revoke execute on function public.spin_lucky_wheel(text, int) from public, anon;
grant execute on function public.spin_lucky_wheel(text, int) to authenticated;

-- RPC: Mở Túi Mù (FOR UPDATE SKIP LOCKED)
create or replace function public.open_random_box(p_box_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_box public.random_boxes%rowtype;
  v_profile public.profiles%rowtype;
  v_item public.random_pool_items%rowtype;
begin
  if v_uid is null then raise exception 'Vui lòng đăng nhập để mở túi mù.'; end if;
  select * into v_box from public.random_boxes where id = p_box_id and active = true;
  if not found then raise exception 'Túi mù không tồn tại hoặc đã ngừng bán.'; end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.balance < v_box.price then raise exception 'Số dư ví không đủ để mở túi mù này.'; end if;

  select * into v_item
  from public.random_pool_items
  where box_id = p_box_id and status = 'AVAILABLE'
  order by random()
  for update skip locked
  limit 1;

  if not found then raise exception 'Túi mù này hiện đã hết hàng trong kho.'; end if;

  update public.profiles set balance = balance - v_box.price where id = v_uid;
  update public.random_pool_items set status = 'CLAIMED', claimed_by = v_uid, claimed_at = now() where id = v_item.id;

  insert into public.wallet_transactions (user_id, type, amount, balance_before, balance_after, reference_code, note)
  values (v_uid, 'PURCHASE', -v_box.price, v_profile.balance, v_profile.balance - v_box.price,
    'BOX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), 'Mở túi mù: ' || v_box.name);

  return jsonb_build_object(
    'ok', true,
    'label', v_item.label,
    'tier', v_item.tier,
    'credentials', jsonb_build_object(
      'username', v_item.username,
      'password', v_item.password,
      'email', v_item.email,
      'email_password', v_item.email_password,
      'note', v_item.note
    )
  );
end;
$$;
revoke execute on function public.open_random_box(uuid) from public, anon;
grant execute on function public.open_random_box(uuid) to authenticated;

-- RPC: Nhả acc giữ chỗ quá hạn
create or replace function public.release_expired_reservations()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare v_cnt int;
begin
  update public.accounts
  set status = 'AVAILABLE', reserved_until = null, reserved_by = null
  where status = 'RESERVED' and reserved_until is not null and reserved_until < now();
  get diagnostics v_cnt = row_count;
  return v_cnt;
end;
$$;
revoke execute on function public.release_expired_reservations() from public, anon;
grant execute on function public.release_expired_reservations() to authenticated, service_role;

-- RPC: Giữ chỗ thanh toán VietQR trực tiếp (15 phút)
create or replace function public.reserve_account_vietqr(
  p_account_id uuid,
  p_coupon_code text default null,
  p_use_points boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_acc public.accounts%rowtype;
  v_profile public.profiles%rowtype;
  v_price bigint;
  v_order_code text;
begin
  if v_uid is null then raise exception 'Vui lòng đăng nhập.'; end if;
  perform public.release_expired_reservations();

  select * into v_acc from public.accounts where id = p_account_id for update;
  if not found or v_acc.status <> 'AVAILABLE' then
    raise exception 'Tài khoản này không còn sẵn hàng.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  v_price := case
    when v_acc.flash_sale_price is not null and (v_acc.flash_sale_ends_at is null or v_acc.flash_sale_ends_at > now())
    then v_acc.flash_sale_price else v_acc.price end;

  v_order_code := 'DH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  update public.accounts set status = 'RESERVED', reserved_until = now() + interval '15 minutes', reserved_by = v_uid where id = v_acc.id;

  insert into public.orders (order_code, user_id, account_id, amount, discount_amount, final_amount, coupon_code, payment_method, status, source)
  values (v_order_code, v_uid, v_acc.id, v_price, 0, v_price, nullif(upper(btrim(coalesce(p_coupon_code,''))), ''), 'VIETQR', 'PENDING', 'DIRECT');

  return jsonb_build_object(
    'ok', true,
    'order_code', v_order_code,
    'amount', v_price,
    'memo', 'TGHVORD ' || v_order_code,
    'expires_at', now() + interval '15 minutes'
  );
end;
$$;
revoke execute on function public.reserve_account_vietqr(uuid, text, boolean) from public, anon;
grant execute on function public.reserve_account_vietqr(uuid, text, boolean) to authenticated;

-- RPC: Xác nhận thanh toán đơn VietQR (chỉ service_role gọi từ webhook)
create or replace function public.complete_vietqr_order(
  p_order_code text,
  p_amount bigint,
  p_reference_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where order_code = upper(btrim(p_order_code)) for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'Order not found'); end if;
  if v_order.status = 'PAID' then return jsonb_build_object('ok', true, 'duplicate', true); end if;
  if p_amount < v_order.final_amount then return jsonb_build_object('ok', false, 'error', 'Insufficient transfer amount'); end if;

  update public.orders set status = 'PAID', payment_reference = p_reference_code where id = v_order.id;
  update public.accounts set status = 'SOLD', reserved_until = null where id = v_order.account_id;
  return jsonb_build_object('ok', true, 'order_code', v_order.order_code);
end;
$$;
revoke execute on function public.complete_vietqr_order(text, bigint, text) from public, anon, authenticated;
grant execute on function public.complete_vietqr_order(text, bigint, text) to service_role;

-- RPC: Mua nhiều acc trong giỏ hàng bằng ví
create or replace function public.purchase_cart_accounts(
  p_account_ids uuid[],
  p_coupon_code text default null,
  p_use_points boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.profiles%rowtype;
  v_acc public.accounts%rowtype;
  v_id uuid;
  v_total bigint := 0;
  v_price bigint;
  v_order_codes text[] := '{}';
  v_code text;
begin
  if v_uid is null then raise exception 'Vui lòng đăng nhập để thanh toán.'; end if;
  if p_account_ids is null or array_length(p_account_ids, 1) = 0 then
    raise exception 'Giỏ hàng đang trống.';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;

  foreach v_id in array p_account_ids loop
    select * into v_acc from public.accounts where id = v_id for update;
    if not found or v_acc.status <> 'AVAILABLE' then
      raise exception 'Có tài khoản trong giỏ hàng không còn sẵn hàng.';
    end if;
    v_price := case
      when v_acc.flash_sale_price is not null and (v_acc.flash_sale_ends_at is null or v_acc.flash_sale_ends_at > now())
      then v_acc.flash_sale_price else v_acc.price end;
    v_total := v_total + v_price;
  end loop;

  if v_profile.balance < v_total then
    raise exception 'Số dư ví không đủ. Cần %, hiện có %.', v_total, v_profile.balance;
  end if;

  update public.profiles set balance = balance - v_total where id = v_uid;

  foreach v_id in array p_account_ids loop
    select * into v_acc from public.accounts where id = v_id;
    v_price := case
      when v_acc.flash_sale_price is not null and (v_acc.flash_sale_ends_at is null or v_acc.flash_sale_ends_at > now())
      then v_acc.flash_sale_price else v_acc.price end;
    update public.accounts set status = 'SOLD' where id = v_id;
    v_code := 'DH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    insert into public.orders (order_code, user_id, account_id, amount, discount_amount, final_amount, payment_method, status, source)
    values (v_code, v_uid, v_id, v_price, 0, v_price, 'WALLET', 'PAID', 'CART');
    v_order_codes := v_order_codes || v_code;
  end loop;

  insert into public.wallet_transactions (user_id, type, amount, balance_before, balance_after, reference_code, note)
  values (v_uid, 'PURCHASE', -v_total, v_profile.balance, v_profile.balance - v_total,
    'CART-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), 'Thanh toán giỏ hàng (' || array_length(p_account_ids, 1) || ' acc)');

  return jsonb_build_object('ok', true, 'total', v_total, 'order_codes', v_order_codes);
end;
$$;
revoke execute on function public.purchase_cart_accounts(uuid[], text, boolean) from public, anon;
grant execute on function public.purchase_cart_accounts(uuid[], text, boolean) to authenticated;

-- RPC: Gửi trả giá & Duyệt trả giá
create or replace function public.submit_offer(p_account_id uuid, p_offered_price bigint, p_message text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_acc public.accounts%rowtype;
begin
  if v_uid is null then raise exception 'Vui lòng đăng nhập để trả giá.'; end if;
  select * into v_acc from public.accounts where id = p_account_id;
  if not found or v_acc.status <> 'AVAILABLE' or not v_acc.allow_offer then
    raise exception 'Tài khoản này không mở trả giá.';
  end if;
  if v_acc.min_offer_price is not null and p_offered_price < v_acc.min_offer_price then
    raise exception 'Giá đề xuất thấp hơn mức tối thiểu cho phép (%).', v_acc.min_offer_price;
  end if;
  insert into public.offers (account_id, user_id, offered_price, message, status)
  values (p_account_id, v_uid, p_offered_price, coalesce(p_message, ''), 'PENDING');
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.submit_offer(uuid, bigint, text) from public, anon;
grant execute on function public.submit_offer(uuid, bigint, text) to authenticated;

create or replace function public.review_offer(p_offer_id uuid, p_action text, p_admin_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Chỉ ADMIN mới có quyền duyệt trả giá.'; end if;
  if p_action not in ('ACCEPTED', 'REJECTED') then raise exception 'Hành động không hợp lệ.'; end if;
  update public.offers set status = p_action, admin_note = coalesce(p_admin_note, ''), updated_at = now() where id = p_offer_id;
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.review_offer(uuid, text, text) from public, anon;
grant execute on function public.review_offer(uuid, text, text) to authenticated;

-- RPC: Nhận thưởng nhiệm vụ
create or replace function public.claim_mission(p_mission_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
  v_m public.missions%rowtype;
  v_p public.profiles%rowtype;
  v_done boolean := false;
begin
  if v_uid is null then raise exception 'Vui lòng đăng nhập.'; end if;
  if exists (select 1 from public.user_missions where user_id = v_uid and mission_id = p_mission_id) then
    raise exception 'Bạn đã nhận thưởng nhiệm vụ này rồi.';
  end if;
  select * into v_m from public.missions where id = p_mission_id and active = true;
  if not found then raise exception 'Nhiệm vụ không tồn tại.'; end if;
  select * into v_p from public.profiles where id = v_uid for update;

  if v_m.requirement_type = 'CHECKIN_3' then v_done := v_p.checkin_streak >= 3;
  elsif v_m.requirement_type = 'FIRST_ORDER' then v_done := exists (select 1 from public.orders where user_id = v_uid and status = 'PAID');
  elsif v_m.requirement_type = 'SUBMIT_REVIEW' then v_done := exists (select 1 from public.reviews where user_id = v_uid);
  elsif v_m.requirement_type = 'CONSIGN_ONCE' then v_done := exists (select 1 from public.consignments where user_id = v_uid);
  end if;

  if not v_done then raise exception 'Bạn chưa hoàn thành điều kiện nhiệm vụ này.'; end if;

  insert into public.user_missions (user_id, mission_id) values (v_uid, p_mission_id);
  if v_m.reward_type = 'TICKET' then
    update public.profiles set spin_tickets = spin_tickets + v_m.reward_amount where id = v_uid;
  else
    update public.profiles set reward_points = reward_points + v_m.reward_amount where id = v_uid;
  end if;
  insert into public.reward_transactions (user_id, kind, amount, reason)
  values (v_uid, v_m.reward_type, v_m.reward_amount, 'Nhiệm vụ: ' || v_m.title);

  return jsonb_build_object('ok', true, 'reward_type', v_m.reward_type, 'reward_amount', v_m.reward_amount);
end;
$$;
revoke execute on function public.claim_mission(uuid) from public, anon;
grant execute on function public.claim_mission(uuid) to authenticated;
