create table public.seller_customer_complaints (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers(id) on delete restrict,
  client_id uuid not null references public.clients(id) on delete restrict,
  order_id uuid references public.commercial_orders(id) on delete set null,
  complaint_date date not null default current_date,
  category text not null default 'Atendimento',
  description text not null,
  status text not null default 'aberta' check(status in ('aberta','em_andamento','resolvida','cancelada')),
  resolution text not null default '',
  resolved_at timestamptz,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index seller_complaints_seller_date_idx on public.seller_customer_complaints(seller_id,complaint_date desc);
create index seller_complaints_client_date_idx on public.seller_customer_complaints(client_id,complaint_date desc);
create index seller_complaints_status_idx on public.seller_customer_complaints(status,complaint_date desc);

alter table public.seller_customer_complaints enable row level security;
create policy seller_complaints_admin_select on public.seller_customer_complaints
  for select to authenticated using (private.is_active_admin());
create policy seller_complaints_admin_insert on public.seller_customer_complaints
  for insert to authenticated with check (private.is_active_admin());
create policy seller_complaints_admin_update on public.seller_customer_complaints
  for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy seller_complaints_admin_delete on public.seller_customer_complaints
  for delete to authenticated using (private.is_active_admin());
grant select,insert,update,delete on public.seller_customer_complaints to authenticated;