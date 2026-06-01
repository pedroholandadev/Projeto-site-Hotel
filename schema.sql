create extension if not exists "uuid-ossp";
create extension if not exists btree_gist;

create table if not exists room_categories (
  id text primary key,
  name text not null,
  capacity integer not null check (capacity > 0),
  daily_rate numeric(10, 2) not null check (daily_rate >= 0),
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists rooms (
  id uuid primary key default uuid_generate_v4(),
  category_id text not null references room_categories(id),
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists guests (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  phone text not null,
  document text not null,
  email text,
  created_at timestamptz not null default now()
);

create table if not exists reservations (
  id uuid primary key default uuid_generate_v4(),
  guest_id uuid not null references guests(id),
  room_id uuid not null references rooms(id),
  checkin_date date not null,
  checkout_date date not null,
  guests_count integer not null check (guests_count > 0),
  notes text not null default '',
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'confirmed', 'cancelled', 'expired')),
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (checkout_date > checkin_date)
);

alter table reservations
  add constraint no_room_overbooking
  exclude using gist (
    room_id with =,
    daterange(checkin_date, checkout_date, '[)') with &&
  )
  where (status in ('pending_payment', 'confirmed'));

create table if not exists payments (
  id uuid primary key default uuid_generate_v4(),
  reservation_id uuid not null references reservations(id),
  provider text not null check (provider in ('mock', 'mercado_pago', 'asaas')),
  provider_payment_id text not null,
  status text not null default 'pending',
  amount numeric(10, 2) not null check (amount >= 0),
  pix_qr_code text,
  payment_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_payment_id)
);

create table if not exists notification_logs (
  id uuid primary key default uuid_generate_v4(),
  reservation_id uuid references reservations(id),
  channel text not null check (channel in ('whatsapp', 'email')),
  status text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_reservations_dates
  on reservations (checkin_date, checkout_date, status);

create index if not exists idx_rooms_category
  on rooms (category_id);

insert into room_categories (id, name, capacity, daily_rate, description)
values
  ('casal-standard', 'Casal Standard', 2, 280, 'Quarto confortavel para duas pessoas, com cama de casal e cafe da manha.'),
  ('casal-varanda', 'Casal com Varanda', 2, 360, 'Categoria casal com varanda privativa, vista aberta e enxoval premium.'),
  ('triplo', 'Triplo', 3, 430, 'Ideal para familias pequenas ou grupos de tres hospedes.'),
  ('familia', 'Familia', 5, 620, 'Ambiente amplo para familias, com uma cama de casal e camas auxiliares.')
on conflict (id) do nothing;

insert into rooms (category_id, name)
select 'casal-standard', 'Casal Standard ' || generate_series(1, 8)
on conflict do nothing;

insert into rooms (category_id, name)
select 'casal-varanda', 'Casal Varanda ' || generate_series(1, 4)
on conflict do nothing;

insert into rooms (category_id, name)
select 'triplo', 'Triplo ' || generate_series(1, 5)
on conflict do nothing;

insert into rooms (category_id, name)
select 'familia', 'Familia ' || generate_series(1, 3)
on conflict do nothing;
