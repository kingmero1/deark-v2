-- Quotation extras shown to the client: revision number, Incoterms, delivery place, lead time, warranty.
alter table public.documents
  add column if not exists revision int not null default 0 check (revision >= 0),
  add column if not exists incoterm text check (incoterm is null or incoterm in ('EXW','FCA','FAS','FOB','CFR','CIF','CPT','CIP','DAP','DPU','DDP')),
  add column if not exists delivery_place text check (char_length(delivery_place) <= 200),
  add column if not exists lead_time text check (char_length(lead_time) <= 200),
  add column if not exists warranty text check (char_length(warranty) <= 2000);

-- Internal costing for a quote: never exported, never on the client link, editors only.
create table if not exists public.quote_costing (
  document_id uuid primary key references public.documents(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  lines jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists quote_costing_ws_idx on public.quote_costing(workspace_id);
alter table public.quote_costing enable row level security;
create policy quote_costing_select on public.quote_costing for select to authenticated using (private.has_role(workspace_id, 'editor'));
create policy quote_costing_insert on public.quote_costing for insert to authenticated with check (private.has_role(workspace_id, 'editor'));
create policy quote_costing_update on public.quote_costing for update to authenticated using (private.has_role(workspace_id, 'editor')) with check (private.has_role(workspace_id, 'editor'));
create policy quote_costing_delete on public.quote_costing for delete to authenticated using (private.has_role(workspace_id, 'editor'));
