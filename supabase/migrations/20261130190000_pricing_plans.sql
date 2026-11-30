-- Pricing plans: Free / Plus / Pro / Business (see src/lib/plans.ts).

-- 1. New plan names. Existing workspaces were created during testing: move them to Business.
alter table public.workspaces drop constraint if exists workspaces_plan_check;
update public.workspaces set plan = 'business', monthly_ai_credits = 150;
alter table public.workspaces add constraint workspaces_plan_check check (plan in ('free','plus','pro','business'));
alter table public.workspaces alter column monthly_ai_credits set default 5;

-- 2. Allowances per plan (keep in sync with src/lib/plans.ts).
create or replace function private.plan_seats(p text) returns int language sql immutable set search_path = '' as $$
  select case p when 'pro' then 3 when 'business' then 10 else 1 end
$$;
create or replace function private.plan_credits(p text) returns int language sql immutable set search_path = '' as $$
  select case p when 'plus' then 25 when 'pro' then 75 when 'business' then 150 else 5 end
$$;

-- 3. Only the server (service role) can change plan or credits. Users get Free on signup,
--    and owners can't upgrade themselves through the API.
create or replace function private.guard_billing() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    new.plan := 'free';
    new.monthly_ai_credits := private.plan_credits('free');
  else
    new.plan := old.plan;
    new.monthly_ai_credits := old.monthly_ai_credits;
  end if;
  return new;
end $$;
drop trigger if exists workspaces_guard_billing on public.workspaces;
create trigger workspaces_guard_billing before insert or update on public.workspaces
  for each row execute function private.guard_billing();

-- 4. Seat limits per plan.
create or replace function private.check_seats() returns trigger language plpgsql security definer set search_path = '' as $$
declare used int; allowed int;
begin
  select count(*) into used from public.members where workspace_id = new.workspace_id;
  select private.plan_seats(plan) into allowed from public.workspaces where id = new.workspace_id;
  if used >= coalesce(allowed, 1) then
    raise exception 'This plan includes % user(s). Upgrade to add more.', coalesce(allowed, 1) using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function private.check_seats() from public;
drop trigger if exists members_check_seats on public.members;
create trigger members_check_seats before insert on public.members
  for each row execute function private.check_seats();

-- 5. Usage is written only by the server; users can read it but not reset it.
drop policy if exists usage_insert on public.usage;
drop policy if exists usage_update on public.usage;
drop policy if exists usage_delete on public.usage;
