-- ============================================================
-- Migration 0040: Respuestas oficiales en support_tickets +
--                 Notificaciones In-App desde SuperAdmin ($0)
-- ============================================================

-- 1. Columnas de respuesta oficial en public.support_tickets
ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS admin_reply TEXT,
  ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS replied_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS user_seen_reply BOOLEAN NOT NULL DEFAULT true;

-- 2. Permitir que SuperAdmin inserte notificaciones In-App para cualquier usuario
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notifications'
      AND policyname = 'SuperAdmins insert notifications'
  ) THEN
    CREATE POLICY "SuperAdmins insert notifications"
      ON public.notifications FOR INSERT
      TO authenticated
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.profiles
          WHERE id = auth.uid() AND role::text = 'superadmin'
        )
      );
  END IF;
END $$;
