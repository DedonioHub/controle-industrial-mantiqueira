create table public.cash_flow_daily_openings (
  movement_date date primary key,
  opening_balance numeric(14,2) not null default 0 check (opening_balance >= 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cash_flow_daily_openings enable row level security;

create policy cash_flow_daily_openings_admin_select
  on public.cash_flow_daily_openings for select
  to authenticated using (private.is_active_admin());

create policy cash_flow_daily_openings_admin_insert
  on public.cash_flow_daily_openings for insert
  to authenticated with check (private.is_active_admin());

create policy cash_flow_daily_openings_admin_update
  on public.cash_flow_daily_openings for update
  to authenticated using (private.is_active_admin())
  with check (private.is_active_admin());

grant select, insert, update on public.cash_flow_daily_openings to authenticated;
