-- ============================================================
-- Migration 0043: Bloque 1 (Candado Secuencial DAG + Gate 0)
--                 + Bloque 2 (Mesa de Corte + Multi-QR por Componente)
--                 (100% idempotente)
-- ============================================================

-- 1. Switch configurable por taller satélite / fábrica
ALTER TABLE public.satellite_cost_profiles
  ADD COLUMN IF NOT EXISTS strict_workflow_enabled BOOLEAN NOT NULL DEFAULT false;

-- 2. Multi-QR por componente de conjunto + sello Gate 0 en order_bundles
ALTER TABLE public.order_bundles
  ADD COLUMN IF NOT EXISTS component_label VARCHAR(60) NOT NULL DEFAULT 'Completo',
  ADD COLUMN IF NOT EXISTS cut_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cut_confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- 3. Sello de confirmación de Mesa de Corte y notas de merma en production_orders
ALTER TABLE public.production_orders
  ADD COLUMN IF NOT EXISTS cut_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cut_confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cut_notes TEXT;

-- 4. Políticas RLS idempotentes para que el rol 'cutter' (Mesa de Corte) opere órdenes y atados de su tenant
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'production_orders'
      AND policyname = 'cutter_update_tenant_orders'
  ) THEN
    CREATE POLICY "cutter_update_tenant_orders"
      ON public.production_orders FOR UPDATE
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.profiles p
          WHERE p.id = auth.uid()
            AND p.role::text IN ('cutter', 'brand_admin', 'factory_admin', 'superadmin')
            AND (p.role::text = 'superadmin' OR p.tenant_id = production_orders.tenant_id)
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'order_bundles'
      AND policyname = 'cutter_update_tenant_bundles'
  ) THEN
    CREATE POLICY "cutter_update_tenant_bundles"
      ON public.order_bundles FOR UPDATE
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.production_orders po
          JOIN public.profiles p ON p.id = auth.uid()
          WHERE po.id = order_bundles.order_id
            AND p.role::text IN ('cutter', 'brand_admin', 'factory_admin', 'superadmin')
            AND (p.role::text = 'superadmin' OR p.tenant_id = po.tenant_id)
        )
      );
  END IF;
END $$;
