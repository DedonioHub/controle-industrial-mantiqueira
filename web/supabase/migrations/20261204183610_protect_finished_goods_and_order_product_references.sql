-- Do not physically delete a product still referenced by production, orders, or finished-goods history.
create or replace function public.delete_product(p_product_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_has_history boolean;
  v_has_orders boolean;
  v_has_finished_movements boolean;
  v_finished_stock numeric;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Acesso administrativo necessário.';
  end if;

  perform 1 from public.products where id=p_product_id for update;
  if not found then raise exception 'Produto não encontrado.'; end if;

  select exists(select 1 from public.production_records where product_id=p_product_id) into v_has_history;
  select exists(select 1 from public.commercial_order_items where product_id=p_product_id) into v_has_orders;
  select exists(select 1 from public.finished_goods_movements where product_id=p_product_id) into v_has_finished_movements;
  select coalesce(quantity_bags,0) into v_finished_stock
  from public.finished_goods_stock where product_id=p_product_id for update;

  if v_has_history or v_has_orders or v_has_finished_movements or coalesce(v_finished_stock,0)>0 then
    update public.products set active=false,updated_at=now() where id=p_product_id;
    return 'archived';
  end if;

  delete from public.product_formula_items where product_id=p_product_id;
  delete from public.finished_goods_stock where product_id=p_product_id;
  delete from public.products where id=p_product_id;
  return 'deleted';
end;
$$;
revoke all on function public.delete_product(uuid) from public,anon;
grant execute on function public.delete_product(uuid) to authenticated;
