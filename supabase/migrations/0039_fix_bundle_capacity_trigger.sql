-- ==============================================================================
-- Migración 0039: Corregir trigger enforce_bundle_capacity (columna units_count)
-- + Permitir al jefe de satélite registrar producción por sus operarios
-- ==============================================================================
-- Causa raíz detectada en simulación real multi-rol (Pass 2, Acto 4):
--   0022_architecture_fixes.sql creó check_bundle_operation_capacity() usando
--   `SELECT quantity FROM public.order_bundles`, pero la columna real en
--   public.order_bundles se llama `units_count` (0001_tables.sql).
--   Eso devolvía Postgres 42703 (`column "quantity" does not exist`) e impedía
--   que cualquier operario registrara producción en daily_production_logs.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.check_bundle_operation_capacity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    bundle_qty INT;
    current_total INT;
BEGIN
    -- Bloqueo FOR UPDATE para evitar race conditions entre operarios simultáneos
    SELECT units_count INTO bundle_qty
    FROM public.order_bundles
    WHERE id = NEW.bundle_id
    FOR UPDATE;

    IF bundle_qty IS NULL THEN
        RAISE EXCEPTION 'Atado % no existe', NEW.bundle_id;
    END IF;

    -- Sumar unidades ya reportadas para esa operación en ese atado
    SELECT COALESCE(SUM(units_completed), 0) INTO current_total
    FROM public.daily_production_logs
    WHERE bundle_id = NEW.bundle_id
      AND operation_id = NEW.operation_id
      AND id IS DISTINCT FROM NEW.id;

    IF (current_total + NEW.units_completed) > bundle_qty THEN
        RAISE EXCEPTION 'Tope del atado superado: % de % piezas ya registradas para esta operacion', current_total, bundle_qty;
    END IF;

    RETURN NEW;
END;
$$;

-- Eliminar trigger redundante antiguo y dejar solo enforce_bundle_capacity (INSERT + UPDATE)
DROP TRIGGER IF EXISTS bundle_cap_check ON public.daily_production_logs;
DROP TRIGGER IF EXISTS enforce_bundle_capacity ON public.daily_production_logs;
CREATE TRIGGER enforce_bundle_capacity
    BEFORE INSERT OR UPDATE ON public.daily_production_logs
    FOR EACH ROW EXECUTE FUNCTION public.check_bundle_operation_capacity();

-- Permitir también que el jefe de satélite registre producción a nombre de un operario propio
DROP POLICY IF EXISTS "logs_insert_own" ON public.daily_production_logs;
CREATE POLICY "logs_insert_own" ON public.daily_production_logs
    FOR INSERT WITH CHECK (
        operator_id = auth.uid()
        OR EXISTS (
            SELECT 1 FROM public.profiles op
            WHERE op.id = daily_production_logs.operator_id
              AND op.satellite_owner_id = auth.uid()
        )
    );
