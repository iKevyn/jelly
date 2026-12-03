// Shared by the app (lib/db.ts) and the scripts in scripts/.
export const SCHEMA = `
create table if not exists stores(
  id text primary key,
  name text not null,
  platform text not null default 'shopify',
  domain text not null,
  color text not null default '#e8e8ed',
  public_key text not null,
  webhook_secret text,
  shot_hide_css text,
  created_at timestamptz not null default now()
);
create table if not exists users(
  id serial primary key,
  email text unique not null,
  name text not null,
  password_hash text not null,
  role text not null check (role in ('admin','client')),
  store_id text references stores(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (role = 'admin' or store_id is not null)
);
create table if not exists elements(
  store_id text not null references stores(id) on delete cascade,
  key text not null,
  name text not null,
  type text not null default 'secao',
  location text,
  page_url text,
  selector text,
  active boolean not null default true,
  first_seen timestamptz not null default now(),
  last_seen timestamptz,
  shot bytea,
  shot_at timestamptz,
  shot_ok boolean,
  primary key(store_id, key)
);
create table if not exists events(
  id bigserial primary key,
  store_id text not null,
  element_key text,
  kind text not null,
  variant text,
  sid text not null,
  device text,
  source text,
  path text,
  ts timestamptz not null default now()
);
create index if not exists events_store_ts on events(store_id, ts);
create table if not exists orders(
  store_id text not null references stores(id) on delete cascade,
  order_id text not null,
  total numeric not null default 0,
  element_key text,
  variant text,
  assisted text[],
  sid text,
  source text,
  device text,
  via text,
  ts timestamptz not null default now(),
  primary key(store_id, order_id)
);
create index if not exists orders_store_ts on orders(store_id, ts);
alter table stores add column if not exists brand_primary text;
alter table stores add column if not exists brand_accent text;
alter table stores add column if not exists brand_logo bytea;
alter table stores add column if not exists brand_logo_bg text;
alter table stores add column if not exists brand_at timestamptz;
alter table stores add column if not exists brand_locked boolean not null default false;
alter table stores add column if not exists brand_icon bytea;
alter table orders add column if not exists alias text;
create index if not exists orders_alias on orders(store_id, alias);
create table if not exists login_fails(
  email text not null,
  ts timestamptz not null default now()
);
alter table orders add column if not exists offer_total numeric;
alter table elements add column if not exists holdout int not null default 0;
create index if not exists login_fails_email_ts on login_fails(email, ts);
create table if not exists invites(
  token text primary key,
  store_id text not null references stores(id) on delete cascade,
  label text,
  created_by int,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by int
);
alter table orders add column if not exists ab text;
create index if not exists events_ab on events(store_id, element_key) where kind = 'ab';
`;
