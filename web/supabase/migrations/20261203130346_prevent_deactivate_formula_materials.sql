-- Prevent deactivating raw materials still used by product formulas.
create or replace function private.prevent_deactivate_material_in_use()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.active = true and new.active = false
     and exists (
       select 1
       from public.product_formula_items fi
       where fi.raw_material_id = old.id
     ) then
    raise exception 'Não é possível desativar esta matéria-prima enquanto ela estiver vinculada a uma fórmula de produto.';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_deactivate_material_in_use on public.raw_materials;
create trigger prevent_deactivate_material_in_use
before update of active on public.raw_materials
for each row
execute function private.prevent_deactivate_material_in_use();
