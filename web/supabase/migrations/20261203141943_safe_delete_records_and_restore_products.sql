-- Safe deletion and archival operations for management records.
create or replace function public.delete_raw_material(p_raw_material_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_stock numeric;
  v_movements boolean;
  v_products text;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Acesso administrativo necessário.';
  end if;

  select stock_kg into v_stock
  from public.raw_materials
  where id = p_raw_material_id
  for update;

  if not found then
    raise exception 'Matéria-prima não encontrada.';
  end if;

  select string_agg(distinct p.name, ', ' order by p.name)
  into v_products
  from public.product_formula_items fi
  join public.products p on p.id = fi.product_id
  where fi.raw_material_id = p_raw_material_id and p.active = true;

  if v_products is not null then
    raise exception 'Esta matéria-prima ainda está nas fórmulas de: %. Edite essas fórmulas antes de excluir.', v_products;
  end if;

  if v_stock > 0 then
    raise exception 'Ainda existem % kg no estoque. Registre uma saída antes de excluir ou arquivar.', round(v_stock, 3);
  end if;

  select exists (
    select 1 from public.stock_movements
    where raw_material_id = p_raw_material_id
  ) into v_movements;

  if v_movements then
    update public.raw_materials
    set active = false, updated_at = now()
    where id = p_raw_material_id;
    return 'archived';
  end if;

  delete from public.raw_materials where id = p_raw_material_id;
  return 'deleted';
end;
$$;

create or replace function public.delete_product(p_product_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_has_history boolean;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Acesso administrativo necessário.';
  end if;

  perform 1 from public.products where id = p_product_id for update;
  if not found then
    raise exception 'Produto não encontrado.';
  end if;

  select exists (
    select 1 from public.production_records where product_id = p_product_id
  ) into v_has_history;

  if v_has_history then
    update public.products
    set active = false, updated_at = now()
    where id = p_product_id;

    -- Production records retain their product link and cost/revenue snapshots.
    -- Its old formula can be removed because it must no longer be used.
    delete from public.product_formula_items where product_id = p_product_id;
    return 'archived';
  end if;

  delete from public.products where id = p_product_id;
  return 'deleted';
end;
$$;

create or replace function public.delete_stock_movement(p_movement_id uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_movement record;
  v_stock numeric;
  v_cost numeric;
  v_new_stock numeric;
  v_new_cost numeric;
begin
  if not (select private.is_active_admin()) then
    raise exception 'Acesso administrativo necessário.';
  end if;

  select * into v_movement
  from public.stock_movements
  where id = p_movement_id
  for update;

  if not found then
    raise exception 'Movimentação não encontrada.';
  end if;

  if v_movement.production_id is not null then
    raise exception 'Esta baixa pertence a uma produção. Exclua o apontamento na aba Produção para devolver o estoque corretamente.';
  end if;

  if v_movement.movement_type not in ('entry','exit') then
    raise exception 'Este tipo de movimentação não pode ser excluído por esta opção.';
  end if;

  if exists (
    select 1 from public.stock_movements later
    where later.raw_material_id = v_movement.raw_material_id
      and later.created_at > v_movement.created_at
  ) then
    raise exception 'Há movimentações posteriores desta matéria-prima. Para manter o custo médio correto, só é possível excluir a movimentação mais recente.';
  end if;

  select stock_kg, cost_per_kg into v_stock, v_cost
  from public.raw_materials
  where id = v_movement.raw_material_id
  for update;

  if not found then
    raise exception 'Matéria-prima relacionada não encontrada.';
  end if;

  if v_movement.movement_type = 'entry' then
    if v_stock < v_movement.quantity_kg then
      raise exception 'O estoque atual já consumiu parte desta entrada. Não é seguro excluí-la.';
    end if;
    v_new_stock := v_stock - v_movement.quantity_kg;
    v_new_cost := case
      when v_new_stock > 0 then greatest(
        0,
        ((v_stock * v_cost) - (v_movement.quantity_kg * v_movement.unit_cost)) / v_new_stock
      )
      else 0
    end;
  else
    v_new_stock := v_stock + v_movement.quantity_kg;
    v_new_cost := v_cost;
  end if;

  update public.raw_materials
  set stock_kg = v_new_stock, cost_per_kg = v_new_cost, updated_at = now()
  where id = v_movement.raw_material_id;

  delete from public.stock_movements where id = p_movement_id;
  return true;
end;
$$;

-- Editing a previously archived product with a new formula reactivates it.
create or replace function public.save_product_with_formula(
  p_name text,
  p_brand text,
  p_bag_weight_kg numeric,
  p_sale_price numeric,
  p_formula jsonb,
  p_product_id uuid default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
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
    insert into public.product_formula_items (product_id, raw_material_id, quantity_kg)
    values (v_product_id, v_material_id, v_quantity);
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'A fórmula precisa ter ingredientes válidos.';
  end if;
  return v_product_id;
end;
$$;

revoke all on function public.delete_raw_material(uuid) from public, anon;
revoke all on function public.delete_product(uuid) from public, anon;
revoke all on function public.delete_stock_movement(uuid) from public, anon;
revoke all on function public.save_product_with_formula(text,text,numeric,numeric,jsonb,uuid) from public, anon;

grant execute on function public.delete_raw_material(uuid) to authenticated;
grant execute on function public.delete_product(uuid) to authenticated;
grant execute on function public.delete_stock_movement(uuid) to authenticated;
grant execute on function public.save_product_with_formula(text,text,numeric,numeric,jsonb,uuid) to authenticated;
