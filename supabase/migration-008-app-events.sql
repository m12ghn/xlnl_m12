-- Nhật ký hoạt động/lỗi của app. Người dùng chỉ ghi được, không đọc/sửa/xoá; xem trong Supabase.
create table xlnl.app_events (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  happened_at timestamptz not null default now(),           -- giờ trên máy (có thể gửi muộn khi mất mạng)
  user_id uuid not null default auth.uid(),                -- tài khoản gửi log
  email text default lower(auth.jwt()->>'email'),
  who text check (length(who) <= 200),                     -- tài khoản trên máy lúc xảy ra
  device text check (length(device) <= 40),                -- mã ngẫu nhiên của máy/trình duyệt
  app_version text check (length(app_version) <= 20),
  ua text check (length(ua) <= 300),
  event text not null check (length(event) between 1 and 40),
  detail text check (length(detail) <= 1000)
);
create index on xlnl.app_events (happened_at desc);
alter table xlnl.app_events enable row level security;
create policy ev_insert on xlnl.app_events for insert to authenticated
  with check (xlnl.is_allowed() and user_id = auth.uid());
revoke all on xlnl.app_events from anon, authenticated;
grant insert (happened_at, who, device, app_version, ua, event, detail) on xlnl.app_events to authenticated;
