-- The $99 plan is called Enterprise (previously "Business"). Same allowance: 150 credits, 10 users.
alter table public.workspaces drop constraint if exists workspaces_plan_check;
update public.workspaces set plan = 'enterprise' where plan = 'business';
alter table public.workspaces add constraint workspaces_plan_check check (plan in ('free','plus','pro','enterprise'));

create or replace function private.plan_seats(p text) returns int language sql immutable set search_path = '' as $$
  select case p when 'pro' then 3 when 'enterprise' then 10 else 1 end
$$;
create or replace function private.plan_credits(p text) returns int language sql immutable set search_path = '' as $$
  select case p when 'plus' then 25 when 'pro' then 75 when 'enterprise' then 150 else 5 end
$$;

create or replace function private.guard_billing() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    -- One trial per person: only their first workspace gets it.
    if exists (select 1 from public.workspaces w where w.created_by = (select auth.uid())) then
      new.plan := 'free';
      new.monthly_ai_credits := private.plan_credits('free');
      new.plan_source := 'manual';
      new.trial_ends_at := null;
    else
      new.plan := 'enterprise';
      new.monthly_ai_credits := private.plan_credits('enterprise');
      new.plan_source := 'trial';
      new.trial_ends_at := now() + interval '30 days';
    end if;
  else
    new.plan := old.plan;
    new.monthly_ai_credits := old.monthly_ai_credits;
    new.plan_source := old.plan_source;
    new.trial_ends_at := old.trial_ends_at;
  end if;
  return new;
end $$;
