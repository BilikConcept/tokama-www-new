-- TOKAMA iOS app (2026-11-18): housekeeping, iPhone push (APNs), gate codes, manual reservations.
-- Additive only: new tables/columns, no data is changed or removed.

-- 1. Housekeeping role ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_constraint where conname = 'hostapp_profiles_role_check') then
    alter table public.hostapp_profiles drop constraint hostapp_profiles_role_check;
    alter table public.hostapp_profiles add constraint hostapp_profiles_role_check
      check (role in ('owner', 'admin', 'editor', 'viewer', 'housekeeper')) not valid;
  end if;
end $$;

-- 2. iPhone devices for APNs push (separate from the old Expo tokens) -----------------------------
create table if not exists public.hostapp_ios_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique,
  environment text not null default 'production' check (environment in ('production', 'sandbox')),
  device_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_sent_at timestamptz,
  last_error text,
  disabled_at timestamptz
);
create index if not exists hostapp_ios_devices_user_idx on public.hostapp_ios_devices (user_id) where disabled_at is null;
alter table public.hostapp_ios_devices enable row level security;

-- Every notification-feed item is pushed once; this log is the de-duplication key.
create table if not exists public.hostapp_push_log (
  item_id text primary key,
  audience text not null default 'admin',
  title text,
  sent_at timestamptz not null default now()
);
alter table public.hostapp_push_log enable row level security;

-- 3. Gate codes (main gate + pedestrian wicket), editable from the app -----------------------------
alter table public.tokama_booking_settings add column if not exists gate_code text;
alter table public.tokama_booking_settings add column if not exists wicket_code text;
alter table public.tokama_booking_settings add column if not exists gate_codes_updated_at timestamptz;
update public.tokama_booking_settings set gate_code = coalesce(gate_code, '1515');

-- 4. Housekeeping ------------------------------------------------------------------------------------
-- area: TO / KA / MA (cottages) or SALA (banquet hall)
create table if not exists public.tokama_cleaning_rooms (
  id uuid primary key default gen_random_uuid(),
  area text not null check (area in ('TO', 'KA', 'MA', 'SALA')),
  name text not null,
  sort_order int not null default 0,
  unique (area, name)
);
alter table public.tokama_cleaning_rooms enable row level security;

insert into public.tokama_cleaning_rooms (area, name, sort_order)
select a.area, r.name, r.sort_order
from (values ('TO'), ('KA'), ('MA')) as a(area)
cross join (values ('Salon', 1), ('Kuchnia', 2), ('Sypialnia', 3), ('Łazienka', 4), ('Taras', 5)) as r(name, sort_order)
on conflict do nothing;
insert into public.tokama_cleaning_rooms (area, name, sort_order) values
  ('SALA', 'Sala główna', 1), ('SALA', 'Kuchnia', 2), ('SALA', 'Toalety', 3), ('SALA', 'Wejście', 4)
on conflict do nothing;

create table if not exists public.tokama_cleaning_tasks (
  id uuid primary key default gen_random_uuid(),
  area text not null check (area in ('TO', 'KA', 'MA', 'SALA')),
  due_date date not null,
  reservation_id uuid references public.tokama_reservations (id) on delete set null,
  note text,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done', 'cancelled')),
  created_by uuid references auth.users (id) on delete set null,
  started_by uuid references auth.users (id) on delete set null,
  started_at timestamptz,
  completed_by uuid references auth.users (id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- one automatic task per cottage per checkout
create unique index if not exists tokama_cleaning_tasks_reservation_area_uidx
  on public.tokama_cleaning_tasks (reservation_id, area) where reservation_id is not null;
create index if not exists tokama_cleaning_tasks_due_idx on public.tokama_cleaning_tasks (due_date, status);
alter table public.tokama_cleaning_tasks enable row level security;

create table if not exists public.tokama_cleaning_photos (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tokama_cleaning_tasks (id) on delete cascade,
  room text not null,
  storage_path text not null unique,
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists tokama_cleaning_photos_task_idx on public.tokama_cleaning_photos (task_id);
alter table public.tokama_cleaning_photos enable row level security;

-- Private bucket: photos are uploaded via signed upload URLs and shown via signed URLs.
insert into storage.buckets (id, name, public)
values ('cleaning-photos', 'cleaning-photos', false)
on conflict (id) do nothing;
