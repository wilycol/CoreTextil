-- ============================================================
-- CoreTextil SaaS · Parte 38: Fix P0 RLS Satélite + Operarios
-- Detectado en vivo durante la Simulación Multi-Rol de 7 Actos:
--   1. garment_operations_read_team y garment_parts_read_team tenían
--      auto-JOIN recursivo que disparaba error Postgres 42P17
--      ("infinite recursion detected in policy") dejando vacía la
--      lista de operaciones para Operarios y Talleres Satélite.
--   2. production_orders solo tenía política UPDATE para la Marca
--      (orders_tenant_update), bloqueando silenciosamente al Taller
--      Satélite cuando pulsaba "Aceptar Corte".
-- ============================================================

-- 1. Corregir recursión infinita en garment_operations_read_team
drop policy if exists "garment_operations_read_team" on public.garment_operations;
create policy "garment_operations_read_team" on public.garment_operations
    for select using (
        exists (
            select 1 from public.production_orders o
            where o.garment_id = garment_operations.garment_id
              and o.satellite_user_id = public.current_satellite_id()
        )
    );

-- 2. Corregir recursión infinita en garment_parts_read_team
drop policy if exists "garment_parts_read_team" on public.garment_parts;
create policy "garment_parts_read_team" on public.garment_parts
    for select using (
        exists (
            select 1 from public.production_orders o
            where o.garment_id = garment_parts.garment_id
              and o.satellite_user_id = public.current_satellite_id()
        )
    );

-- 3. Permitir al Taller Satélite asignado aceptar/negociar/rechazar sus órdenes
drop policy if exists "orders_satellite_update" on public.production_orders;
create policy "orders_satellite_update" on public.production_orders
    for update
    using (satellite_user_id = auth.uid())
    with check (satellite_user_id = auth.uid());
