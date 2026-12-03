CREATE OR REPLACE FUNCTION public.create_production(p_product_id uuid, p_production_date date, p_bags integer, p_start_time time without time zone DEFAULT NULL::time without time zone, p_end_time time without time zone DEFAULT NULL::time without time zone, p_total_minutes integer DEFAULT 0, p_stoppage_minutes integer DEFAULT 0, p_stoppage_notes text DEFAULT ''::text, p_notes text DEFAULT ''::text, p_milling_tons_per_hour numeric DEFAULT 0, p_periods jsonb DEFAULT '[]'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_bag_weight numeric;
  v_sale_price numeric;
  v_formula_weight numeric;
  v_formula_cost numeric;
  v_total_kg numeric;
  v_ingredient_cost numeric;
  v_revenue numeric;
  v_production_id uuid;
  v_item record;
  v_needed numeric;
  v_period jsonb;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Acesso administrativo necessário.';
  end if;
  if p_bags is null or p_bags <= 0 then raise exception 'Quantidade de sacos inválida.'; end if;
  if p_production_date is null then raise exception 'Informe a data da produção.'; end if;
  if p_total_minutes < 0 or p_stoppage_minutes < 0 then raise exception 'Tempo inválido.'; end if;

  select bag_weight_kg, sale_price into v_bag_weight, v_sale_price
  from public.products where id = p_product_id and active = true
  for share;
  if not found then raise exception 'Produto não encontrado ou inativo.'; end if;

  select coalesce(sum(fi.quantity_kg), 0),
         coalesce(sum(fi.quantity_kg * rm.cost_per_kg), 0)
  into v_formula_weight, v_formula_cost
  from public.product_formula_items fi
  join public.raw_materials rm on rm.id = fi.raw_material_id
  where fi.product_id = p_product_id and rm.active = true;

  if v_formula_weight <= 0 then raise exception 'O produto não possui fórmula ativa.'; end if;
  v_total_kg := p_bags * v_bag_weight;
  v_ingredient_cost := round(v_total_kg * v_formula_cost / v_formula_weight, 2);
  v_revenue := round(p_bags * v_sale_price, 2);

  for v_item in
    select fi.raw_material_id, fi.quantity_kg, rm.stock_kg, rm.cost_per_kg, rm.name
    from public.product_formula_items fi
    join public.raw_materials rm on rm.id = fi.raw_material_id
    where fi.product_id = p_product_id and rm.active = true
    for update of rm
  loop
    v_needed := v_total_kg * v_item.quantity_kg / v_formula_weight;
    if v_needed > v_item.stock_kg + 0.000001 then
      raise exception 'Estoque insuficiente de %: necessário % kg; disponível % kg.',
        v_item.name, round(v_needed, 3), v_item.stock_kg;
    end if;
  end loop;

  insert into public.production_records (
    product_id, production_date, bags, total_kg, start_time, end_time,
    total_minutes, stoppage_minutes, stoppage_notes, notes,
    ingredient_cost, estimated_revenue, milling_tons_per_hour, created_by
  ) values (
    p_product_id, p_production_date, p_bags, v_total_kg, p_start_time, p_end_time,
    coalesce(p_total_minutes, 0), coalesce(p_stoppage_minutes, 0),
    coalesce(p_stoppage_notes, ''), coalesce(p_notes, ''),
    v_ingredient_cost, v_revenue, coalesce(p_milling_tons_per_hour, 0), (select auth.uid())
  ) returning id into v_production_id;

  for v_item in
    select fi.raw_material_id, fi.quantity_kg, rm.cost_per_kg, rm.name
    from public.product_formula_items fi
    join public.raw_materials rm on rm.id = fi.raw_material_id
    where fi.product_id = p_product_id and rm.active = true
  loop
    v_needed := v_total_kg * v_item.quantity_kg / v_formula_weight;
    update public.raw_materials
    set stock_kg = stock_kg - v_needed, updated_at = now()
    where id = v_item.raw_material_id;
    insert into public.stock_movements (
      raw_material_id, movement_type, quantity_kg, unit_cost, movement_date,
      description, production_id, created_by
    ) values (
      v_item.raw_material_id, 'exit', v_needed, v_item.cost_per_kg, p_production_date,
      'Consumo automático da produção', v_production_id, (select auth.uid())
    );
  end loop;

  for v_period in select value from jsonb_array_elements(coalesce(p_periods, '[]'::jsonb))
  loop
    insert into public.production_periods (
      production_id, period_number, start_time, end_time, duration_minutes,
      frequency_hz, bags, total_kg, tons_per_hour, is_estimated
    ) values (
      v_production_id,
      (v_period ->> 'period_number')::integer,
      (v_period ->> 'start_time')::time,
      (v_period ->> 'end_time')::time,
      coalesce((v_period ->> 'duration_minutes')::integer, 0),
      coalesce((v_period ->> 'frequency_hz')::numeric, 0),
      coalesce((v_period ->> 'bags')::integer, 0),
      coalesce((v_period ->> 'total_kg')::numeric, 0),
      coalesce((v_period ->> 'tons_per_hour')::numeric, 0),
      coalesce((v_period ->> 'is_estimated')::boolean, true)
    );
  end loop;

  return v_production_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_production(p_production_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_movement record;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Acesso administrativo necessário.';
  end if;
  perform 1 from public.production_records where id = p_production_id for update;
  if not found then raise exception 'Registro de produção não encontrado.'; end if;

  for v_movement in
    select raw_material_id, quantity_kg
    from public.stock_movements
    where production_id = p_production_id and movement_type = 'exit'
    for update
  loop
    update public.raw_materials
    set stock_kg = stock_kg + v_movement.quantity_kg, updated_at = now()
    where id = v_movement.raw_material_id;
  end loop;

  delete from public.stock_movements where production_id = p_production_id;
  delete from public.production_records where id = p_production_id;
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.register_stock_movement(p_raw_material_id uuid, p_movement_type text, p_quantity_kg numeric, p_unit_cost numeric DEFAULT 0, p_movement_date date DEFAULT CURRENT_DATE, p_description text DEFAULT ''::text)
 RETURNS numeric
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_stock numeric;
  v_old_cost numeric;
  v_new_stock numeric;
  v_new_cost numeric;
  v_recorded_cost numeric;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Acesso administrativo necessário.';
  end if;
  if p_movement_type not in ('entry','exit') then
    raise exception 'Tipo de movimentação inválido.';
  end if;
  if p_quantity_kg <= 0 or p_unit_cost < 0 then
    raise exception 'Quantidade ou custo inválido.';
  end if;

  select stock_kg, cost_per_kg into v_stock, v_old_cost
  from public.raw_materials where id = p_raw_material_id and active = true
  for update;
  if not found then raise exception 'Matéria-prima não encontrada ou inativa.'; end if;

  if p_movement_type = 'entry' then
    v_new_stock := v_stock + p_quantity_kg;
    v_new_cost := case when v_new_stock > 0
      then ((v_stock * v_old_cost) + (p_quantity_kg * p_unit_cost)) / v_new_stock
      else p_unit_cost end;
    v_recorded_cost := p_unit_cost;
  else
    if p_quantity_kg > v_stock then
      raise exception 'Saldo insuficiente. Disponível: % kg.', v_stock;
    end if;
    v_new_stock := v_stock - p_quantity_kg;
    v_new_cost := v_old_cost;
    v_recorded_cost := v_old_cost;
  end if;

  update public.raw_materials
  set stock_kg = v_new_stock, cost_per_kg = v_new_cost, updated_at = now()
  where id = p_raw_material_id;

  insert into public.stock_movements
    (raw_material_id, movement_type, quantity_kg, unit_cost, movement_date, description, created_by)
  values
    (p_raw_material_id, p_movement_type, p_quantity_kg, v_recorded_cost,
     coalesce(p_movement_date, current_date), coalesce(p_description, ''), (select auth.uid()));

  return v_new_stock;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_product_with_formula(p_name text, p_brand text, p_bag_weight_kg numeric, p_sale_price numeric, p_formula jsonb, p_product_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_product_id uuid;
  v_item jsonb;
  v_material_id uuid;
  v_quantity numeric;
  v_count integer := 0;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Acesso administrativo necessário.';
  end if;
  if nullif(btrim(p_name), '') is null or nullif(btrim(p_brand), '') is null then
    raise exception 'Informe o nome e a marca do produto.';
  end if;
  if p_bag_weight_kg <= 0 or p_sale_price < 0 then
    raise exception 'Peso ou preço de venda inválido.';
  end if;
  if jsonb_typeof(coalesce(p_formula, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_formula, '[]'::jsonb)) = 0 then
    raise exception 'A fórmula precisa ter ao menos um ingrediente.';
  end if;

  if p_product_id is null then
    insert into public.products (name, brand, bag_weight_kg, sale_price)
    values (btrim(p_name), btrim(p_brand), p_bag_weight_kg, p_sale_price)
    returning id into v_product_id;
  else
    update public.products
    set name = btrim(p_name),
        brand = btrim(p_brand),
        bag_weight_kg = p_bag_weight_kg,
        sale_price = p_sale_price,
        updated_at = now()
    where id = p_product_id
    returning id into v_product_id;
    if v_product_id is null then
      raise exception 'Produto não encontrado.';
    end if;
  end if;

  delete from public.product_formula_items where product_id = v_product_id;

  for v_item in select value from jsonb_array_elements(p_formula)
  loop
    v_material_id := (v_item ->> 'raw_material_id')::uuid;
    v_quantity := (v_item ->> 'quantity_kg')::numeric;
    if v_material_id is null or v_quantity <= 0 then
      raise exception 'Ingrediente ou quantidade inválida.';
    end if;
    insert into public.product_formula_items (product_id, raw_material_id, quantity_kg)
    values (v_product_id, v_material_id, v_quantity);
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'A fórmula precisa ter ingredientes válidos.';
  end if;
  return v_product_id;
end;
$function$;

revoke all on function public.save_product_with_formula(text,text,numeric,numeric,jsonb,uuid) from public, anon;
revoke all on function public.register_stock_movement(uuid,text,numeric,numeric,date,text) from public, anon;
revoke all on function public.create_production(uuid,date,integer,time,time,integer,integer,text,text,numeric,jsonb) from public, anon;
revoke all on function public.delete_production(uuid) from public, anon;

grant execute on function public.save_product_with_formula(text,text,numeric,numeric,jsonb,uuid) to authenticated;
grant execute on function public.register_stock_movement(uuid,text,numeric,numeric,date,text) to authenticated;
grant execute on function public.create_production(uuid,date,integer,time,time,integer,integer,text,text,numeric,jsonb) to authenticated;
grant execute on function public.delete_production(uuid) to authenticated;
