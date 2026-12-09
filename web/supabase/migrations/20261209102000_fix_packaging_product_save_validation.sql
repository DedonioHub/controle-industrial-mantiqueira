-- Product save v3: persist the packaging rule and safely rebuild past package use
-- only for products that already had packaging movements. First-time setup is
-- prospective, avoiding automatic deductions for batches produced before setup.
CREATE OR REPLACE FUNCTION public.save_product_with_formula_v3(
  p_name text,
  p_brand text,
  p_bag_weight_kg numeric,
  p_sale_price numeric,
  p_formula jsonb,
  p_product_id uuid,
  p_commission_rate numeric,
  p_packaging jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_product_id uuid;
  v_item jsonb;
  v_raw_material_id uuid;
  v_quantity numeric;
  v_material_unit text;
  v_has_packaging_history boolean:=false;
  v_production record;
  v_pack record;
  v_needed numeric;
  v_packaging_cost numeric;
BEGIN
  IF NOT (SELECT private.is_active_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário.'; END IF;
  IF jsonb_typeof(COALESCE(p_formula,'[]'::jsonb))<>'array' THEN
    RAISE EXCEPTION 'A fórmula do produto precisa ser uma lista de ingredientes.';
  END IF;
  IF jsonb_typeof(COALESCE(p_packaging,'[]'::jsonb))<>'array' THEN
    RAISE EXCEPTION 'As embalagens precisam ser informadas em uma lista.';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(COALESCE(p_formula,'[]'::jsonb))
  LOOP
    v_raw_material_id:=(v_item->>'raw_material_id')::uuid;
    SELECT unit INTO v_material_unit FROM public.raw_materials
    WHERE id=v_raw_material_id AND active=true;
    IF NOT FOUND THEN RAISE EXCEPTION 'Uma matéria-prima da fórmula está inativa ou não existe.'; END IF;
    IF v_material_unit<>'kg' THEN
      RAISE EXCEPTION 'A composição da ração aceita somente matérias-primas cadastradas em kg.';
    END IF;
  END LOOP;

  FOR v_item IN SELECT value FROM jsonb_array_elements(COALESCE(p_packaging,'[]'::jsonb))
  LOOP
    v_raw_material_id:=(v_item->>'raw_material_id')::uuid;
    v_quantity:=(v_item->>'quantity_per_bag')::numeric;
    IF v_quantity IS NULL OR v_quantity<=0 THEN
      RAISE EXCEPTION 'A quantidade de embalagem por saco deve ser maior que zero.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.raw_materials
      WHERE id=v_raw_material_id AND active=true AND unit='unidade'
    ) THEN
      RAISE EXCEPTION 'Selecione um material de embalagem ativo com unidade de controle Unidade.';
    END IF;
  END LOOP;

  IF p_product_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.stock_movements sm
      JOIN public.production_records pr ON pr.id=sm.production_id
      WHERE pr.product_id=p_product_id AND sm.movement_type='exit' AND sm.unit='unidade'
    ) INTO v_has_packaging_history;
    DELETE FROM public.product_packaging_items WHERE product_id=p_product_id;
  END IF;

  v_product_id:=public.save_product_with_formula_v2(
    p_name,p_brand,p_bag_weight_kg,p_sale_price,p_formula,p_product_id,p_commission_rate
  );

  FOR v_item IN SELECT value FROM jsonb_array_elements(COALESCE(p_packaging,'[]'::jsonb))
  LOOP
    INSERT INTO public.product_packaging_items(product_id,raw_material_id,quantity_per_bag)
    VALUES(v_product_id,(v_item->>'raw_material_id')::uuid,(v_item->>'quantity_per_bag')::numeric);
  END LOOP;

  IF v_has_packaging_history THEN
    FOR v_production IN
      SELECT id,bags FROM public.production_records
      WHERE product_id=v_product_id ORDER BY production_date,id FOR UPDATE
    LOOP
      v_packaging_cost:=0;
      FOR v_pack IN
        SELECT ppi.raw_material_id,ppi.quantity_per_bag,rm.name,rm.unit,rm.stock_kg,rm.cost_per_kg
        FROM public.product_packaging_items ppi
        JOIN public.raw_materials rm ON rm.id=ppi.raw_material_id
        WHERE ppi.product_id=v_product_id AND rm.active=true
        ORDER BY ppi.raw_material_id FOR UPDATE OF rm
      LOOP
        v_needed:=v_production.bags*v_pack.quantity_per_bag;
        IF v_pack.unit<>'unidade' THEN RAISE EXCEPTION 'A embalagem % não está configurada em unidades.',v_pack.name; END IF;
        IF v_needed>v_pack.stock_kg+0.000001 THEN
          RAISE EXCEPTION 'Estoque insuficiente de % para recalcular o histórico: necessário % unidades; disponível %.',
            v_pack.name,round(v_needed,3),v_pack.stock_kg;
        END IF;
        UPDATE public.raw_materials SET stock_kg=stock_kg-v_needed,updated_at=now()
        WHERE id=v_pack.raw_material_id;
        INSERT INTO public.stock_movements(
          raw_material_id,movement_type,quantity_kg,unit_cost,unit,movement_date,
          description,production_id,created_by
        )
        SELECT v_pack.raw_material_id,'exit',v_needed,v_pack.cost_per_kg,'unidade',
          pr.production_date,'Consumo de embalagem recalculado após edição do produto',pr.id,pr.created_by
        FROM public.production_records pr WHERE pr.id=v_production.id;
        v_packaging_cost:=v_packaging_cost+(v_needed*v_pack.cost_per_kg);
      END LOOP;
      UPDATE public.production_records
      SET ingredient_cost=ingredient_cost+v_packaging_cost
      WHERE id=v_production.id;
    END LOOP;
  END IF;
  RETURN v_product_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_product_with_formula_v3(text,text,numeric,numeric,jsonb,uuid,numeric,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_product_with_formula_v3(text,text,numeric,numeric,jsonb,uuid,numeric,jsonb) TO authenticated;
REVOKE ALL ON FUNCTION private.refresh_finished_goods_cpv_for_production(uuid) FROM PUBLIC,anon,authenticated;
