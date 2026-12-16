create table public.fio_de_ouro_state (
  id text primary key default 'main' check (id = 'main'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by uuid not null default auth.uid() references auth.users(id)
);

alter table public.fio_de_ouro_state enable row level security;

revoke all on table public.fio_de_ouro_state from anon, public;
grant select, insert, update, delete on table public.fio_de_ouro_state to authenticated;

create policy fio_de_ouro_state_active_admin_all
  on public.fio_de_ouro_state
  for all
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
