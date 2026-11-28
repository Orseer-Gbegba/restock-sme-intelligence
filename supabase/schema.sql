-- ReStock Supabase schema (PostgreSQL)
-- Run this in Supabase SQL Editor after creating a project.
create extension if not exists pgcrypto;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sku text not null,
  name text not null,
  category text default 'General',
  unit text default 'unit',
  cost numeric(14,2) not null default 0,
  price numeric(14,2) not null default 0,
  stock numeric(14,2) not null default 0,
  reorder numeric(14,2) not null default 0,
  expiry date,
  sold30 numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity numeric(14,2) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit_cost numeric(14,2) not null default 0,
  total numeric(14,2) not null check (total >= 0),
  created_at timestamptz not null default now()
);
create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  supplier text,
  quantity numeric(14,2) not null check (quantity > 0),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  total numeric(14,2) not null check (total >= 0),
  created_at timestamptz not null default now()
);
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  description text not null,
  amount numeric(14,2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.purchases enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "Users manage own products" on public.products;
create policy "Users manage own products" on public.products for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own sales" on public.sales;
create policy "Users manage own sales" on public.sales for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own purchases" on public.purchases;
create policy "Users manage own purchases" on public.purchases for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users manage own expenses" on public.expenses;
create policy "Users manage own expenses" on public.expenses for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists products_user_id_idx on public.products(user_id);
create index if not exists sales_user_created_idx on public.sales(user_id, created_at desc);
create index if not exists purchases_user_created_idx on public.purchases(user_id, created_at desc);
create index if not exists expenses_user_created_idx on public.expenses(user_id, created_at desc);

-- One business profile per authenticated account.
create table if not exists public.business_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null,
  owner_name text,
  sector text default 'Retail',
  location text default 'Nigeria',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.business_profiles enable row level security;
drop policy if exists "Users manage own business profile" on public.business_profiles;
create policy "Users manage own business profile" on public.business_profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
