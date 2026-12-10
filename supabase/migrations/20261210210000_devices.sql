-- Phones registered for "your draft is ready" notifications (mobile apps).
create table if not exists public.devices (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('android', 'ios')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists devices_user_idx on public.devices(user_id);
alter table public.devices enable row level security;
create policy devices_select on public.devices for select to authenticated using (user_id = (select auth.uid()));
create policy devices_delete on public.devices for delete to authenticated using (user_id = (select auth.uid()));
-- Inserts and updates go through the server (service role), which sets user_id from the session.
