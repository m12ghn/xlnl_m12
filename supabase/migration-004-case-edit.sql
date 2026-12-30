-- Sửa phiếu: chỉ người đăng và huynq@ghn.vn (mã đơn, lỗi, ghi chú)
create policy c_update on xlnl.cases for update to authenticated
  using (xlnl.is_member() and (created_by = auth.uid() or lower(auth.jwt()->>'email') = 'huynq@ghn.vn'))
  with check (xlnl.is_member() and (created_by = auth.uid() or lower(auth.jwt()->>'email') = 'huynq@ghn.vn'));
grant update (order_code, error_id, error_label, note) on xlnl.cases to authenticated;
