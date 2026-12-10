CREATE OR REPLACE FUNCTION public.update_raw_material_unit(
  p_raw_material_id uuid,
  p_name text,
  p_unit text,
  p_cost_per_unit numeric,
  p_minimum_stock numeric,
  p_opening_stock numeric,
  p_cpv_account_code text
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_old_unit text;
  v_production_id uuid;
BEGIN
  IF NOT (SELECT private.is_active_admin()) THEN
    RAISE EXCEPTION 'Acesso administrativo necessário.';
  END IF;
  IF p_name IS NULL OR length(trim(p_name))=0 THEN
    RAISE EXCEPTION 'Informe o nome da matéria-prima.';
  END IF;
  IF p_unit IS NULL OR p_unit NOT IN ('kg','unidade','metro') THEN
    RAISE EXCEPTION 'Unidade inválida. Escolha kg, unidade ou metro.';
  END IF;
  IF p_cost_per_unit IS NULL OR p_cost_per_unit<0
     OR p_minimum_stock IS NULL OR p_minimum_stock<0
     OR p_opening_stock IS NULL OR p_opening_stock<0 THEN
    RAISE EXCEPTION 'Custo, estoque mínimo e saldo físico precisam ser iguais ou maiores que zero.';
  END IF;
  IF p_cpv_account_code IS NULL OR p_cpv_account_code NOT IN ('3.01','3.02','3.03','3.04','3.05') THEN
    RAISE EXCEPTION 'Classificação de custo inválida.';
  END IF;

  SELECT unit INTO v_old_unit
  FROM public.raw_materials
  WHERE id=p_raw_material_id AND active=true
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Matéria-prima não encontrada ou inativa.'; END IF;

  IF p_unit<>'kg' AND EXISTS (
    SELECT 1 FROM public.product_formula_items WHERE raw_material_id=p_raw_material_id
  ) THEN
    RAISE EXCEPTION 'Esta matéria-prima participa de fórmulas de ração. Remova-a das fórmulas antes de mudar para unidade ou metro.';
  END IF;
  IF p_unit<>'unidade' AND EXISTS (
    SELECT 1 FROM public.product_packaging_items WHERE raw_material_id=p_raw_material_id
  ) THEN
    RAISE EXCEPTION 'Esta matéria-prima está vinculada como embalagem de produtos. Mantenha Unidade ou remova o vínculo nos produtos.';
  END IF;

  UPDATE public.raw_materials
  SET name=trim(p_name),unit=p_unit,cost_per_kg=p_cost_per_unit,
      minimum_stock_kg=p_minimum_stock,stock_kg=0,
      cpv_account_code=p_cpv_account_code,updated_at=now()
  WHERE id=p_raw_material_id;

  -- Historical movements keep their original unit and unit cost. Recounted stock
  -- is recorded as a new opening movement in the selected unit.
  IF p_opening_stock>0 THEN
    INSERT INTO public.stock_movements(
      raw_material_id,movement_type,quantity_kg,unit_cost,unit,movement_date,
      description,created_by
    ) VALUES (
      p_raw_material_id,'entry',p_opening_stock,p_cost_per_unit,p_unit,current_date,
      CASE WHEN v_old_unit=p_unit
        THEN 'Ajuste de inventário físico após edição do cadastro'
        ELSE 'Inventário físico inicial após alteração de unidade'
      END,
      (SELECT auth.uid())
    );
    UPDATE public.raw_materials
    SET stock_kg=p_opening_stock,updated_at=now()
    WHERE id=p_raw_material_id;
  END IF;

  -- Reclassify historical finished-goods CPV if the DRE account changed.
  FOR v_production_id IN
    SELECT DISTINCT production_id
    FROM public.stock_movements
    WHERE raw_material_id=p_raw_material_id
      AND movement_type='exit'
      AND production_id IS NOT NULL
  LOOP
    PERFORM private.refresh_finished_goods_cpv_for_production(v_production_id);
  END LOOP;

  RETURN p_opening_stock;
END;
$function$;
REVOKE ALL ON FUNCTION public.update_raw_material_unit(uuid,text,text,numeric,numeric,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_raw_material_unit(uuid,text,text,numeric,numeric,numeric,text) TO authenticated;
