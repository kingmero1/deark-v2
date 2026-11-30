-- DEARK AI v2 — initial schema
-- Every business row carries workspace_id. RLS allows access only to members.

create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ───────────────────────── Workspaces & members ─────────────────────────
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  country text not null default 'NG',
  currency text not null default 'NGN',
  vat_rate numeric(5,2) not null default 7.5,
  brand_color text not null default '#0E3B5C',
  logo_path text,
  plan text not null default 'free' check (plan in ('free','growth','business')),
  monthly_ai_credits int not null default 50,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'editor' check (role in ('owner','editor','viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index members_user_idx on public.members(user_id);

-- Membership check. SECURITY DEFINER so policies on members do not recurse.
-- Reviewed: reads only members, fixed search_path, no dynamic SQL.
create or replace function private.has_role(ws uuid, min_role text default 'viewer')
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.workspace_id = ws
      and m.user_id = (select auth.uid())
      and case min_role
            when 'viewer' then true
            when 'editor' then m.role in ('owner','editor')
            when 'owner'  then m.role = 'owner'
            else false end
  );
$$;
revoke all on function private.has_role(uuid, text) from public;
grant execute on function private.has_role(uuid, text) to authenticated, service_role;

-- Creator becomes owner automatically.
create or replace function private.add_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.members(workspace_id, user_id, role) values (new.id, new.created_by, 'owner');
  return new;
end $$;
create trigger workspaces_add_owner after insert on public.workspaces
  for each row execute function private.add_owner();

-- ───────────────────────── Files ─────────────────────────
create table public.files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  path text not null unique,
  mime text,
  size_bytes bigint,
  kind text not null default 'upload' check (kind in ('upload','export','logo')),
  parse_status text not null default 'pending' check (parse_status in ('pending','parsing','parsed','failed')),
  pages int,
  text_content text,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index files_ws_idx on public.files(workspace_id);
create index files_created_by_idx on public.files(created_by);

-- ───────────────────────── Business facts (grounding) ─────────────────────────
create table public.facts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind text not null check (kind in ('company','offering','project','client','certification','team','term','other')),
  text text not null check (char_length(text) between 3 and 2000),
  source_file_id uuid references public.files(id) on delete set null,
  source_page int,
  status text not null default 'pending' check (status in ('pending','confirmed','rejected')),
  confirmed_by uuid references auth.users(id),
  confirmed_at timestamptz,
  embedding extensions.vector(1536),
  created_at timestamptz not null default now()
);
create index facts_ws_idx on public.facts(workspace_id, status);
create index facts_file_idx on public.facts(source_file_id);
create index facts_confirmed_by_idx on public.facts(confirmed_by);

-- ───────────────────────── Catalog (price list) ─────────────────────────
create table public.catalog_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text,
  unit text not null default 'each',
  price numeric(16,2) not null default 0 check (price >= 0),
  currency text not null default 'NGN',
  taxable boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index catalog_ws_idx on public.catalog_items(workspace_id);

-- ───────────────────────── CRM ─────────────────────────
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  industry text,
  address text,
  tin text,
  email text,
  phone text,
  notes text,
  created_at timestamptz not null default now()
);
create index clients_ws_idx on public.clients(workspace_id);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  role text,
  email text,
  phone text,
  is_decision_maker boolean not null default false,
  created_at timestamptz not null default now()
);
create index contacts_ws_idx on public.contacts(workspace_id);
create index contacts_client_idx on public.contacts(client_id);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  title text not null,
  kind text not null default 'direct' check (kind in ('direct','tender')),
  stage text not null default 'lead' check (stage in ('lead','qualified','proposal','negotiation','won','lost')),
  value numeric(18,2) not null default 0,
  currency text not null default 'NGN',
  probability int not null default 10 check (probability between 0 and 100),
  owner_id uuid default auth.uid() references auth.users(id),
  next_step text,
  next_step_due date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index deals_ws_idx on public.deals(workspace_id, stage);
create index deals_client_idx on public.deals(client_id);
create index deals_owner_idx on public.deals(owner_id);

-- ───────────────────────── Documents ─────────────────────────
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind text not null check (kind in ('proposal','quote','invoice','projection','business_plan','pitch_deck','tender')),
  title text not null,
  status text not null default 'draft' check (status in ('draft','generating','in_review','sent','viewed','accepted','declined','paid','overdue','submitted')),
  client_id uuid references public.clients(id) on delete set null,
  deal_id uuid references public.deals(id) on delete set null,
  source_document_id uuid references public.documents(id) on delete set null,
  template text not null default 'modern' check (template in ('modern','classic','minimal','bold')),
  number text,
  brief jsonb not null default '{}'::jsonb,
  content jsonb not null default '{"sections":[]}'::jsonb,
  currency text not null default 'NGN',
  discount_pct numeric(5,2) not null default 0,
  terms text,
  issue_date date default current_date,
  due_date date,
  totals jsonb not null default '{}'::jsonb,
  share_token text unique default encode(extensions.gen_random_bytes(18), 'hex'),
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, kind, number)
);
create index documents_ws_idx on public.documents(workspace_id, kind, updated_at desc);
create index documents_client_idx on public.documents(client_id);
create index documents_deal_idx on public.documents(deal_id);
create index documents_source_idx on public.documents(source_document_id);
create index documents_created_by_idx on public.documents(created_by);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  content jsonb not null,
  source text not null check (source in ('ai','user')),
  model text,
  cost_usd numeric(10,5),
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index docver_doc_idx on public.document_versions(document_id, created_at desc);
create index docver_ws_idx on public.document_versions(workspace_id);
create index docver_created_by_idx on public.document_versions(created_by);

create table public.line_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  position int not null default 0,
  section text,
  ref_no text,
  description text not null,
  note text,
  unit text not null default 'each',
  qty numeric(16,3) not null default 1 check (qty >= 0),
  unit_price numeric(18,2) not null default 0 check (unit_price >= 0),
  unit_price_usd numeric(18,2) not null default 0 check (unit_price_usd >= 0),
  taxable boolean not null default true,
  catalog_item_id uuid references public.catalog_items(id) on delete set null,
  buildup jsonb,
  created_at timestamptz not null default now()
);
create index line_items_doc_idx on public.line_items(document_id, position);
create index line_items_ws_idx on public.line_items(workspace_id);
create index line_items_catalog_idx on public.line_items(catalog_item_id);

create table public.financial_models (
  document_id uuid primary key references public.documents(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  assumptions jsonb not null default '{}'::jsonb,
  scenario text not null default 'base' check (scenario in ('cautious','base','ambitious')),
  outputs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index finmodel_ws_idx on public.financial_models(workspace_id);

create table public.tenders (
  document_id uuid primary key references public.documents(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  reference text,
  issuer text,
  closing_at timestamptz,
  fx_rate numeric(12,4) not null default 1550,
  min_local_content_pct numeric(5,2),
  go_no_go jsonb not null default '{}'::jsonb,
  stage text not null default 'requirements' check (stage in ('go_no_go','requirements','technical','commercial','review','submitted')),
  updated_at timestamptz not null default now()
);
create index tenders_ws_idx on public.tenders(workspace_id);

create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  clause text,
  text text not null,
  envelope text not null default 'technical' check (envelope in ('technical','commercial')),
  mandatory boolean not null default true,
  response text,
  status text not null default 'gap' check (status in ('gap','in_review','met','not_applicable')),
  source_file_id uuid references public.files(id) on delete set null,
  source_page int,
  created_at timestamptz not null default now()
);
create index req_doc_idx on public.requirements(document_id);
create index req_ws_idx on public.requirements(workspace_id);
create index req_file_idx on public.requirements(source_file_id);

-- ───────────────────────── Activity, AI jobs, usage ─────────────────────────
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  client_id uuid references public.clients(id) on delete cascade,
  deal_id uuid references public.deals(id) on delete set null,
  document_id uuid references public.documents(id) on delete set null,
  kind text not null,
  summary text not null,
  meta jsonb not null default '{}'::jsonb,
  actor_id uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index activities_ws_idx on public.activities(workspace_id, created_at desc);
create index activities_client_idx on public.activities(client_id, created_at desc);
create index activities_deal_idx on public.activities(deal_id);
create index activities_doc_idx on public.activities(document_id);
create index activities_actor_idx on public.activities(actor_id);

create table public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  file_id uuid references public.files(id) on delete set null,
  kind text not null,
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  progress int not null default 0,
  message text,
  model text,
  tokens_in int not null default 0,
  tokens_out int not null default 0,
  cost_usd numeric(10,5) not null default 0,
  latency_ms int,
  error text,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index ai_jobs_ws_idx on public.ai_jobs(workspace_id, created_at desc);
create index ai_jobs_doc_idx on public.ai_jobs(document_id);
create index ai_jobs_file_idx on public.ai_jobs(file_id);
create index ai_jobs_created_by_idx on public.ai_jobs(created_by);

create table public.usage (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  month date not null,
  ai_credits_used int not null default 0,
  primary key (workspace_id, month)
);

create table public.doc_counters (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind text not null,
  next_value int not null default 1,
  primary key (workspace_id, kind)
);

-- Gap-free per-workspace numbering, taken in the caller's transaction.
create or replace function public.next_doc_number(ws uuid, doc_kind text)
returns text language plpgsql security invoker set search_path = '' as $$
declare n int; prefix text;
begin
  if not private.has_role(ws, 'editor') then raise exception 'not allowed'; end if;
  insert into public.doc_counters(workspace_id, kind) values (ws, doc_kind)
    on conflict (workspace_id, kind) do update set next_value = public.doc_counters.next_value + 1
    returning next_value into n;
  prefix := case doc_kind when 'quote' then 'QT' when 'invoice' then 'INV' when 'proposal' then 'PR' when 'tender' then 'BID' else 'DOC' end;
  return prefix || '-' || lpad(n::text, 4, '0');
end $$;

-- Vector search over confirmed facts.
create or replace function public.match_facts(ws uuid, query_embedding extensions.vector(1536), match_count int default 12)
returns table (id uuid, kind text, text text, similarity float)
language sql stable security invoker set search_path = '' as $$
  select f.id, f.kind, f.text, 1 - (f.embedding operator(extensions.<=>) query_embedding) as similarity
  from public.facts f
  where f.workspace_id = ws and f.status = 'confirmed' and f.embedding is not null
  order by f.embedding operator(extensions.<=>) query_embedding
  limit match_count;
$$;

-- updated_at
create or replace function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger documents_touch before update on public.documents for each row execute function private.touch();
create trigger deals_touch before update on public.deals for each row execute function private.touch();

-- ───────────────────────── RLS ─────────────────────────
alter table public.workspaces enable row level security;
alter table public.members enable row level security;

create policy ws_select on public.workspaces for select to authenticated using (private.has_role(id));
create policy ws_insert on public.workspaces for insert to authenticated with check (created_by = (select auth.uid()));
create policy ws_update on public.workspaces for update to authenticated using (private.has_role(id, 'owner')) with check (private.has_role(id, 'owner'));
create policy ws_delete on public.workspaces for delete to authenticated using (private.has_role(id, 'owner'));

create policy members_select on public.members for select to authenticated using (private.has_role(workspace_id));
create policy members_write on public.members for insert to authenticated with check (private.has_role(workspace_id, 'owner'));
create policy members_update on public.members for update to authenticated using (private.has_role(workspace_id, 'owner'));
create policy members_delete on public.members for delete to authenticated using (private.has_role(workspace_id, 'owner') or user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['files','facts','catalog_items','clients','contacts','deals','documents','document_versions',
                           'line_items','financial_models','tenders','requirements','activities','ai_jobs','usage','doc_counters']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (private.has_role(workspace_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (private.has_role(workspace_id, %L))', t || '_insert', t, 'editor');
    execute format('create policy %I on public.%I for update to authenticated using (private.has_role(workspace_id, %L)) with check (private.has_role(workspace_id, %L))', t || '_update', t, 'editor', 'editor');
    execute format('create policy %I on public.%I for delete to authenticated using (private.has_role(workspace_id, %L))', t || '_delete', t, 'editor');
  end loop;
end $$;

-- ───────────────────────── Storage ─────────────────────────
insert into storage.buckets (id, name, public) values ('files', 'files', false) on conflict (id) do nothing;

-- Object paths are '<workspace_id>/...'
create policy files_bucket_select on storage.objects for select to authenticated
  using (bucket_id = 'files' and private.has_role(((storage.foldername(name))[1])::uuid));
create policy files_bucket_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and private.has_role(((storage.foldername(name))[1])::uuid, 'editor'));
create policy files_bucket_delete on storage.objects for delete to authenticated
  using (bucket_id = 'files' and private.has_role(((storage.foldername(name))[1])::uuid, 'editor'));

-- ───────────────────────── Realtime ─────────────────────────
alter publication supabase_realtime add table public.ai_jobs;
alter publication supabase_realtime add table public.documents;
