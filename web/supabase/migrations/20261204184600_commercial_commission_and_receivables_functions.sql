create or replace function public.save_product_with_formula_v2(
  p_name text,p_brand text,p_bag_weight_kg numeric,p_sale_price numeric,
  p_formula jsonb,p_product_id uuid,p_commission_rate numeric
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_product_id uuid;
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  if p_commission_rate is null or p_commission_rate < 0 or p_commission_rate > 100 then
    raise exception 'A comissão do produto deve estar entre zero e cem por cento.';
  end if;
  v_product_id:=public.save_product_with_formula(p_name,p_brand,p_bag_weight_kg,p_sale_price,p_formula,p_product_id);
  update public.products set commission_rate=p_commission_rate,updated_at=now() where id=v_product_id;
  return v_product_id;
end;
$$;

create or replace function public.set_commercial_installment_received(p_installment_id uuid,p_received_at timestamptz)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_order_id uuid;
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  select order_id into v_order_id from public.commercial_order_installments where id=p_installment_id for update;
  if not found then raise exception 'Parcela não encontrada.'; end if;
  if not exists(select 1 from public.commercial_orders where id=v_order_id and status='entregue') then
    raise exception 'Somente parcelas de pedidos entregues podem ser recebidas.';
  end if;
  update public.commercial_order_installments
  set received_at=p_received_at,received_by=case when p_received_at is null then null else (select auth.uid()) end,updated_at=now()
  where id=p_installment_id;
  return true;
end;
$$;
revoke all on function public.save_product_with_formula_v2(text,text,numeric,numeric,jsonb,uuid,numeric) from public,anon;
grant execute on function public.save_product_with_formula_v2(text,text,numeric,numeric,jsonb,uuid,numeric) to authenticated;
revoke all on function public.set_commercial_installment_received(uuid,timestamptz) from public,anon;
grant execute on function public.set_commercial_installment_received(uuid,timestamptz) to authenticated;
