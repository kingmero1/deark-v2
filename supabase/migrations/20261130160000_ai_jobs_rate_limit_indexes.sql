create index if not exists ai_jobs_user_recent_idx on public.ai_jobs (created_by, created_at desc);
create index if not exists ai_jobs_ws_active_idx on public.ai_jobs (workspace_id, status) where status in ('queued', 'running');
