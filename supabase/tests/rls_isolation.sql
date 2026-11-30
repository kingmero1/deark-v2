-- Cross-workspace isolation test. Run in a transaction against a dev project:
--   begin; \i supabase/tests/rls_isolation.sql; rollback;
-- Every row of the final result must say pass = true.

create temp table _r (check_name text, pass boolean) on commit drop;
grant all on _r to authenticated;

insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-4000-a000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a@test.local'),
  ('00000000-0000-4000-a000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b@test.local');

-- User A creates a workspace with data
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);
insert into public.workspaces (id, name, created_by) values ('10000000-0000-4000-a000-00000000000a', 'A Ltd', '00000000-0000-4000-a000-00000000000a');
insert into public.clients (workspace_id, name) values ('10000000-0000-4000-a000-00000000000a', 'Secret client of A');
insert into public.facts (workspace_id, kind, text, status) values ('10000000-0000-4000-a000-00000000000a', 'project', 'A private project fact', 'confirmed');
insert into public.documents (workspace_id, kind, title) values ('10000000-0000-4000-a000-00000000000a', 'quote', 'A quote');
insert into _r select 'owner sees own clients', (select count(*) from public.clients) = 1;
insert into _r select 'owner gets doc numbers', public.next_doc_number('10000000-0000-4000-a000-00000000000a', 'quote') = 'QT-0001';

-- User B, a different workspace
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);
insert into public.workspaces (id, name, created_by) values ('10000000-0000-4000-a000-00000000000b', 'B Ltd', '00000000-0000-4000-a000-00000000000b');
insert into _r select 'B cannot see A workspace', (select count(*) from public.workspaces where id = '10000000-0000-4000-a000-00000000000a') = 0;
insert into _r select 'B cannot see A clients', (select count(*) from public.clients) = 0;
insert into _r select 'B cannot see A facts', (select count(*) from public.facts) = 0;
insert into _r select 'B cannot see A documents', (select count(*) from public.documents) = 0;
insert into _r select 'B cannot see A members', (select count(*) from public.members where workspace_id = '10000000-0000-4000-a000-00000000000a') = 0;

do $$ begin
  begin
    insert into public.clients (workspace_id, name) values ('10000000-0000-4000-a000-00000000000a', 'Injected');
    insert into _r values ('B cannot insert into A', false);
  exception when others then insert into _r values ('B cannot insert into A', true);
  end;
  begin
    insert into public.members (workspace_id, user_id, role) values ('10000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b', 'owner');
    insert into _r values ('B cannot add itself to A', false);
  exception when others then insert into _r values ('B cannot add itself to A', true);
  end;
  begin
    perform public.next_doc_number('10000000-0000-4000-a000-00000000000a', 'quote');
    insert into _r values ('B cannot take A numbers', false);
  exception when others then insert into _r values ('B cannot take A numbers', true);
  end;
end $$;

update public.clients set name = 'hacked' where workspace_id = '10000000-0000-4000-a000-00000000000a';
update public.documents set title = 'hacked' where workspace_id = '10000000-0000-4000-a000-00000000000a';

reset role;
insert into _r select 'A data unchanged by B', (select count(*) from public.clients where name = 'hacked') = 0 and (select count(*) from public.documents where title = 'hacked') = 0;

select * from _r;
