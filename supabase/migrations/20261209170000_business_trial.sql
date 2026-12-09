-- Public launch: every new workspace gets a 30-day trial of the Business plan.
-- When the trial ends the app moves the workspace to Free (see src/lib/workspace.ts),
-- unless it has been upgraded (plan_source = 'paid' or 'manual').
alter table public.workspaces
  add column if not exists trial_ends_at timestamptz,
  add column if not exists plan_source text not null default 'manual' check (plan_source in ('trial', 'paid', 'manual'));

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
      new.plan := 'business';
      new.monthly_ai_credits := private.plan_credits('business');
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
