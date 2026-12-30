-- Thêm kho (phiếu cũ để trống)
alter table xlnl.cases add column warehouse text check (warehouse in ('HCM20','Sóng Thần','Tân Kim'));
grant insert (warehouse), update (warehouse) on xlnl.cases to authenticated;
