-- Multi-unit raw-material inventory and automatic product packaging consumption.
-- Numeric legacy fields remain unchanged; their values use the material's unit.
DO $
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='raw_materials_unit_check' AND conrelid='public.raw_materials'::regclass) THEN
    ALTER TABLE public.raw_materials ADD CONSTRAINT raw_materials_unit_check CHECK (unit IN ('kg','unidade','metro'));
  END IF;
END;
$;

ALTER TABLE public.stock_movements
  ADD COLUMN IF NOT EXISTS unit text NOT NULL DEFAULT 'kg';

UPDATE public.stock_movements sm
SET unit=rm.unit
FROM public.raw_materials rm
WHERE rm.id=sm.raw_material_id AND sm.unit='kg' AND rm.unit<>'kg';

DO $
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='stock_movements_unit_check' AND conrelid='public.stock_movements'::regclass) THEN
    ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_unit_check CHECK (unit IN ('kg','unidade','metro'));
  END IF;
END;
$;

CREATE TABLE IF NOT EXISTS public.product_packaging_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  raw_material_id uuid NOT NULL REFERENCES public.raw_materials(id) ON DELETE RESTRICT,
  quantity_per_bag numeric NOT NULL CHECK (quantity_per_bag>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(product_id,raw_material_id)
);
ALTER TABLE public.product_packaging_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS product_packaging_items_admin_all ON public.product_packaging_items;
CREATE POLICY product_packaging_items_admin_all ON public.product_packaging_items
  FOR ALL TO authenticated
  USING ((SELECT private.is_active_admin()))
  WITH CHECK ((SELECT private.is_active_admin()));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.product_packaging_items TO authenticated;

-- Consume each configured package once when the first ingredient movement for
-- a production is inserted. Further formula lines do not repeat the consumption.
CREATE OR REPLACE FUNCTION private.consume_packaging_after_production_material_exit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_source_unit text;
  v_product_id uuid;
  v_bags integer;
  v_created_by uuid;
  v_item record;
  v_needed numeric;
  v_packaging_cost numeric := 0;
BEGIN
  IF NOT (SELECT private.is_active_admin()) THEN
    RAISE EXCEPTION 'Acesso administrativo necessário.';
  END IF;
  IF NEW.production_id IS NULL OR NEW.movement_type<>'exit' THEN RETURN NEW; END IF;

  SELECT unit INTO v_source_unit FROM public.raw_materials WHERE id=NEW.raw_material_id;
  IF COALESCE(v_source_unit,'kg')<>'kg' THEN RETURN NEW; END IF;

  SELECT product_id,bags,created_by INTO v_product_id,v_bags,v_created_by
  FROM public.production_records WHERE id=NEW.production_id;
  IF v_product_id IS NULL THEN RETURN NEW; END IF;

  IF EXISTS (
    SELECT 1 FROM public.stock_movements sm
    JOIN public.product_packaging_items ppi
      ON ppi.product_id=v_product_id AND ppi.raw_material_id=sm.raw_material_id
    WHERE sm.production_id=NEW.production_id AND sm.movement_type='exit'
  ) THEN RETURN NEW; END IF;

  FOR v_item IN
    SELECT ppi.raw_material_id,ppi.quantity_per_bag,rm.name,rm.unit,rm.stock_kg,rm.cost_per_kg
    FROM public.product_packaging_items ppi
    JOIN public.raw_materials rm ON rm.id=ppi.raw_material_id
    WHERE ppi.product_id=v_product_id AND rm.active=true
    ORDER BY ppi.raw_material_id
    FOR UPDATE OF rm
  LOOP
    IF v_item.unit<>'unidade' THEN
      RAISE EXCEPTION 'O item de embalagem % precisa estar cadastrado com unidade de controle Unidade.',v_item.name;
    END IF;
    v_needed:=v_bags*v_item.quantity_per_bag;
    IF v_needed>v_item.stock_kg+0.000001 THEN
      RAISE EXCEPTION 'Estoque insuficiente de %: necessário % unidades; disponível %.',
        v_item.name,round(v_needed,3),v_item.stock_kg;
    END IF;
    UPDATE public.raw_materials SET stock_kg=stock_kg-v_needed,updated_at=now()
    WHERE id=v_item.raw_material_id;
    INSERT INTO public.stock_movements(
      raw_material_id,movement_type,quantity_kg,unit_cost,unit,movement_date,
      description,production_id,created_by
    ) VALUES (
      v_item.raw_material_id,'exit',v_needed,v_item.cost_per_kg,'unidade',
      (SELECT production_date FROM public.production_records WHERE id=NEW.production_id),
      'Consumo automático de embalagens da produção',NEW.production_id,v_created_by
    );
    v_packaging_cost:=v_packaging_cost+(v_needed*v_item.cost_per_kg);
  END LOOP;

  IF v_packaging_cost>0 THEN
    UPDATE public.production_records SET ingredient_cost=ingredient_cost+v_packaging_cost
    WHERE id=NEW.production_id;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.consume_packaging_after_production_material_exit() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS aaa_consume_product_packaging ON public.stock_movements;
CREATE TRIGGER aaa_consume_product_packaging
  AFTER INSERT ON public.stock_movements
  FOR EACH ROW WHEN (NEW.production_id IS NOT NULL AND NEW.movement_type='exit')
  EXECUTE FUNCTION private.consume_packaging_after_production_material_exit();

-- Recalculate CPV on insert, update or reversal of any production consumption.
CREATE OR REPLACE FUNCTION private.refresh_finished_goods_cpv_for_production(p_production_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_product_id uuid;
  v_total_bags numeric;
  v_301 numeric:=0;
  v_302 numeric:=0;
  v_303 numeric:=0;
  v_304 numeric:=0;
  v_305 numeric:=0;
BEGIN
  IF p_production_id IS NULL THEN RETURN; END IF;
  SELECT product_id INTO v_product_id FROM public.production_records WHERE id=p_production_id;
  IF v_product_id IS NULL THEN RETURN; END IF;
  SELECT COALESCE(sum(quantity_bags),0) INTO v_total_bags
  FROM public.finished_goods_movements
  WHERE production_id=p_production_id AND product_id=v_product_id AND movement_type='production_in';
  IF v_total_bags<=0 THEN RETURN; END IF;

  SELECT
    COALESCE(sum(sm.quantity_kg*sm.unit_cost) FILTER (WHERE rm.cpv_account_code='3.01'),0),
    COALESCE(sum(sm.quantity_kg*sm.unit_cost) FILTER (WHERE rm.cpv_account_code='3.02'),0),
    COALESCE(sum(sm.quantity_kg*sm.unit_cost) FILTER (WHERE rm.cpv_account_code='3.03'),0),
    COALESCE(sum(sm.quantity_kg*sm.unit_cost) FILTER (WHERE rm.cpv_account_code='3.04'),0),
    COALESCE(sum(sm.quantity_kg*sm.unit_cost) FILTER (WHERE rm.cpv_account_code='3.05'),0)
  INTO v_301,v_302,v_303,v_304,v_305
  FROM public.stock_movements sm
  JOIN public.raw_materials rm ON rm.id=sm.raw_material_id
  WHERE sm.production_id=p_production_id AND sm.movement_type='exit';

  UPDATE public.finished_goods_movements fg
  SET cpv_301=round(v_301*fg.quantity_bags/nullif(v_total_bags,0),2),
      cpv_302=round(v_302*fg.quantity_bags/nullif(v_total_bags,0),2),
      cpv_303=round(v_303*fg.quantity_bags/nullif(v_total_bags,0),2),
      cpv_304=round(v_304*fg.quantity_bags/nullif(v_total_bags,0),2),
      cpv_305=round(v_305*fg.quantity_bags/nullif(v_total_bags,0),2)
  WHERE fg.production_id=p_production_id AND fg.product_id=v_product_id
    AND fg.movement_type='production_in';
END;
$function$;

CREATE OR REPLACE FUNCTION public.refresh_finished_goods_cpv_after_stock_exit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT (SELECT private.is_active_admin()) THEN
    RAISE EXCEPTION 'Acesso administrativo necessário.';
  END IF;
  IF TG_OP='DELETE' THEN
    PERFORM private.refresh_finished_goods_cpv_for_production(OLD.production_id);
    RETURN OLD;
  ELSIF TG_OP='UPDATE' THEN
    IF OLD.production_id IS DISTINCT FROM NEW.production_id THEN
      PERFORM private.refresh_finished_goods_cpv_for_production(OLD.production_id);
    END IF;
    PERFORM private.refresh_finished_goods_cpv_for_production(NEW.production_id);
    RETURN NEW;
  ELSE
    PERFORM private.refresh_finished_goods_cpv_for_production(NEW.production_id);
    RETURN NEW;
  END IF;
END;
$function$;
DROP TRIGGER IF EXISTS trg_refresh_finished_goods_cpv ON public.stock_movements;
CREATE TRIGGER trg_refresh_finished_goods_cpv
  AFTER INSERT OR UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.refresh_finished_goods_cpv_after_stock_exit();

-- The legacy RPC parameter names remain stable; quantity and unit cost now use
-- the material's selected inventory unit.
CREATE OR REPLACE FUNCTION public.register_stock_movement(
  p_raw_material_id uuid,
  p_movement_type text,
  p_quantity_kg numeric,
  p_unit_cost numeric DEFAULT 0,
  p_movement_date date DEFAULT CURRENT_DATE,
  p_description text DEFAULT ''
)
RETURNS numeric
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_stock numeric;
  v_old_cost numeric;
  v_new_stock numeric;
  v_new_cost numeric;
  v_recorded_cost numeric;
  v_unit text;
BEGIN
  IF NOT (SELECT private.is_active_admin()) THEN RAISE EXCEPTION 'Acesso administrativo necessário.'; END IF;
  IF p_movement_type NOT IN ('entry','exit') THEN RAISE EXCEPTION 'Tipo de movimentação inválido.'; END IF;
  IF p_quantity_kg IS NULL OR p_quantity_kg<=0 OR p_unit_cost IS NULL OR p_unit_cost<0 THEN
    RAISE EXCEPTION 'Quantidade ou custo inválido.';
  END IF;
  SELECT stock_kg,cost_per_kg,unit INTO v_stock,v_old_cost,v_unit
  FROM public.raw_materials WHERE id=p_raw_material_id AND active=true FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Matéria-prima não encontrada ou inativa.'; END IF;

  IF p_movement_type='entry' THEN
    v_new_stock:=v_stock+p_quantity_kg;
    v_new_cost:=CASE WHEN v_new_stock>0
      THEN ((v_stock*v_old_cost)+(p_quantity_kg*p_unit_cost))/v_new_stock ELSE p_unit_cost END;
    v_recorded_cost:=p_unit_cost;
  ELSE
    IF p_quantity_kg>v_stock THEN
      RAISE EXCEPTION 'Saldo insuficiente. Disponível: % %.',v_stock,v_unit;
    END IF;
    v_new_stock:=v_stock-p_quantity_kg;
    v_new_cost:=v_old_cost;
    v_recorded_cost:=v_old_cost;
  END IF;

  UPDATE public.raw_materials
  SET stock_kg=v_new_stock,cost_per_kg=v_new_cost,updated_at=now()
  WHERE id=p_raw_material_id;
  INSERT INTO public.stock_movements(
    raw_material_id,movement_type,quantity_kg,unit_cost,unit,movement_date,description,created_by
  ) VALUES (
    p_raw_material_id,p_movement_type,p_quantity_kg,v_recorded_cost,v_unit,
    COALESCE(p_movement_date,current_date),COALESCE(p_description,''),(SELECT auth.uid())
  );
  RETURN v_new_stock;
END;
$function$;
