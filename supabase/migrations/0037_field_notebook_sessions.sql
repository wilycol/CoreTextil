-- ============================================================
-- CoreTextil SaaS · Parte 37: Persistencia en la Nube del
-- Cuaderno de Campo IA (Chat + Bultos + Operaciones + Notas)
-- Ejecutar en el SQL Editor de Supabase para habilitar sincronización
-- automática entre celular y PC con RLS estricta por operario.
-- ============================================================

create table if not exists public.field_notebook_sessions (
    user_id uuid primary key references public.profiles(id) on delete cascade,
    state jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

alter table public.field_notebook_sessions enable row level security;

drop policy if exists "field_notebook_select_own" on public.field_notebook_sessions;
create policy "field_notebook_select_own"
    on public.field_notebook_sessions
    for select
    using (user_id = auth.uid());

drop policy if exists "field_notebook_insert_own" on public.field_notebook_sessions;
create policy "field_notebook_insert_own"
    on public.field_notebook_sessions
    for insert
    with check (user_id = auth.uid());

drop policy if exists "field_notebook_update_own" on public.field_notebook_sessions;
create policy "field_notebook_update_own"
    on public.field_notebook_sessions
    for update
    using (user_id = auth.uid())
    with check (user_id = auth.uid());
