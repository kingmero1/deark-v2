-- Deleting an account (Settings → Delete my account) must not be blocked by records the person made in
-- workspaces they were invited to: those records stay, without the link to the deleted person.
alter table public.deals drop constraint if exists deals_owner_id_fkey;
alter table public.deals add constraint deals_owner_id_fkey foreign key (owner_id) references auth.users(id) on delete set null;
alter table public.files drop constraint if exists files_created_by_fkey;
alter table public.files add constraint files_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;
alter table public.facts drop constraint if exists facts_confirmed_by_fkey;
alter table public.facts add constraint facts_confirmed_by_fkey foreign key (confirmed_by) references auth.users(id) on delete set null;
alter table public.documents drop constraint if exists documents_created_by_fkey;
alter table public.documents add constraint documents_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;
alter table public.document_versions drop constraint if exists document_versions_created_by_fkey;
alter table public.document_versions add constraint document_versions_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;
alter table public.activities drop constraint if exists activities_actor_id_fkey;
alter table public.activities add constraint activities_actor_id_fkey foreign key (actor_id) references auth.users(id) on delete set null;
alter table public.ai_jobs drop constraint if exists ai_jobs_created_by_fkey;
alter table public.ai_jobs add constraint ai_jobs_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;
