-- Keep each issued identifier reserved, including after cancellation.
create table private.contract_numbers(code text primary key);
revoke all on private.contract_numbers from public,anon,authenticated;
create function private.issue_contract() returns text language plpgsql security definer set search_path='' as $$
declare c text;
begin
 for i in 1..200 loop
  c:=chr(65+floor(random()*26)::int)||chr(65+floor(random()*26)::int)||lpad(floor(random()*1000)::int::text,3,'0');
  insert into private.contract_numbers values(c) on conflict do nothing;
  if found then return c; end if;
 end loop;
 raise exception 'Não foi possível emitir código único';
end $$;
revoke all on function private.issue_contract() from public,anon,authenticated;
alter table public.commercial_orders add column contract_code text;
update public.commercial_orders set contract_code=private.issue_contract();
alter table public.commercial_orders alter column contract_code set not null,
 add unique(contract_code), add check(contract_code ~ '^[A-Z]{2}[0-9]{3}$');
create function private.assign_contract() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then new.contract_code:=private.issue_contract();
 else new.contract_code:=old.contract_code; end if;
 return new;
end $$;
create trigger assign_contract before insert or update of contract_code on public.commercial_orders
 for each row execute function private.assign_contract();

create table private.mp_members(
 id uuid primary key references public.profiles on delete cascade,
 job text not null,phone text not null,tabs text[] not null default '{}'
);
create table private.mp_shortcuts(id uuid primary key references public.profiles on delete cascade,tabs text[] not null);
revoke all on private.mp_members,private.mp_shortcuts from public,anon,authenticated;
create function private.mp_owner() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.uid()='1217b6f4-fba1-4c6c-8ac4-5700177129b0'::uuid and private.is_active_admin(),false)
$$;
create function private.mp_can(variadic allowed text[]) returns boolean language sql stable security definer set search_path='' as $$
 select private.mp_owner() or exists(select from private.mp_members m join public.profiles p using(id)
 where m.id=auth.uid() and p.active and p.role='employee' and m.tabs && allowed)
$$;
create function public.mp_session() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'full_name',p.full_name,'owner',private.mp_owner(),'job',coalesce(m.job,'Administrador'),
 'tabs',coalesce(m.tabs,'{}'),'shortcuts',s.tabs)
 from public.profiles p left join private.mp_members m using(id) left join private.mp_shortcuts s using(id)
 where p.id=auth.uid() and p.active and (private.mp_owner() or (m.id is not null and p.role='employee'))
$$;
create function public.mp_favorites(selected text[]) returns void language plpgsql security definer set search_path='' as $$
begin
 if public.mp_session() is null or cardinality(selected)>20 or exists(select from unnest(selected) t where not private.mp_can(t)) then raise exception 'Acesso negado'; end if;
 insert into private.mp_shortcuts values(auth.uid(),selected) on conflict(id) do update set tabs=excluded.tabs;
end $$;
create function public.mp_team() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.mp_owner() then raise exception 'Acesso negado'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'full_name',p.full_name,'email',u.email,'active',p.active,'job',m.job,'phone',m.phone,'tabs',m.tabs) order by p.full_name),'[]')
 from private.mp_members m join public.profiles p using(id) join auth.users u using(id));
end $$;
create function public.mp_member(target uuid,full_name_input text,job_input text,phone_input text,selected text[],enabled boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.mp_owner() or target=auth.uid() then raise exception 'Acesso negado'; end if;
 if trim(full_name_input)='' or trim(job_input)='' or not (selected <@ array['Painel da Produção','Painel Financeiro','Produção','Estoque','Matérias-primas','Produtos e fórmulas','Pedidos','Clientes','Vendedores','Recebimentos','Resumo vendas','Painel vendedores','Fornecedores','Plano de contas','Contas','DRE','DFC']) then raise exception 'Dados inválidos'; end if;
 update public.profiles set full_name=trim(full_name_input),active=enabled where id=target and role='employee'
 and exists(select from auth.users u where u.id=target and u.raw_app_meta_data->>'mp_staff'='true');
 if not found then raise exception 'Conta inválida'; end if;
 insert into private.mp_members values(target,trim(job_input),trim(phone_input),selected)
 on conflict(id) do update set job=excluded.job,phone=excluded.phone,tabs=excluded.tabs;
end $$;
revoke execute on function public.mp_session(),public.mp_favorites(text[]),public.mp_team(),public.mp_member(uuid,text,text,text,text[],boolean),private.mp_owner(),private.mp_can(text[]) from public,anon;
grant execute on function public.mp_session(),public.mp_favorites(text[]),public.mp_team(),public.mp_member(uuid,text,text,text,text[],boolean),private.mp_owner(),private.mp_can(text[]) to authenticated;
-- Read dependencies of each screen, including related records used for totals.
do $policies$
declare r record; cond text; op text;
begin
 for r in select * from (values
 ('production_records','Produção|Painel da Produção|Estoque',''),
 ('production_periods','Produção|Painel da Produção',''),
 ('raw_materials','Matérias-primas|Produção|Painel da Produção|Estoque|Produtos e fórmulas|DRE','Matérias-primas'),
 ('stock_movements','Matérias-primas|Painel da Produção|Estoque|DRE',''),
 ('products','Produtos e fórmulas|Produção|Estoque|Painel da Produção|Pedidos|DFC',''),
 ('product_formula_items','Produtos e fórmulas',''),
 ('product_packaging_items','Produtos e fórmulas',''),
 ('finished_goods_stock','Pedidos|Estoque',''),
 ('finished_goods_movements','Estoque|DFC|DRE',''),
 ('clients','Clientes|Pedidos|Recebimentos|Resumo vendas|Painel vendedores','Clientes'),
 ('sellers','Vendedores|Pedidos|Recebimentos|Resumo vendas|Painel vendedores','Vendedores'),
 ('commercial_orders','Pedidos|Recebimentos|Resumo vendas|Painel vendedores|Painel Financeiro|DRE|DFC',''),
 ('commercial_order_items','Pedidos|Resumo vendas|Painel vendedores',''),
 ('commercial_order_status_history','Pedidos|Recebimentos|Resumo vendas|Painel vendedores|DRE|DFC',''),
 ('commercial_order_installments','Pedidos|Recebimentos|Resumo vendas|Painel vendedores|Painel Financeiro|DFC',''),
 ('seller_customer_complaints','Painel vendedores','Painel vendedores'),
 ('financial_entries','Contas|Painel Financeiro|DRE|DFC','Contas'),
 ('chart_accounts','Plano de contas|Contas|Painel Financeiro|DRE|DFC','Plano de contas'),
 ('financial_suppliers','Fornecedores|Contas|DRE','Fornecedores'),
 ('financial_settlements','Contas|Painel Financeiro|DFC',''),
 ('cash_flow_daily_openings','DFC|Painel Financeiro','DFC')
 ) as t(tbl,readers,writer) loop
 execute format('create policy mp_read on public.%I for select to authenticated using ((select private.mp_can(variadic %L::text[])))',r.tbl,string_to_array(r.readers,'|'));
 if r.writer<>'' then
  cond:=format('(select private.mp_can(%L))',r.writer);
  execute format('create policy mp_insert on public.%I for insert to authenticated with check (%s)',r.tbl,cond);
  execute format('create policy mp_update on public.%I for update to authenticated using (%s) with check (%s)',r.tbl,cond,cond);
 end if;
 if r.tbl='seller_customer_complaints' then execute format('create policy mp_remove on public.%I for delete to authenticated using (%s)',r.tbl,cond); end if;
 end loop;
end $policies$;
-- Keep existing validation and stock reconciliation in the transactional routines.
do $routines$
declare r record; def text;
begin
 for r in select p.oid,p.oid::regprocedure sig,t.tab from pg_proc p join (values
 ('create_production','Produção'),('update_production','Produção'),('delete_production','Produção'),
 ('save_product_with_formula_v3','Produtos e fórmulas'),('delete_product','Produtos e fórmulas'),
 ('delete_raw_material','Matérias-primas'),('register_stock_movement','Matérias-primas'),('delete_stock_movement','Matérias-primas'),('update_raw_material_unit','Matérias-primas'),
 ('save_commercial_order_v2','Pedidos'),('set_commercial_order_status','Pedidos'),('delete_commercial_order','Pedidos'),
 ('delete_client','Clientes'),('delete_seller','Vendedores'),('set_commercial_installment_received','Recebimentos'),
 ('delete_financial_supplier','Fornecedores'),('delete_chart_account','Plano de contas'),('settle_financial_entry','Contas'),
 ('delete_financial_settlement','Contas'),('delete_financial_entry','Contas'),
 ('refresh_finished_goods_cpv_after_stock_exit','Produção'',''Matérias-primas')
 ) as t(fn,tab) on p.proname=t.fn where pronamespace='public'::regnamespace loop
 def:=pg_get_functiondef(r.oid);
 if position('private.is_active_admin()' in def)=0 then raise exception 'Unexpected guard %',r.sig;end if;
 execute replace(def,'private.is_active_admin()', 'private.mp_can('''||r.tab||''')');
 execute format('alter function %s security definer',r.sig);
 execute format('alter function %s set search_path to %L',r.sig,'');
 end loop;
end $routines$;
