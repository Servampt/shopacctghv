-- =========================================================
-- shopacctghv — Migration đề xuất (Bảo mật RLS & Hiệu năng Index)
-- Chạy thủ công trong Supabase Dashboard -> SQL Editor khi cần.
-- Không xóa hay thay đổi dữ liệu hiện có.
-- =========================================================

-- 1. Siết quyền insert consignments: bắt buộc trạng thái khởi tạo là PENDING
drop policy if exists "Anyone can submit consignment" on public.consignments;
create policy "Anyone can submit consignment" on public.consignments
  for insert to anon, authenticated
  with check (status = 'PENDING');

-- 2. Thu hồi quyền execute hàm trigger nội bộ handle_new_user()
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 3. Thêm indexes tăng tốc truy vấn danh sách, đơn hàng, lịch sử ví, ký gửi
create index if not exists idx_accounts_status_created_at
  on public.accounts (status, created_at desc);

create index if not exists idx_accounts_category_status
  on public.accounts (category_id, status);

create index if not exists idx_orders_user_created_at
  on public.orders (user_id, created_at desc);

create index if not exists idx_wallet_tx_user_created_at
  on public.wallet_transactions (user_id, created_at desc);

create index if not exists idx_consignments_status_created_at
  on public.consignments (status, created_at desc);

-- 4. Tăng độ an toàn đồng thời cho process_vietqr_deposit (bắt unique_violation)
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

  if exists (select 1 from public.wallet_transactions where reference_code = p_reference_code) then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Không tìm thấy user ID.';
  end if;

  begin
    insert into public.wallet_transactions (user_id, type, amount, balance_before, balance_after, reference_code, note)
    values (
      p_user_id, 'DEPOSIT', p_amount,
      v_profile.balance, v_profile.balance + p_amount,
      p_reference_code, p_note
    );
  exception when unique_violation then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end;

  update public.profiles set balance = balance + p_amount where id = p_user_id;

  return jsonb_build_object('ok', true, 'new_balance', v_profile.balance + p_amount);
end;
$$;

revoke execute on function public.process_vietqr_deposit(uuid, bigint, text, text) from public, anon, authenticated;
grant execute on function public.process_vietqr_deposit(uuid, bigint, text, text) to service_role;
