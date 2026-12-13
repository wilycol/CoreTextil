-- ============================================================
-- CoreTextil SaaS · Parte 38: Acceso del Dueño de Taller Satélite
-- para revisar y aprobar/rechazar rectificaciones del Cuaderno IA
-- de sus operarios afiliados (satellite_owner_id = auth.uid()).
-- ============================================================

drop policy if exists "field_notebook_select_satellite_owner" on public.field_notebook_sessions;
create policy "field_notebook_select_satellite_owner"
    on public.field_notebook_sessions
    for select
    using (
      exists (
        select 1
        from public.profiles op
        where op.id = field_notebook_sessions.user_id
          and op.satellite_owner_id = auth.uid()
      )
      or exists (
        select 1
        from public.profiles me
        where me.id = auth.uid()
          and me.role = 'superadmin'
      )
    );

drop policy if exists "field_notebook_update_satellite_owner" on public.field_notebook_sessions;
create policy "field_notebook_update_satellite_owner"
    on public.field_notebook_sessions
    for update
    using (
      exists (
        select 1
        from public.profiles op
        where op.id = field_notebook_sessions.user_id
          and op.satellite_owner_id = auth.uid()
      )
      or exists (
        select 1
        from public.profiles me
        where me.id = auth.uid()
          and me.role = 'superadmin'
      )
    )
    with check (
      exists (
        select 1
        from public.profiles op
        where op.id = field_notebook_sessions.user_id
          and op.satellite_owner_id = auth.uid()
      )
      or exists (
        select 1
        from public.profiles me
        where me.id = auth.uid()
          and me.role = 'superadmin'
      )
    );
