create table public.financial_suppliers (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null,
  trade_name text not null default '',
  document text not null default '',
  state_registration text not null default '',
  email text not null default '',
  phone text not null default '',
  whatsapp text not null default '',
  contact_person text not null default '',
  postal_code text not null default '',
  street text not null default '',
  street_number text not null default '',
  complement text not null default '',
  district text not null default '',
  city text not null default '',
  state text not null default '',
  notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index financial_suppliers_document_active_unique
on public.financial_suppliers(document) where document<>'' and active;

create table public.chart_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  dre_group smallint not null check (dre_group between 1 and 8),
  direction text not null check (direction in ('entrada','saida')),
  description text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index chart_accounts_group_idx on public.chart_accounts(dre_group,code);

create table public.financial_entries (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.financial_suppliers(id) on delete restrict,
  account_id uuid not null references public.chart_accounts(id) on delete restrict,
  description text not null,
  document_number text not null default '',
  entry_type text not null check (entry_type in ('entrada','saida')),
  issue_date date not null default current_date,
  competence_date date not null default current_date,
  due_date date,
  amount numeric(14,2) not null check (amount>0),
  notes text not null default '',
  active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index financial_entries_competence_idx on public.financial_entries(competence_date desc);
create index financial_entries_due_idx on public.financial_entries(due_date) where active;
create index financial_entries_account_idx on public.financial_entries(account_id,competence_date desc);
create index financial_entries_supplier_idx on public.financial_entries(supplier_id,competence_date desc);

create table public.financial_settlements (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.financial_entries(id) on delete cascade,
  settlement_date date not null default current_date,
  amount numeric(14,2) not null check (amount>0),
  description text not null default '',
  settled_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index financial_settlements_date_idx on public.financial_settlements(settlement_date desc);
create index financial_settlements_entry_idx on public.financial_settlements(entry_id,settlement_date desc);

do $$
declare t text;
begin
  foreach t in array array['financial_suppliers','chart_accounts','financial_entries','financial_settlements']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('create policy %I on public.%I for select to authenticated using (private.is_active_admin())',t||'_admin_select',t);
  end loop;
end $$;
create policy financial_suppliers_admin_insert on public.financial_suppliers for insert to authenticated with check (private.is_active_admin());
create policy financial_suppliers_admin_update on public.financial_suppliers for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy financial_suppliers_admin_delete on public.financial_suppliers for delete to authenticated using (private.is_active_admin());
create policy chart_accounts_admin_insert on public.chart_accounts for insert to authenticated with check (private.is_active_admin());
create policy chart_accounts_admin_update on public.chart_accounts for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy chart_accounts_admin_delete on public.chart_accounts for delete to authenticated using (private.is_active_admin());
create policy financial_entries_admin_insert on public.financial_entries for insert to authenticated with check (private.is_active_admin());
create policy financial_entries_admin_update on public.financial_entries for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy financial_entries_admin_delete on public.financial_entries for delete to authenticated using (private.is_active_admin());
create policy financial_settlements_admin_insert on public.financial_settlements for insert to authenticated with check (private.is_active_admin());
create policy financial_settlements_admin_update on public.financial_settlements for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy financial_settlements_admin_delete on public.financial_settlements for delete to authenticated using (private.is_active_admin());
grant select,insert,update,delete on public.financial_suppliers,public.chart_accounts,public.financial_entries,public.financial_settlements to authenticated;

insert into public.chart_accounts(code,name,dre_group,direction,description) values
 ('1.01','Vendas de produtos',1,'entrada','Receita de pedidos efetivamente entregues'),
 ('1.02','Outras receitas operacionais',1,'entrada','Outras receitas da atividade principal'),
 ('2.01','Impostos e deduções sobre vendas',2,'saida','Impostos, devoluções e abatimentos sobre receita'),
 ('3.01','Custo das mercadorias vendidas',3,'saida','Custos reconhecidos na venda dos produtos'),
 ('3.02','Fretes e custos diretos de venda',3,'saida','Custos diretamente relacionados à venda'),
 ('4.01','Despesas administrativas',4,'saida','Despesas administrativas e estrutura'),
 ('4.02','Despesas comerciais',4,'saida','Despesas comerciais e comissões'),
 ('4.03','Despesas com pessoal',4,'saida','Salários, encargos e benefícios'),
 ('4.04','Despesas de produção',4,'saida','Energia, manutenção e despesas industriais'),
 ('5.01','Receitas financeiras',5,'entrada','Juros recebidos e rendimentos'),
 ('5.02','Despesas financeiras',5,'saida','Juros, tarifas e encargos financeiros'),
 ('6.01','Outras receitas não operacionais',6,'entrada','Receitas fora da atividade principal'),
 ('6.02','Outras despesas não operacionais',6,'saida','Despesas fora da atividade principal'),
 ('7.01','Investimentos e imobilizado',7,'saida','Máquinas, equipamentos e investimentos'),
 ('8.01','Entradas e movimentações',8,'entrada','Transferências e outras entradas de caixa'),
 ('8.02','Saídas e movimentações',8,'saida','Transferências e outras saídas de caixa')
on conflict(code) do nothing;

create or replace function public.settle_financial_entry(
  p_entry_id uuid,p_settlement_date date,p_amount numeric,p_description text default ''
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_total numeric;v_settled numeric;v_remaining numeric;v_settlement_id uuid;
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  select amount into v_total from public.financial_entries where id=p_entry_id and active for update;
  if not found then raise exception 'Conta não encontrada ou arquivada.'; end if;
  select coalesce(sum(amount),0) into v_settled from public.financial_settlements where entry_id=p_entry_id;
  v_remaining:=v_total-v_settled;
  if p_amount is null or p_amount<=0 or p_amount>v_remaining+0.01 then
    raise exception 'Valor inválido. Saldo em aberto: %.',round(v_remaining,2);
  end if;
  insert into public.financial_settlements(entry_id,settlement_date,amount,description,settled_by)
  values(p_entry_id,coalesce(p_settlement_date,current_date),p_amount,coalesce(p_description,''),(select auth.uid()))
  returning id into v_settlement_id;
  return v_settlement_id;
end;
$$;

create or replace function public.delete_financial_settlement(p_settlement_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  delete from public.financial_settlements where id=p_settlement_id;
  if not found then raise exception 'Baixa não encontrada.'; end if;
  return true;
end;
$$;

create or replace function public.delete_financial_entry(p_entry_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  if exists(select 1 from public.financial_settlements where entry_id=p_entry_id) then
    raise exception 'Esta conta possui baixas. Desfaça as baixas antes de excluir o lançamento.';
  end if;
  delete from public.financial_entries where id=p_entry_id;
  if not found then raise exception 'Conta não encontrada.'; end if;
  return true;
end;
$$;

create or replace function public.delete_chart_account(p_account_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  if exists(select 1 from public.financial_entries where account_id=p_account_id) then
    update public.chart_accounts set active=false,updated_at=now() where id=p_account_id;
    return 'archived';
  end if;
  delete from public.chart_accounts where id=p_account_id;
  if not found then raise exception 'Conta contábil não encontrada.'; end if;
  return 'deleted';
end;
$$;

create or replace function public.delete_financial_supplier(p_supplier_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  if exists(select 1 from public.financial_entries where supplier_id=p_supplier_id) then
    update public.financial_suppliers set active=false,updated_at=now() where id=p_supplier_id;
    return 'archived';
  end if;
  delete from public.financial_suppliers where id=p_supplier_id;
  if not found then raise exception 'Fornecedor não encontrado.'; end if;
  return 'deleted';
end;
$$;

revoke all on function public.settle_financial_entry(uuid,date,numeric,text) from public,anon;
revoke all on function public.delete_financial_settlement(uuid) from public,anon;
revoke all on function public.delete_financial_entry(uuid) from public,anon;
revoke all on function public.delete_chart_account(uuid) from public,anon;
revoke all on function public.delete_financial_supplier(uuid) from public,anon;
grant execute on function public.settle_financial_entry(uuid,date,numeric,text) to authenticated;
grant execute on function public.delete_financial_settlement(uuid) to authenticated;
grant execute on function public.delete_financial_entry(uuid) to authenticated;
grant execute on function public.delete_chart_account(uuid) to authenticated;
grant execute on function public.delete_financial_supplier(uuid) to authenticated;
