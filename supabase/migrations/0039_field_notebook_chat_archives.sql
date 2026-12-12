-- ============================================================
-- CoreTextil SaaS · Parte 39:
-- 1) Archivado Quincenal de Chats del Cuaderno IA (cero saturación)
-- 2) Presencia en línea (last_seen_at en profiles) para SuperAdmin
-- 3) Registro de incidencias del Agente Supervisor QA (ai_qa_incidents)
-- ============================================================

-- 1. Tabla de archivo quincenal de mensajes de chat (YYYY-MM-Q1 / YYYY-MM-Q2)
create table if not exists public.field_notebook_chat_archives (
    user_id uuid not null references public.profiles(id) on delete cascade,
    period_key text not null,
    messages jsonb not null default '[]'::jsonb,
    message_count integer not null default 0,
    updated_at timestamptz not null default now(),
    primary key (user_id, period_key)
);

alter table public.field_notebook_chat_archives enable row level security;

drop policy if exists "field_chat_archives_own_all" on public.field_notebook_chat_archives;
create policy "field_chat_archives_own_all"
    on public.field_notebook_chat_archives
    for all
    using (
      user_id = auth.uid()
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'superadmin')
    )
    with check (
      user_id = auth.uid()
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'superadmin')
    );

-- 2. Columna de última actividad en profiles para telemetría "Usuarios en línea"
alter table public.profiles
    add column if not exists last_seen_at timestamptz;

create index if not exists idx_profiles_last_seen_at on public.profiles(last_seen_at desc);

-- 3. Tabla persistente de incidencias detectadas por el Agente Supervisor QA de Chats
create table if not exists public.ai_qa_incidents (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles(id) on delete cascade,
    user_name text,
    user_email text,
    severity text not null check (severity in ('critical', 'warning', 'info')),
    category text not null,
    fingerprint text not null unique,
    title text not null,
    evidence text not null,
    status text not null default 'open' check (status in ('open', 'resolved', 'ignored')),
    notes text,
    detected_at timestamptz not null default now(),
    resolved_at timestamptz
);

create index if not exists idx_ai_qa_incidents_status on public.ai_qa_incidents(status, detected_at desc);

alter table public.ai_qa_incidents enable row level security;

drop policy if exists "ai_qa_incidents_superadmin_all" on public.ai_qa_incidents;
create policy "ai_qa_incidents_superadmin_all"
    on public.ai_qa_incidents
    for all
    using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'superadmin'))
    with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'superadmin'));
