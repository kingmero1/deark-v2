-- New document types: company profile (PDQS/003) and commercial proposal (PDQS/005).
alter table public.documents drop constraint if exists documents_kind_check;
alter table public.documents add constraint documents_kind_check
  check (kind in ('proposal','quote','invoice','projection','business_plan','pitch_deck','tender','company_profile','commercial_proposal'));

create or replace function public.next_doc_number(ws uuid, doc_kind text)
returns text language plpgsql security invoker set search_path = '' as $$
declare n int; prefix text;
begin
  if not private.has_role(ws, 'editor') then raise exception 'not allowed'; end if;
  insert into public.doc_counters(workspace_id, kind) values (ws, doc_kind)
    on conflict (workspace_id, kind) do update set next_value = public.doc_counters.next_value + 1
    returning next_value into n;
  prefix := case doc_kind when 'quote' then 'QT' when 'invoice' then 'INV' when 'proposal' then 'PR' when 'tender' then 'BID'
    when 'commercial_proposal' then 'CP' else 'DOC' end;
  return prefix || '-' || lpad(n::text, 4, '0');
end $$;
