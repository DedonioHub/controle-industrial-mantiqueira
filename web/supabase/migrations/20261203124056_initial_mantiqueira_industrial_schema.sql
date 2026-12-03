-- Mantiqueira Industrial - initial schema
create extension if not exists pgcrypto;
create schema if not exists private;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'employee' check (role in ('admin','employee')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.raw_materials (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  unit text not null default 'kg',
  cost_per_kg numeric(14,4) not null default 0 check (cost_per_kg >= 0),
  stock_kg numeric(14,3) not null default 0 check (stock_kg >= 0),
  minimum_stock_kg numeric(14,3) not null default 0 check (minimum_stock_kg >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  brand text not null default 'Mantiqueira Pet',
  bag_weight_kg numeric(10,3) not null check (bag_weight_kg > 0),
  sale_price numeric(14,2) not null default 0 check (sale_price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand, name)
);
create table public.product_formula_items (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  raw_material_id uuid not null references public.raw_materials(id) on delete restrict,
  quantity_kg numeric(14,4) not null check (quantity_kg > 0),
  created_at timestamptz not null default now(),
  unique (product_id, raw_material_id)
);
create table public.production_records (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  production_date date not null,
  bags integer not null check (bags > 0),
  total_kg numeric(14,3) not null check (total_kg > 0),
  start_time time,
  end_time time,
  total_minutes integer not null default 0 check (total_minutes >= 0),
  stoppage_minutes integer not null default 0 check (stoppage_minutes >= 0),
  stoppage_notes text not null default '',
  notes text not null default '',
  ingredient_cost numeric(14,2) not null default 0,
  estimated_revenue numeric(14,2) not null default 0,
  milling_tons_per_hour numeric(12,4) not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.production_periods (
  id uuid primary key default gen_random_uuid(),
  production_id uuid not null references public.production_records(id) on delete cascade,
  period_number integer not null,
  start_time time not null,
  end_time time not null,
  duration_minutes integer not null check (duration_minutes >= 0),
  frequency_hz numeric(10,3) not null check (frequency_hz >= 0),
  bags integer not null default 0 check (bags >= 0),
  total_kg numeric(14,3) not null default 0 check (total_kg >= 0),
  tons_per_hour numeric(12,4) not null default 0,
  is_estimated boolean not null default true,
  unique (production_id, period_number)
);
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  raw_material_id uuid not null references public.raw_materials(id) on delete restrict,
  movement_type text not null check (movement_type in ('entry','exit','adjustment')),
  quantity_kg numeric(14,3) not null check (quantity_kg > 0),
  unit_cost numeric(14,4) not null default 0 check (unit_cost >= 0),
  movement_date date not null default current_date,
  description text not null default '',
  production_id uuid references public.production_records(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_production_date on public.production_records (production_date desc);
create index idx_production_product on public.production_records (product_id);
create index idx_period_production on public.production_periods (production_id);
create index idx_stock_movement_date on public.stock_movements (movement_date desc);
create index idx_stock_movement_material on public.stock_movements (raw_material_id);
create index idx_audit_created on public.audit_logs (created_at desc);

create or replace function private.is_active_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin' and p.active = true
  );
$$;
revoke all on function private.is_active_admin() from public, anon;
grant execute on function private.is_active_admin() to authenticated;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), 'employee')
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users
for each row execute procedure private.handle_new_user();

alter table public.profiles enable row level security;
alter table public.raw_materials enable row level security;
alter table public.products enable row level security;
alter table public.product_formula_items enable row level security;
alter table public.production_records enable row level security;
alter table public.production_periods enable row level security;
alter table public.stock_movements enable row level security;
alter table public.audit_logs enable row level security;

create policy "Profiles visible to self or admin" on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select private.is_active_admin()));
create policy "Admin manages profiles" on public.profiles for all to authenticated
using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "Admin manages raw materials" on public.raw_materials for all to authenticated
using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "Admin manages products" on public.products for all to authenticated
using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "Admin manages formula items" on public.product_formula_items for all to authenticated
using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "Admin manages production records" on public.production_records for all to authenticated
using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "Admin manages production periods" on public.production_periods for all to authenticated
using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "Admin manages stock movements" on public.stock_movements for all to authenticated
using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "Admin reads audit logs" on public.audit_logs for select to authenticated
using ((select private.is_active_admin()));
create policy "Admin inserts audit logs" on public.audit_logs for insert to authenticated
with check ((select private.is_active_admin()));

grant select, insert, update, delete on
  public.profiles, public.raw_materials, public.products, public.product_formula_items,
  public.production_records, public.production_periods, public.stock_movements, public.audit_logs
to authenticated;
revoke all on all tables in schema public from anon;
