-- Commercial CRM, kanban orders and finished-goods inventory.

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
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
create unique index clients_document_unique on public.clients(document) where document <> '' and active;

create table public.sellers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null default '',
  phone text not null default '',
  whatsapp text not null default '',
  document text not null default '',
  commission_rate numeric(8,4) not null default 0 check (commission_rate >= 0),
  notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index sellers_document_unique on public.sellers(document) where document <> '' and active;

create table public.commercial_orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  client_id uuid not null references public.clients(id),
  seller_id uuid references public.sellers(id),
  order_date date not null default current_date,
  expected_delivery_date date,
  payment_method text not null check (payment_method in ('boleto','pix','dinheiro','cartao_debito','cartao_credito','misto')),
  payment_installments integer not null default 1 check (payment_installments >= 1),
  first_due_date date,
  payment_details text not null default '',
  payment_mix jsonb not null default '[]'::jsonb,
  status text not null default 'na_fila' check (status in ('na_fila','producao','faturado','a_caminho','entregue')),
  notes text not null default '',
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index commercial_orders_date_idx on public.commercial_orders(order_date desc);
create index commercial_orders_status_idx on public.commercial_orders(status);

create table public.commercial_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.commercial_orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity_bags integer not null check (quantity_bags > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  line_total numeric(14,2) generated always as (quantity_bags * unit_price) stored,
  created_at timestamptz not null default now()
);
create index commercial_order_items_order_idx on public.commercial_order_items(order_id);

create table public.commercial_order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.commercial_orders(id) on delete cascade,
  old_status text,
  new_status text not null,
  changed_at timestamptz not null default now(),
  changed_by uuid references auth.users(id),
  notes text not null default ''
);
create index commercial_order_history_order_idx on public.commercial_order_status_history(order_id,changed_at desc);

create table public.finished_goods_stock (
  product_id uuid primary key references public.products(id) on delete restrict,
  quantity_bags numeric(14,3) not null default 0 check (quantity_bags >= 0),
  updated_at timestamptz not null default now()
);

create table public.finished_goods_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  movement_type text not null check (movement_type in ('production_in','production_correction_out','order_out','manual_in','manual_out')),
  quantity_bags numeric(14,3) not null check (quantity_bags > 0),
  movement_date date not null default current_date,
  production_id uuid,
  order_id uuid,
  description text not null default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index finished_goods_movements_date_idx on public.finished_goods_movements(movement_date desc);
create index finished_goods_movements_product_idx on public.finished_goods_movements(product_id,movement_date desc);

do $$
declare t text;
begin
  foreach t in array array[
    'clients','sellers','commercial_orders','commercial_order_items',
    'commercial_order_status_history','finished_goods_stock','finished_goods_movements'
  ]
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('create policy %I on public.%I for select to authenticated using (private.is_active_admin())',t||'_admin_select',t);
  end loop;
end $$;

create policy clients_admin_insert on public.clients for insert to authenticated with check (private.is_active_admin());
create policy clients_admin_update on public.clients for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy clients_admin_delete on public.clients for delete to authenticated using (private.is_active_admin());
create policy sellers_admin_insert on public.sellers for insert to authenticated with check (private.is_active_admin());
create policy sellers_admin_update on public.sellers for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy sellers_admin_delete on public.sellers for delete to authenticated using (private.is_active_admin());
create policy orders_admin_insert on public.commercial_orders for insert to authenticated with check (private.is_active_admin());
create policy orders_admin_update on public.commercial_orders for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy orders_admin_delete on public.commercial_orders for delete to authenticated using (private.is_active_admin());
create policy order_items_admin_insert on public.commercial_order_items for insert to authenticated with check (private.is_active_admin());
create policy order_items_admin_update on public.commercial_order_items for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy order_items_admin_delete on public.commercial_order_items for delete to authenticated using (private.is_active_admin());
create policy order_history_admin_insert on public.commercial_order_status_history for insert to authenticated with check (private.is_active_admin());

grant select,insert,update,delete on public.clients,public.sellers,public.commercial_orders,public.commercial_order_items to authenticated;
grant select on public.commercial_order_status_history,public.finished_goods_stock,public.finished_goods_movements to authenticated;
grant usage,select on sequence public.commercial_orders_order_number_seq,public.commercial_order_status_history_id_seq to authenticated;

create or replace function public.ensure_finished_goods_stock_row()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.finished_goods_stock(product_id,quantity_bags)
  values(new.id,0) on conflict(product_id) do nothing;
  return new;
end;
$$;
create trigger products_finished_goods_stock
after insert on public.products
for each row execute function public.ensure_finished_goods_stock_row();

insert into public.finished_goods_stock(product_id,quantity_bags)
select p.id,0 from public.products p
on conflict(product_id) do nothing;

create or replace function public.sync_finished_goods_from_production()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_delta numeric;
  v_available numeric;
begin
  if tg_op='INSERT' then
    insert into public.finished_goods_stock(product_id,quantity_bags)
    values(new.product_id,new.bags)
    on conflict(product_id) do update
      set quantity_bags=public.finished_goods_stock.quantity_bags+excluded.quantity_bags,updated_at=now();
    insert into public.finished_goods_movements(
      product_id,movement_type,quantity_bags,movement_date,production_id,description,created_by
    ) values(new.product_id,'production_in',new.bags,new.production_date,new.id,'Entrada automática da produção',new.created_by);
    return new;
  elsif tg_op='UPDATE' then
    if old.product_id=new.product_id then
      v_delta:=new.bags-old.bags;
      if v_delta>0 then
        update public.finished_goods_stock set quantity_bags=quantity_bags+v_delta,updated_at=now()
        where product_id=new.product_id;
        insert into public.finished_goods_movements(product_id,movement_type,quantity_bags,movement_date,production_id,description,created_by)
        values(new.product_id,'production_in',v_delta,new.production_date,new.id,'Acréscimo por edição da produção',new.created_by);
      elsif v_delta<0 then
        select quantity_bags into v_available from public.finished_goods_stock where product_id=old.product_id for update;
        if coalesce(v_available,0)<abs(v_delta) then raise exception 'Não é possível reduzir esta produção: parte dos produtos acabados já foi faturada.'; end if;
        update public.finished_goods_stock set quantity_bags=quantity_bags-abs(v_delta),updated_at=now()
        where product_id=old.product_id;
        insert into public.finished_goods_movements(product_id,movement_type,quantity_bags,movement_date,production_id,description,created_by)
        values(old.product_id,'production_correction_out',abs(v_delta),new.production_date,new.id,'Redução por edição da produção',new.created_by);
      end if;
    else
      select quantity_bags into v_available from public.finished_goods_stock where product_id=old.product_id for update;
      if coalesce(v_available,0)<old.bags then raise exception 'Não é possível trocar o produto desta produção: parte do estoque já foi faturada.'; end if;
      update public.finished_goods_stock set quantity_bags=quantity_bags-old.bags,updated_at=now() where product_id=old.product_id;
      insert into public.finished_goods_movements(product_id,movement_type,quantity_bags,movement_date,production_id,description,created_by)
      values(old.product_id,'production_correction_out',old.bags,new.production_date,new.id,'Estorno por troca do produto na produção',new.created_by);
      insert into public.finished_goods_stock(product_id,quantity_bags) values(new.product_id,new.bags)
      on conflict(product_id) do update set quantity_bags=public.finished_goods_stock.quantity_bags+excluded.quantity_bags,updated_at=now();
      insert into public.finished_goods_movements(product_id,movement_type,quantity_bags,movement_date,production_id,description,created_by)
      values(new.product_id,'production_in',new.bags,new.production_date,new.id,'Entrada por troca do produto na produção',new.created_by);
    end if;
    return new;
  elsif tg_op='DELETE' then
    select quantity_bags into v_available from public.finished_goods_stock where product_id=old.product_id for update;
    if coalesce(v_available,0)<old.bags then raise exception 'Não é possível excluir esta produção: parte dos produtos acabados já foi faturada.'; end if;
    update public.finished_goods_stock set quantity_bags=quantity_bags-old.bags,updated_at=now() where product_id=old.product_id;
    insert into public.finished_goods_movements(product_id,movement_type,quantity_bags,movement_date,production_id,description,created_by)
    values(old.product_id,'production_correction_out',old.bags,old.production_date,old.id,'Estorno da produção excluída',old.created_by);
    return old;
  end if;
  return null;
end;
$$;
create trigger production_finished_goods_sync
after insert or update of product_id,bags or delete on public.production_records
for each row execute function public.sync_finished_goods_from_production();

insert into public.finished_goods_stock(product_id,quantity_bags)
select p.id,coalesce(sum(r.bags),0)
from public.products p
left join public.production_records r on r.product_id=p.id
group by p.id
on conflict(product_id) do update set quantity_bags=excluded.quantity_bags,updated_at=now();

insert into public.finished_goods_movements(product_id,movement_type,quantity_bags,movement_date,production_id,description,created_by)
select r.product_id,'production_in',r.bags,r.production_date,r.id,'Carga inicial do histórico de produção',r.created_by
from public.production_records r
where not exists(select 1 from public.finished_goods_movements m where m.production_id=r.id and m.movement_type='production_in');

create or replace function public.save_commercial_order(
  p_order_id uuid,p_client_id uuid,p_seller_id uuid,p_order_date date,p_expected_delivery_date date,
  p_payment_method text,p_payment_installments integer,p_first_due_date date,p_payment_details text,
  p_payment_mix jsonb,p_notes text,p_items jsonb
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_order_id uuid;v_status text;v_item jsonb;v_product_id uuid;v_qty integer;v_price numeric;
  v_total numeric:=0;v_stock numeric;v_record record;
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  if not exists(select 1 from public.clients where id=p_client_id and active) then raise exception 'Selecione um cliente ativo.'; end if;
  if p_seller_id is not null and not exists(select 1 from public.sellers where id=p_seller_id and active) then raise exception 'Selecione um vendedor ativo.'; end if;
  if p_payment_method not in ('boleto','pix','dinheiro','cartao_debito','cartao_credito','misto') then raise exception 'Forma de pagamento inválida.'; end if;
  if coalesce(p_payment_installments,1)<1 then raise exception 'Número de parcelas inválido.'; end if;
  if p_payment_method in ('boleto','cartao_debito','cartao_credito') and p_first_due_date is null then raise exception 'Informe a data de vencimento da primeira parcela.'; end if;
  if jsonb_typeof(coalesce(p_items,'[]'::jsonb))<>'array' or jsonb_array_length(coalesce(p_items,'[]'::jsonb))=0 then raise exception 'Inclua ao menos um produto no pedido.'; end if;

  if p_order_id is null then
    insert into public.commercial_orders(
      client_id,seller_id,order_date,expected_delivery_date,payment_method,payment_installments,
      first_due_date,payment_details,payment_mix,notes,created_by
    ) values (
      p_client_id,p_seller_id,coalesce(p_order_date,current_date),p_expected_delivery_date,p_payment_method,
      coalesce(p_payment_installments,1),p_first_due_date,coalesce(p_payment_details,''),coalesce(p_payment_mix,'[]'::jsonb),
      coalesce(p_notes,''),(select auth.uid())
    ) returning id into v_order_id;
    v_status:='na_fila';
    insert into public.commercial_order_status_history(order_id,old_status,new_status,changed_by,notes)
    values(v_order_id,null,v_status,(select auth.uid()),'Pedido criado');
  else
    select status into v_status from public.commercial_orders where id=p_order_id for update;
    if not found then raise exception 'Pedido não encontrado.'; end if;
    for v_record in select product_id,quantity_bags from public.finished_goods_movements
      where order_id=p_order_id and movement_type='order_out' for update
    loop
      update public.finished_goods_stock set quantity_bags=quantity_bags+v_record.quantity_bags,updated_at=now()
      where product_id=v_record.product_id;
    end loop;
    delete from public.finished_goods_movements where order_id=p_order_id and movement_type='order_out';
    update public.commercial_orders set
      client_id=p_client_id,seller_id=p_seller_id,order_date=coalesce(p_order_date,current_date),
      expected_delivery_date=p_expected_delivery_date,payment_method=p_payment_method,
      payment_installments=coalesce(p_payment_installments,1),first_due_date=p_first_due_date,
      payment_details=coalesce(p_payment_details,''),payment_mix=coalesce(p_payment_mix,'[]'::jsonb),
      notes=coalesce(p_notes,''),updated_at=now()
    where id=p_order_id;
    v_order_id:=p_order_id;
  end if;

  delete from public.commercial_order_items where order_id=v_order_id;
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id:=(v_item->>'product_id')::uuid;
    v_qty:=(v_item->>'quantity_bags')::integer;
    v_price:=(v_item->>'unit_price')::numeric;
    if v_qty<=0 or v_price<0 then raise exception 'Quantidade ou preço inválido.'; end if;
    if not exists(select 1 from public.products where id=v_product_id and active) then raise exception 'Há um produto inativo ou inexistente no pedido.'; end if;
    insert into public.commercial_order_items(order_id,product_id,quantity_bags,unit_price)
    values(v_order_id,v_product_id,v_qty,v_price);
    v_total:=v_total+(v_qty*v_price);
  end loop;
  update public.commercial_orders set total_amount=v_total,updated_at=now() where id=v_order_id;

  if v_status in ('faturado','a_caminho','entregue') then
    for v_record in select product_id,sum(quantity_bags)::numeric as quantity_bags
      from public.commercial_order_items where order_id=v_order_id group by product_id
    loop
      select quantity_bags into v_stock from public.finished_goods_stock where product_id=v_record.product_id for update;
      if coalesce(v_stock,0)<v_record.quantity_bags then
        raise exception 'Estoque acabado insuficiente para editar este pedido. Produto: %. Disponível: % sacos; necessário: %.',
          (select name from public.products where id=v_record.product_id),coalesce(v_stock,0),v_record.quantity_bags;
      end if;
      update public.finished_goods_stock set quantity_bags=quantity_bags-v_record.quantity_bags,updated_at=now()
      where product_id=v_record.product_id;
      insert into public.finished_goods_movements(product_id,movement_type,quantity_bags,movement_date,order_id,description,created_by)
      values(v_record.product_id,'order_out',v_record.quantity_bags,coalesce(p_order_date,current_date),v_order_id,'Baixa de estoque por pedido faturado',(select auth.uid()));
    end loop;
  end if;
  return v_order_id;
end;
$$;

create or replace function public.set_commercial_order_status(p_order_id uuid,p_status text,p_notes text default '')
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_old_status text;v_item record;v_stock numeric;v_has_deduction boolean;
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  if p_status not in ('na_fila','producao','faturado','a_caminho','entregue') then raise exception 'Etapa inválida.'; end if;
  select status into v_old_status from public.commercial_orders where id=p_order_id for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if v_old_status=p_status then return true; end if;
  select exists(select 1 from public.finished_goods_movements where order_id=p_order_id and movement_type='order_out') into v_has_deduction;

  if p_status in ('faturado','a_caminho','entregue') and not v_has_deduction then
    for v_item in select product_id,sum(quantity_bags)::numeric as quantity_bags
      from public.commercial_order_items where order_id=p_order_id group by product_id
    loop
      select quantity_bags into v_stock from public.finished_goods_stock where product_id=v_item.product_id for update;
      if coalesce(v_stock,0)<v_item.quantity_bags then
        raise exception 'Estoque acabado insuficiente para faturar. Produto: %. Disponível: % sacos; pedido: %.',
          (select name from public.products where id=v_item.product_id),coalesce(v_stock,0),v_item.quantity_bags;
      end if;
    end loop;
    for v_item in select product_id,sum(quantity_bags)::numeric as quantity_bags
      from public.commercial_order_items where order_id=p_order_id group by product_id
    loop
      update public.finished_goods_stock set quantity_bags=quantity_bags-v_item.quantity_bags,updated_at=now()
      where product_id=v_item.product_id;
      insert into public.finished_goods_movements(product_id,movement_type,quantity_bags,movement_date,order_id,description,created_by)
      values(v_item.product_id,'order_out',v_item.quantity_bags,current_date,p_order_id,'Baixa ao faturar o pedido',(select auth.uid()));
    end loop;
  elsif p_status in ('na_fila','producao') and v_has_deduction then
    for v_item in select product_id,sum(quantity_bags)::numeric as quantity_bags
      from public.finished_goods_movements where order_id=p_order_id and movement_type='order_out' group by product_id
    loop
      update public.finished_goods_stock set quantity_bags=quantity_bags+v_item.quantity_bags,updated_at=now()
      where product_id=v_item.product_id;
    end loop;
    delete from public.finished_goods_movements where order_id=p_order_id and movement_type='order_out';
  end if;

  update public.commercial_orders set status=p_status,updated_at=now() where id=p_order_id;
  insert into public.commercial_order_status_history(order_id,old_status,new_status,changed_by,notes)
  values(p_order_id,v_old_status,p_status,(select auth.uid()),coalesce(p_notes,''));
  return true;
end;
$$;

create or replace function public.delete_commercial_order(p_order_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_item record;v_status text;
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  select status into v_status from public.commercial_orders where id=p_order_id for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;
  if v_status <> 'entregue' then
    for v_item in select product_id,sum(quantity_bags)::numeric as quantity_bags
      from public.finished_goods_movements where order_id=p_order_id and movement_type='order_out' group by product_id
    loop
      update public.finished_goods_stock set quantity_bags=quantity_bags+v_item.quantity_bags,updated_at=now()
      where product_id=v_item.product_id;
    end loop;
    delete from public.finished_goods_movements where order_id=p_order_id;
  end if;
  delete from public.commercial_orders where id=p_order_id;
  return true;
end;
$$;

create or replace function public.delete_client(p_client_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  if exists(select 1 from public.commercial_orders where client_id=p_client_id) then
    update public.clients set active=false,updated_at=now() where id=p_client_id; return 'archived';
  end if;
  delete from public.clients where id=p_client_id; return 'deleted';
end;
$$;

create or replace function public.delete_seller(p_seller_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  if exists(select 1 from public.commercial_orders where seller_id=p_seller_id) then
    update public.sellers set active=false,updated_at=now() where id=p_seller_id; return 'archived';
  end if;
  delete from public.sellers where id=p_seller_id; return 'deleted';
end;
$$;

revoke all on function public.save_commercial_order(uuid,uuid,uuid,date,date,text,integer,date,text,jsonb,text,jsonb) from public,anon;
revoke all on function public.set_commercial_order_status(uuid,text,text) from public,anon;
revoke all on function public.delete_commercial_order(uuid) from public,anon;
revoke all on function public.delete_client(uuid) from public,anon;
revoke all on function public.delete_seller(uuid) from public,anon;
grant execute on function public.save_commercial_order(uuid,uuid,uuid,date,date,text,integer,date,text,jsonb,text,jsonb) to authenticated;
grant execute on function public.set_commercial_order_status(uuid,text,text) to authenticated;
grant execute on function public.delete_commercial_order(uuid) to authenticated;
grant execute on function public.delete_client(uuid) to authenticated;
grant execute on function public.delete_seller(uuid) to authenticated;
