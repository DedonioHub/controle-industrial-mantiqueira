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
  v_formula_weight numeric;
  v_formula_cost numeric;
  v_record record;
  v_old record;
  v_needed numeric;
  v_old_quantity numeric;
  v_delta numeric;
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
        active = true,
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
    if not exists (
      select 1 from public.raw_materials
      where id = v_material_id and active = true
    ) then
      raise exception 'Uma matéria-prima da fórmula está inativa ou não existe.';
    end if;
    if exists (
      select 1 from public.product_formula_items
      where product_id = v_product_id and raw_material_id = v_material_id
    ) then
      raise exception 'A fórmula não pode repetir a mesma matéria-prima.';
    end if;
    insert into public.product_formula_items (product_id, raw_material_id, quantity_kg)
    values (v_product_id, v_material_id, v_quantity);
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'A fórmula precisa ter ingredientes válidos.';
  end if;

  select sum(fi.quantity_kg), sum(fi.quantity_kg * rm.cost_per_kg)
  into v_formula_weight, v_formula_cost
  from public.product_formula_items fi
  join public.raw_materials rm on rm.id = fi.raw_material_id
  where fi.product_id = v_product_id and rm.active = true;

  -- Recalculate existing production movements so every historical production
  -- reflects the latest saved formulation. Stock is adjusted only by the delta.
  for v_record in
    select id, total_kg
    from public.production_records
    where product_id = v_product_id
    order by production_date, id
    for update
  loop
    -- Return ingredients removed from the current formulation.
    for v_old in
      select sm.raw_material_id, sum(sm.quantity_kg) as old_quantity
      from public.stock_movements sm
      where sm.production_id = v_record.id and sm.movement_type = 'exit'
      group by sm.raw_material_id
    loop
      if not exists (
        select 1 from public.product_formula_items fi
        where fi.product_id = v_product_id and fi.raw_material_id = v_old.raw_material_id
      ) then
        update public.raw_materials
        set stock_kg = stock_kg + v_old.old_quantity, updated_at = now()
        where id = v_old.raw_material_id;
        delete from public.stock_movements
        where production_id = v_record.id
          and raw_material_id = v_old.raw_material_id
          and movement_type = 'exit';
      end if;
    end loop;

    for v_item in
      select jsonb_build_object(
        'raw_material_id', fi.raw_material_id,
        'quantity_kg', fi.quantity_kg,
        'cost_per_kg', rm.cost_per_kg,
        'name', rm.name
      )
      from public.product_formula_items fi
      join public.raw_materials rm on rm.id = fi.raw_material_id
      where fi.product_id = v_product_id and rm.active = true
      order by rm.id
    loop
      v_material_id := (v_item ->> 'raw_material_id')::uuid;
      v_quantity := (v_item ->> 'quantity_kg')::numeric;
      v_needed := v_record.total_kg * v_quantity / v_formula_weight;

      select coalesce(sum(sm.quantity_kg), 0)
      into v_old_quantity
      from public.stock_movements sm
      where sm.production_id = v_record.id
        and sm.raw_material_id = v_material_id
        and sm.movement_type = 'exit';

      v_delta := v_needed - v_old_quantity;

      if v_delta > 0 then
        perform 1 from public.raw_materials where id = v_material_id for update;
        if (select stock_kg from public.raw_materials where id = v_material_id) + 0.000001 < v_delta then
          raise exception 'Não há saldo suficiente de % para atualizar o histórico das produções. Necessário adicional: % kg.',
            v_item ->> 'name', round(v_delta, 3);
        end if;
      end if;

      update public.raw_materials
      set stock_kg = stock_kg - v_delta,
          updated_at = now()
      where id = v_material_id;

      if v_old_quantity > 0 then
        update public.stock_movements
        set quantity_kg = v_needed,
            unit_cost = (v_item ->> 'cost_per_kg')::numeric,
            description = 'Consumo recalculado após atualização da fórmula'
        where production_id = v_record.id
          and raw_material_id = v_material_id
          and movement_type = 'exit';
      elsif v_needed > 0 then
        insert into public.stock_movements (
          raw_material_id, movement_type, quantity_kg, unit_cost, movement_date,
          description, production_id, created_by
        )
        select v_material_id, 'exit', v_needed, (v_item ->> 'cost_per_kg')::numeric,
               pr.production_date, 'Consumo recalculado após atualização da fórmula',
               v_record.id, pr.created_by
        from public.production_records pr where pr.id = v_record.id;
      end if;
    end loop;

    update public.production_records
    set ingredient_cost = round(v_record.total_kg * v_formula_cost / v_formula_weight, 2)
    where id = v_record.id;
  end loop;

  return v_product_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.update_production(p_production_id uuid, p_product_id uuid, p_production_date date, p_bags integer, p_start_time time without time zone, p_end_time time without time zone, p_total_minutes integer, p_stoppage_minutes integer, p_stoppage_notes text, p_notes text, p_milling_tons_per_hour numeric, p_periods jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_record public.production_records%rowtype;
  v_bag_weight numeric;
  v_sale_price numeric;
  v_formula_weight numeric;
  v_formula_cost numeric;
  v_total_kg numeric;
  v_ingredient_cost numeric;
  v_revenue numeric;
  v_item record;
  v_needed numeric;
  v_period jsonb;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Acesso administrativo necessário.';
  end if;
  if p_bags is null or p_bags <= 0 then raise exception 'Quantidade de sacos inválida.'; end if;
  if p_production_date is null then raise exception 'Informe a data da produção.'; end if;
  if coalesce(p_total_minutes,0) < 0 or coalesce(p_stoppage_minutes,0) < 0 then raise exception 'Tempo inválido.'; end if;

  select * into v_record
  from public.production_records
  where id = p_production_id
  for update;
  if not found then raise exception 'Registro de produção não encontrado.'; end if;

  -- Restore existing consumption row by row; each production/material has one row.
  for v_item in
    select raw_material_id, quantity_kg
    from public.stock_movements
    where production_id = p_production_id and movement_type = 'exit'
    for update
  loop
    update public.raw_materials
    set stock_kg = stock_kg + v_item.quantity_kg, updated_at = now()
    where id = v_item.raw_material_id;
  end loop;

  select bag_weight_kg, sale_price into v_bag_weight, v_sale_price
  from public.products
  where id = p_product_id and active = true
  for share;
  if not found then raise exception 'Produto não encontrado ou inativo.'; end if;

  select coalesce(sum(fi.quantity_kg),0),
         coalesce(sum(fi.quantity_kg * rm.cost_per_kg),0)
  into v_formula_weight,v_formula_cost
  from public.product_formula_items fi
  join public.raw_materials rm on rm.id = fi.raw_material_id
  where fi.product_id = p_product_id and rm.active = true;
  if v_formula_weight <= 0 then raise exception 'O produto não possui fórmula ativa.'; end if;

  v_total_kg := p_bags * v_bag_weight;
  v_ingredient_cost := round(v_total_kg * v_formula_cost / v_formula_weight,2);
  v_revenue := round(p_bags * v_sale_price,2);

  for v_item in
    select fi.raw_material_id, fi.quantity_kg, rm.stock_kg, rm.cost_per_kg, rm.name
    from public.product_formula_items fi
    join public.raw_materials rm on rm.id = fi.raw_material_id
    where fi.product_id = p_product_id and rm.active = true
    order by rm.id
    for update of rm
  loop
    v_needed := v_total_kg * v_item.quantity_kg / v_formula_weight;
    if v_needed > v_item.stock_kg + 0.000001 then
      raise exception 'Estoque insuficiente de %: necessário % kg; disponível % kg.',
        v_item.name, round(v_needed,3), v_item.stock_kg;
    end if;
  end loop;

  update public.production_records
  set product_id = p_product_id,
      production_date = p_production_date,
      bags = p_bags,
      total_kg = v_total_kg,
      start_time = p_start_time,
      end_time = p_end_time,
      total_minutes = coalesce(p_total_minutes,0),
      stoppage_minutes = coalesce(p_stoppage_minutes,0),
      stoppage_notes = coalesce(p_stoppage_notes,''),
      notes = coalesce(p_notes,''),
      ingredient_cost = v_ingredient_cost,
      estimated_revenue = v_revenue,
      milling_tons_per_hour = coalesce(p_milling_tons_per_hour,0)
  where id = p_production_id;

  delete from public.stock_movements where production_id = p_production_id;
  delete from public.production_periods where production_id = p_production_id;

  for v_item in
    select fi.raw_material_id, fi.quantity_kg, rm.cost_per_kg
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
      'Consumo automático da produção (registro editado)', p_production_id, v_record.created_by
    );
  end loop;

  for v_period in select value from jsonb_array_elements(coalesce(p_periods,'[]'::jsonb))
  loop
    insert into public.production_periods (
      production_id, period_number, start_time, end_time, duration_minutes,
      frequency_hz, bags, total_kg, tons_per_hour, is_estimated
    ) values (
      p_production_id,
      (v_period ->> 'period_number')::integer,
      (v_period ->> 'start_time')::time,
      (v_period ->> 'end_time')::time,
      coalesce((v_period ->> 'duration_minutes')::integer,0),
      coalesce((v_period ->> 'frequency_hz')::numeric,0),
      coalesce((v_period ->> 'bags')::integer,0),
      coalesce((v_period ->> 'total_kg')::numeric,0),
      coalesce((v_period ->> 'tons_per_hour')::numeric,0),
      coalesce((v_period ->> 'is_estimated')::boolean,true)
    );
  end loop;

  return p_production_id;
end;
$function$
;

revoke all on function public.save_product_with_formula(text,text,numeric,numeric,jsonb,uuid) from public, anon;
grant execute on function public.save_product_with_formula(text,text,numeric,numeric,jsonb,uuid) to authenticated;
revoke all on function public.update_production(uuid,uuid,date,integer,time,time,integer,integer,text,text,numeric,jsonb) from public, anon;
grant execute on function public.update_production(uuid,uuid,date,integer,time,time,integer,integer,text,text,numeric,jsonb) to authenticated;
