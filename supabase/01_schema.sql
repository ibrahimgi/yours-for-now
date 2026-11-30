-- Yours for Now: schema for the Checkpoint 5 build (Shout: ask, owner answers, offer)
create extension if not exists pgcrypto;

create table public.buildings (
  id text primary key,
  name text not null
);

create table public.walk_minutes (
  from_building text not null references public.buildings(id),
  to_building text not null references public.buildings(id),
  minutes int not null check (minutes between 1 and 60),
  primary key (from_building, to_building)
);

create table public.people (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (char_length(first_name) between 1 and 20),
  building_id text not null references public.buildings(id),
  role text not null check (role in ('borrow','lend','both')),
  paused boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.people(id) on delete cascade,
  kind text not null,                 -- what people search for: 'projector', 'speaker', ...
  name text not null check (char_length(name) between 1 and 40),
  category text not null check (category in ('Electronics','Party and hosting','Games','Moving','Study','Other')),
  price_type text not null check (price_type in ('per_night','flat','pwyw','free')),
  price_cents int not null default 0 check (price_cents between 0 and 30000),
  deposit_cents int not null default 0 check (deposit_cents in (0,2000,4000,6000,8000,10000,15000,20000)),
  paused_until timestamptz,
  created_at timestamptz not null default now()
);
create index on public.items (kind);

create table public.owner_busy (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.people(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at > starts_at)
);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  borrower_id uuid not null references public.people(id),
  kind text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  budget_cents int,                    -- null = any price, 0 = free only
  note text check (note is null or char_length(note) <= 140),
  status text not null default 'asking' check (status in ('asking','offer','accepted','cancelled','no_match')),
  accepted_ask_id uuid,
  round int not null default 1,
  round_started_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '7 days')
);

create table public.asks (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests(id) on delete cascade,
  owner_id uuid not null references public.people(id),
  item_id uuid not null references public.items(id),
  owner_number int not null,           -- "Owner 1", "Owner 2" on the borrower's screen
  walk_min int not null,
  total_cents int not null,
  round int not null,
  status text not null default 'waiting' check (status in ('waiting','yes','no','not_this_week','closed')),
  pickup_times timestamptz[],
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 hour',
  answered_at timestamptz,
  unique (request_id, owner_id)
);
create index on public.asks (owner_id);
create index on public.asks (request_id);

-- ---------- Row level security: anyone may read the demo data; all writes go through the functions below ----------
alter table public.buildings enable row level security;
alter table public.walk_minutes enable row level security;
alter table public.people enable row level security;
alter table public.items enable row level security;
alter table public.owner_busy enable row level security;
alter table public.requests enable row level security;
alter table public.asks enable row level security;

create policy "read buildings" on public.buildings for select using (true);
create policy "read walk minutes" on public.walk_minutes for select using (true);
create policy "read people" on public.people for select using (true);
create policy "read items" on public.items for select using (true);
create policy "read busy" on public.owner_busy for select using (true);
create policy "read requests" on public.requests for select using (true);
create policy "read asks" on public.asks for select using (true);

alter publication supabase_realtime add table public.asks, public.requests;
