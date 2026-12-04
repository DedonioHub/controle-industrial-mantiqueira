-- Delivered orders have physically left the factory; deleting their records must not add stock back.
create or replace function public.delete_commercial_order(p_order_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_item record;
  v_status text;
begin
  if not (select private.is_active_admin()) then raise exception 'Acesso administrativo necessário.'; end if;
  select status into v_status from public.commercial_orders where id=p_order_id for update;
  if not found then raise exception 'Pedido não encontrado.'; end if;

  if v_status <> 'entregue' then
    for v_item in
      select product_id,sum(quantity_bags)::numeric as quantity_bags
      from public.finished_goods_movements where order_id=p_order_id and movement_type='order_out'
      group by product_id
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
revoke all on function public.delete_commercial_order(uuid) from public,anon;
grant execute on function public.delete_commercial_order(uuid) to authenticated;
