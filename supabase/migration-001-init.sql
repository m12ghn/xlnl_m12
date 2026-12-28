-- XLNL: schema riêng, không đụng public / btbd_m12.
create schema if not exists xlnl;
grant usage on schema xlnl to authenticated;

create or replace function xlnl.is_allowed() returns boolean
language sql stable set search_path = '' as $$
  select lower(coalesce(auth.jwt()->>'email','')) ~ '@(gmail\.com|ghn\.vn)$'
$$;

create table xlnl.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null default 'staff' check (role in ('staff','dev')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function xlnl.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select xlnl.is_allowed() and exists (select 1 from xlnl.profiles where id = auth.uid() and active)
$$;

create table xlnl.error_types (
  id uuid primary key default gen_random_uuid(),
  label text not null unique,
  sort int not null default 0,
  active boolean not null default true
);

create table xlnl.cases (
  id uuid primary key default gen_random_uuid(),
  code bigint generated always as identity,
  order_code text not null check (length(trim(order_code)) between 1 and 64),
  error_id uuid references xlnl.error_types(id),
  error_label text not null check (length(trim(error_label)) between 1 and 200),
  note text check (note is null or length(note) <= 1000),
  media jsonb not null check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) between 1 and 10),
  created_by uuid not null references xlnl.profiles(id),
  created_at timestamptz not null default now()
);
create index on xlnl.cases (created_at desc);
create index on xlnl.cases (order_code);

alter table xlnl.profiles enable row level security;
alter table xlnl.error_types enable row level security;
alter table xlnl.cases enable row level security;

create policy p_select on xlnl.profiles for select to authenticated using (id = auth.uid() or xlnl.is_member());
create policy p_insert on xlnl.profiles for insert to authenticated
  with check (id = auth.uid() and xlnl.is_allowed() and role = 'staff' and active and email = lower(auth.jwt()->>'email'));
create policy e_select on xlnl.error_types for select to authenticated using (xlnl.is_member());
create policy c_select on xlnl.cases for select to authenticated using (xlnl.is_member());
create policy c_insert on xlnl.cases for insert to authenticated with check (xlnl.is_member() and created_by = auth.uid());

grant select, insert on xlnl.profiles to authenticated;
grant select on xlnl.error_types to authenticated;
grant select on xlnl.cases to authenticated;
grant insert (order_code, error_id, error_label, note, media, created_by) on xlnl.cases to authenticated;
revoke execute on function xlnl.is_allowed(), xlnl.is_member() from public;
grant execute on function xlnl.is_allowed(), xlnl.is_member() to authenticated;

-- Kho hình/clip riêng tư
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('xlnl-media', 'xlnl-media', false, 52428800, array['image/jpeg','video/mp4','video/webm'])
on conflict (id) do nothing;
create policy xlnl_media_select on storage.objects for select to authenticated using (bucket_id = 'xlnl-media' and xlnl.is_member());
create policy xlnl_media_insert on storage.objects for insert to authenticated with check (bucket_id = 'xlnl-media' and xlnl.is_member());
