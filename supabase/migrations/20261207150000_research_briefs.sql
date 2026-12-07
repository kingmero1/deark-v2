-- Research engine: cited briefs on clients, markets, competitors and opportunities, saved per workspace.
create table public.research_briefs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind text not null check (kind in ('client','market','competitor','opportunity','custom')),
  title text not null,
  subject text not null,
  focus text,
  region text,
  client_id uuid references public.clients(id) on delete set null,
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  content jsonb not null default '{}'::jsonb,
  error text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  refreshed_at timestamptz
);
create index research_briefs_workspace_idx on public.research_briefs (workspace_id, created_at desc);
create index research_briefs_client_idx on public.research_briefs (client_id) where client_id is not null;
create index research_briefs_created_by_idx on public.research_briefs (created_by);

alter table public.research_briefs enable row level security;
create policy research_select on public.research_briefs for select to authenticated using ((select private.has_role(workspace_id, 'viewer')));
create policy research_insert on public.research_briefs for insert to authenticated with check ((select private.has_role(workspace_id, 'editor')));
create policy research_update on public.research_briefs for update to authenticated using ((select private.has_role(workspace_id, 'editor'))) with check ((select private.has_role(workspace_id, 'editor')));
create policy research_delete on public.research_briefs for delete to authenticated using ((select private.has_role(workspace_id, 'editor')));

alter table public.ai_jobs add column if not exists research_id uuid references public.research_briefs(id) on delete set null;
create index if not exists ai_jobs_research_idx on public.ai_jobs (research_id) where research_id is not null;
