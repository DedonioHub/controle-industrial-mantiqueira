-- Tighten admin-only profile management and index foreign keys.
drop policy if exists "Admin manages profiles" on public.profiles;
create policy "Admin inserts profiles" on public.profiles for insert to authenticated
with check ((select private.is_active_admin()));
create policy "Admin updates profiles" on public.profiles for update to authenticated
using ((select private.is_active_admin())) with check ((select private.is_active_admin()));
create policy "Admin deletes profiles" on public.profiles for delete to authenticated
using ((select private.is_active_admin()));

create index if not exists idx_audit_user_id on public.audit_logs(user_id);
create index if not exists idx_formula_raw_material on public.product_formula_items(raw_material_id);
create index if not exists idx_production_created_by on public.production_records(created_by);
create index if not exists idx_stock_created_by on public.stock_movements(created_by);
create index if not exists idx_stock_production on public.stock_movements(production_id);
