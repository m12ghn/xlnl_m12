-- Một phiếu nhiều mã đơn (tối đa 5), lưu nối bằng ", "
alter table xlnl.cases drop constraint cases_order_code_check;
alter table xlnl.cases add constraint cases_order_code_check check (length(trim(order_code)) between 1 and 400 and cardinality(string_to_array(order_code, ', ')) <= 5);
