-- Changes Noah made to a document from a typed or spoken instruction. "before" holds what the document
-- was (content, editable fields, line items) so Undo can put it back exactly.
create table if not exists public.doc_edits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  instruction text not null check (char_length(instruction) <= 2000),
  summary text not null default '',
  changes jsonb not null default '[]'::jsonb,
  before jsonb not null,
  after_stamp timestamptz,
  status text not null default 'applied' check (status in ('applied', 'kept', 'undone')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists doc_edits_doc_idx on public.doc_edits(document_id, created_at desc);
alter table public.doc_edits enable row level security;
create policy doc_edits_select on public.doc_edits for select to authenticated using (private.has_role(workspace_id, 'editor'));
create policy doc_edits_insert on public.doc_edits for insert to authenticated with check (private.has_role(workspace_id, 'editor'));
create policy doc_edits_update on public.doc_edits for update to authenticated using (private.has_role(workspace_id, 'editor')) with check (private.has_role(workspace_id, 'editor'));
