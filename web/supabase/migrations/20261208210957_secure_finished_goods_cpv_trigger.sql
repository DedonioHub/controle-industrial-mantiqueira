create or replace function public.refresh_finished_goods_cpv_after_stock_exit()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_product_id uuid;
  v_total_bags numeric;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Acesso administrativo necessário.';
  end if;

  if new.production_id is null or new.movement_type<>'exit' then
    return new;
  end if;

  select product_id into v_product_id
  from public.production_records where id=new.production_id;

  if v_product_id is null then return new; end if;

  select coalesce(sum(quantity_bags),0) into v_total_bags
  from public.finished_goods_movements
  where production_id=new.production_id
    and product_id=v_product_id
    and movement_type='production_in';

  if v_total_bags<=0 then return new; end if;

  update public.finished_goods_movements fg
  set
    cpv_301=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost)
      from public.stock_movements sm join public.raw_materials rm on rm.id=sm.raw_material_id
      where sm.production_id=new.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.01'),0)
      * fg.quantity_bags/nullif(v_total_bags,0),2),
    cpv_302=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost)
      from public.stock_movements sm join public.raw_materials rm on rm.id=sm.raw_material_id
      where sm.production_id=new.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.02'),0)
      * fg.quantity_bags/nullif(v_total_bags,0),2),
    cpv_303=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost)
      from public.stock_movements sm join public.raw_materials rm on rm.id=sm.raw_material_id
      where sm.production_id=new.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.03'),0)
      * fg.quantity_bags/nullif(v_total_bags,0),2),
    cpv_304=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost)
      from public.stock_movements sm join public.raw_materials rm on rm.id=sm.raw_material_id
      where sm.production_id=new.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.04'),0)
      * fg.quantity_bags/nullif(v_total_bags,0),2),
    cpv_305=round(coalesce((select sum(sm.quantity_kg*sm.unit_cost)
      from public.stock_movements sm join public.raw_materials rm on rm.id=sm.raw_material_id
      where sm.production_id=new.production_id and sm.movement_type='exit' and rm.cpv_account_code='3.05'),0)
      * fg.quantity_bags/nullif(v_total_bags,0),2)
  where fg.production_id=new.production_id
    and fg.product_id=v_product_id
    and fg.movement_type='production_in';

  return new;
end;
$function$;

revoke execute on function public.refresh_finished_goods_cpv_after_stock_exit() from public, anon, authenticated;
