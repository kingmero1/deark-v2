-- Online billing through Paystack (USD), and the two-level trial:
--   no card  → 7 days of Enterprise with 25 credits
--   with card → 30 days of Enterprise with 150 credits, then the chosen plan starts automatically.
-- Only the server (service role) writes billing data. Members can read their own payments and status.

-- 1. Subscription state, one row per workspace. Holds Paystack codes, so members can't read it directly;
--    the app shows what's needed through the server.
create table if not exists public.subscriptions (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  plan text not null check (plan in ('plus','pro','enterprise')),
  interval text not null check (interval in ('monthly','annually')),
  status text not null check (status in ('trialing','active','past_due','cancelled')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  customer_code text,
  subscription_code text unique,
  email_token text,
  authorization_code text,
  card_brand text,
  card_last4 text,
  card_exp text,
  reminder_sent_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists subscriptions_customer_idx on public.subscriptions(customer_code);
alter table public.subscriptions enable row level security;
-- No policies: service role only.

-- 2. Every money movement, for receipts and reporting. Kept if a workspace is deleted.
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete set null,
  workspace_name text,
  reference text not null unique,
  kind text not null check (kind in ('subscription','card_check','refund')),
  plan text,
  interval text,
  amount_cents int not null,
  currency text not null default 'USD',
  status text not null check (status in ('success','failed','refunded','pending')),
  paystack_id text,
  note text,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists payments_ws_idx on public.payments(workspace_id, paid_at desc);
create index if not exists payments_paid_idx on public.payments(paid_at desc);
alter table public.payments enable row level security;
create policy payments_select on public.payments for select to authenticated using (workspace_id is not null and private.has_role(workspace_id, 'owner'));

-- 3. Webhook events already handled (Paystack can send the same event more than once).
create table if not exists public.billing_events (
  id text primary key,
  event text not null,
  received_at timestamptz not null default now()
);
alter table public.billing_events enable row level security;

-- 4. What the app shows about billing, without the Paystack codes. Members of the workspace only.
create or replace function public.billing_status(ws uuid)
returns table (plan text, "interval" text, status text, current_period_end timestamptz, cancel_at_period_end boolean, card_brand text, card_last4 text, has_card boolean)
language sql stable security definer set search_path = '' as $$
  select s.plan, s.interval, s.status, s.current_period_end, s.cancel_at_period_end, s.card_brand, s.card_last4, (s.authorization_code is not null)
  from public.subscriptions s
  where s.workspace_id = ws and private.has_role(ws, 'viewer')
$$;
revoke all on function public.billing_status(uuid) from public, anon;
grant execute on function public.billing_status(uuid) to authenticated;
