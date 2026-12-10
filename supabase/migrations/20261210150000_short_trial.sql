-- Apply once Paystack is live (PAYSTACK_SECRET_KEY set on Railway): before that, people couldn't add a card
-- to extend the trial.
-- 5. New workspaces: the no-card trial is 7 days with 25 credits. Adding a card extends it (server-side).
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
      new.monthly_ai_credits := 25;
      new.plan_source := 'trial';
      new.trial_ends_at := now() + interval '7 days';
    end if;
  else
    new.plan := old.plan;
    new.monthly_ai_credits := old.monthly_ai_credits;
    new.plan_source := old.plan_source;
    new.trial_ends_at := old.trial_ends_at;
  end if;
  return new;
end $$;
