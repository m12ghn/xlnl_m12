-- Kho mặc định theo tài khoản
alter table xlnl.profiles add column warehouse text check (warehouse in ('HCM20','Sóng Thần','Tân Kim'));
grant update (warehouse) on xlnl.profiles to authenticated;
create policy p_update_own on xlnl.profiles for update to authenticated
  using (id = auth.uid() and xlnl.is_member()) with check (id = auth.uid() and xlnl.is_member());
