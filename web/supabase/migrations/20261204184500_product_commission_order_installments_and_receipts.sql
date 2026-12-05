alter table public.products
  add column commission_rate numeric(8,4) not null default 0
  check (commission_rate >= 0 and commission_rate <= 100);

alter table public.commercial_order_items
  add column commission_rate numeric(8,4) not null default 0
  check (commission_rate >= 0 and commission_rate <= 100);

update public.commercial_order_items i
set commission_rate=p.commission_rate
from public.products p
where p.id=i.product_id;

alter table public.sellers drop column if exists commission_rate;

create table public.commercial_order_installments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.commercial_orders(id) on delete cascade,
  installment_number integer not null check (installment_number > 0),
  payment_method text not null default 'boleto',
  due_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  received_at timestamptz,
  received_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(order_id,installment_number)
);
create index commercial_installments_due_idx on public.commercial_order_installments(due_date,received_at);
create index commercial_installments_order_idx on public.commercial_order_installments(order_id,installment_number);

alter table public.commercial_order_installments enable row level security;
create policy commercial_installments_admin_select on public.commercial_order_installments
  for select to authenticated using (private.is_active_admin());
create policy commercial_installments_admin_insert on public.commercial_order_installments
  for insert to authenticated with check (private.is_active_admin());
create policy commercial_installments_admin_update on public.commercial_order_installments
  for update to authenticated using (private.is_active_admin()) with check (private.is_active_admin());
create policy commercial_installments_admin_delete on public.commercial_order_installments
  for delete to authenticated using (private.is_active_admin());
grant select,insert,update,delete on public.commercial_order_installments to authenticated;

create or replace function public.save_commercial_order_v2(
  p_order_id uuid,
  p_client_id uuid,
  p_seller_id uuid,
  p_order_date date,
  p_expected_delivery_date date,
  p_payment_method text,
  p_payment_installments integer,
  p_first_due_date date,
  p_payment_details text,
  p_payment_mix jsonb,
  p_notes text,
  p_items jsonb,
  p_installments jsonb
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_order_id uuid;
  v_status text;
  v_item jsonb;
  v_product_id uuid;
  v_qty integer;
  v_price numeric;
  v_commission numeric;
  v_total numeric:=0;
  v_stock numeric;
  v_record record;
  v_installment jsonb;
  v_installment_total numeric:=0;
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  if not exists(select 1 from public.clients where id=p_client_id and active) then raise exception 'Selecione um cliente ativo.'; end if;
  if p_seller_id is not null and not exists(select 1 from public.sellers where id=p_seller_id and active) then raise exception 'Selecione um vendedor ativo.'; end if;
  if p_payment_method not in ('boleto','pix','dinheiro','cartao_debito','cartao_credito','misto') then raise exception 'Forma de pagamento inválida.'; end if;
  if coalesce(p_payment_installments,1)<1 then raise exception 'Número de parcelas inválido.'; end if;
  if jsonb_typeof(coalesce(p_items,'[]'::jsonb))<>'array' or jsonb_array_length(coalesce(p_items,'[]'::jsonb))=0 then raise exception 'Inclua ao menos um produto no pedido.'; end if;
  if jsonb_typeof(coalesce(p_installments,'[]'::jsonb))<>'array' or jsonb_array_length(coalesce(p_installments,'[]'::jsonb))=0 then raise exception 'Informe as parcelas e seus vencimentos.'; end if;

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

    for v_record in
      select product_id,sum(quantity_bags)::numeric as quantity_bags
      from public.finished_goods_movements
      where order_id=p_order_id and movement_type='order_out'
      group by product_id
      for update
    loop
      update public.finished_goods_stock
      set quantity_bags=quantity_bags+v_record.quantity_bags,updated_at=now()
      where product_id=v_record.product_id;
    end loop;
    delete from public.finished_goods_movements
    where order_id=p_order_id and movement_type='order_out';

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
    select commission_rate into v_commission from public.products where id=v_product_id and active for share;
    if not found then raise exception 'Há um produto inativo ou inexistente no pedido.'; end if;
    insert into public.commercial_order_items(order_id,product_id,quantity_bags,unit_price,commission_rate)
    values(v_order_id,v_product_id,v_qty,v_price,coalesce(v_commission,0));
    v_total:=v_total+(v_qty*v_price);
  end loop;
  update public.commercial_orders set total_amount=v_total,updated_at=now() where id=v_order_id;

  delete from public.commercial_order_installments where order_id=v_order_id;
  for v_installment in select value from jsonb_array_elements(p_installments)
  loop
    if nullif(v_installment->>'due_date','') is null then raise exception 'Toda parcela precisa ter vencimento.'; end if;
    if coalesce((v_installment->>'amount')::numeric,0)<=0 then raise exception 'O valor de cada parcela precisa ser maior que zero.'; end if;
    insert into public.commercial_order_installments(
      order_id,installment_number,payment_method,due_date,amount
    ) values(
      v_order_id,
      (v_installment->>'installment_number')::integer,
      coalesce(v_installment->>'payment_method',p_payment_method),
      (v_installment->>'due_date')::date,
      (v_installment->>'amount')::numeric
    );
    v_installment_total:=v_installment_total+(v_installment->>'amount')::numeric;
  end loop;
  if abs(v_installment_total-v_total)>0.02 then
    raise exception 'A soma das parcelas (%) precisa ser igual ao total do pedido (%).',round(v_installment_total,2),round(v_total,2);
  end if;

  if v_status in ('faturado','a_caminho','entregue') then
    for v_record in
      select product_id,sum(quantity_bags)::numeric as quantity_bags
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

revoke all on function public.save_commercial_order_v2(uuid,uuid,uuid,date,date,text,integer,date,text,jsonb,text,jsonb,jsonb) from public,anon;
grant execute on function public.save_commercial_order_v2(uuid,uuid,uuid,date,date,text,integer,date,text,jsonb,text,jsonb,jsonb) to authenticated;
