# DEARK AI v2

Proposals, quotations and invoices, financial projections, business plans and pitch decks, and two-envelope bids and tenders — written by AI **only from facts the business has confirmed**, with a built-in CRM.

Stack: Next.js 16 (server, App Router) · Supabase (Postgres + RLS, Auth, Storage) · OpenAI via the Vercel AI SDK · Inngest (background jobs) · Gotenberg (PDF) · Resend (email) · Railway.

## How it works

| Area | Where |
| --- | --- |
| Business profile: upload documents → AI extracts facts → you confirm | `src/app/(app)/profile`, job `extract_facts` |
| Grounded drafting: fixed section plans, facts + brief + price list only, sources per paragraph, code-side verification | `src/lib/jobs/index.ts`, `src/lib/ai/*` |
| All money and projections are computed in code (never by the model) | `src/lib/calc/*` (tested) |
| Quotes, invoices, BOQ pricing | `src/components/lines-editor.tsx` |
| Tenders: requirement extraction → compliance matrix, technical/commercial envelopes, BOQ import/export, envelope guard | `src/app/(app)/documents/[id]/page.tsx` (TenderView) |
| CRM: clients, contacts, deals pipeline, activity timeline, client-view open/accept tracking | `src/app/(app)/pipeline`, `src/app/(app)/clients`, `src/app/d/[token]` |
| Export: HTML templates (Modern, Classic, Minimal, Bold) → PDF (Gotenberg) / Word / Excel | `src/lib/export/render.ts`, `src/app/documents/[id]/export` |
| Workspace isolation: RLS on every table | `supabase/migrations`, `supabase/tests/rls_isolation.sql` |

## Local setup

```bash
cp .env.example .env.local   # fill in SUPABASE_SECRET_KEY, OPENAI_API_KEY, RESEND_API_KEY
npm install
npm run dev                  # http://localhost:3000
npm test                     # calculation, grounding and export tests
```

Optional for PDFs locally: `docker run -p 3001:3000 gotenberg/gotenberg:8` and set `GOTENBERG_URL=http://localhost:3001`.
Without Gotenberg, "PDF" opens the browser print dialog instead.

## Deploy on Railway

Create one Railway project with three services:

1. **web** — from this GitHub repo (uses the `Dockerfile`).
   - Variables: everything in `.env.example`. Set `APP_URL` to the public URL, e.g. `https://app.deark.ai`.
   - Build arguments: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
2. **gotenberg** — Docker image `gotenberg/gotenberg:8`. Set web's `GOTENBERG_URL` to its private URL, e.g. `http://gotenberg.railway.internal:3000`.
3. **Inngest** — create an app at inngest.com, point it at `https://<APP_URL>/api/inngest`, then set `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` and `JOBS_MODE=inngest` on web.
   For a first test you can skip Inngest and keep `JOBS_MODE=inline` (jobs run inside the web process).

In Supabase (project `deark-v2-dev`):
- Authentication → URL configuration: set Site URL to `APP_URL` and add `APP_URL/auth/callback` to redirect URLs.
- Authentication → enable leaked-password protection.
- Project Settings → API keys: copy the **secret** key into `SUPABASE_SECRET_KEY` (server only — never in a `NEXT_PUBLIC_` variable).

In Resend: verify the sending domain used in `EMAIL_FROM`.

## Database

Migrations live in `supabase/migrations`. The isolation test (`supabase/tests/rls_isolation.sql`) runs inside a transaction and must return `pass = true` for every row.

## Auth emails

Branded templates are in `supabase/templates/`. In Supabase → Authentication → Email Templates, paste each one into the matching template:

| Template | File | Suggested subject |
| --- | --- | --- |
| Confirm signup | `confirm-signup.html` | Confirm your email for DEARK AI |
| Magic link | `magic-link.html` | Your DEARK AI sign-in link |
| Reset password | `reset-password.html` | Reset your DEARK AI password |
| Change email address | `change-email.html` | Confirm your new email |
| Invite user | `invite.html` | You're invited to DEARK AI |

To send them from your own domain (and avoid Supabase's low default sending limit), set Authentication → SMTP Settings to Resend:
host `smtp.resend.com`, port `465`, username `resend`, password = your Resend API key, sender = an address on your verified domain.

## Countries, currencies and tax

Each workspace picks a country at sign-up, which pre-fills its currency, tax name (VAT, GST, Sales tax…) and rate (`src/lib/countries.ts`). All three can be changed in Settings. Amounts are formatted with each currency's own symbol.

## Background jobs (Inngest)

Every AI job runs as **prepare → part 0…N → finish** (`src/lib/jobs/index.ts`).

**Recommended: `JOBS_MODE=queue`** (pg-boss on your own Supabase Postgres, no extra service or bill). Set `DATABASE_URL` to the Supabase *Session pooler* string (Connect → Session pooler, port 5432) and redeploy. Jobs are stored in the `pgboss` schema, survive restarts and deploys, and are retried twice before being marked failed. `JOBS_CONCURRENCY` sets how many run at once per server (default 3). At boot, jobs stuck for a long time are marked "interrupted" so users can retry.

With `JOBS_MODE=inline` the parts run one after another inside the web process — fine for testing, but a redeploy mid-job loses it. With `JOBS_MODE=inngest` each part is a durable step: retried on its own up to 3 times, never long enough to hit a time limit, and capped at 2 concurrent jobs per workspace.

To switch on:
1. Sign up at inngest.com → create an app → **Sync new app** with URL `https://<APP_URL>/api/inngest`.
2. Copy the **Event key** and **Signing key** into Railway as `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY`.
3. Set `JOBS_MODE=inngest` and redeploy. Runs appear in the Inngest dashboard.

## Error tracking (Sentry)

Off until a DSN is set. Create a Next.js project at sentry.io, then set `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN` (same value) in Railway and redeploy. Server errors, browser errors and failed AI jobs are reported; document text is not.

## Usage, costs and limits

**Settings → Usage & costs** shows AI tasks, credits and estimated spend this month. Limits (environment variables):
- `AI_JOBS_PER_USER_PER_10_MIN` (default 20)
- `AI_MAX_ACTIVE_JOBS_PER_WORKSPACE` (default 4)
- Monthly credits per workspace: `workspaces.monthly_ai_credits` (default 50)

## Plans and pricing

Plans live in `src/lib/plans.ts` (Free $0 · Plus $19 · Pro $49 · Enterprise $99; yearly = 10× monthly).
- **Credits:** Free gets 5 one-time credits; paid plans reset on the 1st of each month. One credit = one draft or one file read (tender packs: 2).
- **Features:** Free and Plus include proposals, quotes and invoices. Pro and Business add tenders, projections, business plans and pitch decks. Free exports carry a small "Made with DEARK AI" line.
- **Seats:** 1 / 1 / 3 / 10, enforced in the database.
- **Changing a plan:** only the server can change `plan` and `monthly_ai_credits` (a trigger blocks users). Until payments are live, change it with SQL, e.g.
  `update workspaces set plan = 'pro', monthly_ai_credits = 75 where id = '…';`
- **Trial:** each person's first workspace gets 7 days of Enterprise with 25 credits, no card (`plan_source = 'trial'`, `trial_ends_at`, set by the database). Adding a card during the trial makes it 30 days from sign-up with 150 credits and schedules the chosen plan on Paystack for the day it ends; a reminder email goes 3 days before. A second workspace by the same person starts on Free.
- **Payments** (`src/lib/billing/`): Paystack in USD. Paystack plans are created automatically from `src/lib/plans.ts`. Checkout → `/settings/plan/return` confirms at once; `/api/webhooks/paystack` (signed, de-duplicated) handles renewals, failed payments and cancellations. Switching plans refunds the unused part of the old one. Cancel keeps the plan to the end of the period, then Free; a failed renewal lapses after 7 days. Tables: `subscriptions` (server only), `payments` (owners can read their own), `billing_events`. Team report at `/admin/billing` (+ CSV) for `ADMIN_EMAILS`.
- **Upgrading by hand** (until payments are live): `update workspaces set plan = 'pro', monthly_ai_credits = 75, plan_source = 'paid', trial_ends_at = null where id = '…';`
- **Beta:** `BETA_ALL_ACCESS=true` opens every feature for everyone. Turn it off for the public launch.

## Drafting and research (Phase 1)

- **Outlines per job:** proposals and tender technical envelopes get an outline planned for the specific job (`src/lib/jobs/outline.ts`), saved as `content.outline`; plans and decks keep their standard structure.
- **Length:** Brief (1–2 pages, 1 credit), Standard (3–5 pages, 1 credit), Detailed (6–10 pages, 2 credits), stored as `brief.length`.
- **Two content rules** (`src/lib/ai/prompts.ts`): claims about the company must come from confirmed facts, the brief, the client's request, the price list or research; approach and expertise may draw on industry knowledge, without invented figures.
- **Client request:** proposals take the client's pasted RFQ, email or scope (`brief.clientRequest`).
- **Research engine** (`src/lib/jobs/research.ts`, `/research`): OpenAI web search, then a structured brief with numbered citations. 3 credits; Plus plan and above. Drafts can use up to 5 briefs (`brief.researchIds`), cited as R1…R5.

## Home screen

- **Ask box** (`src/components/ask-box.tsx`, `src/app/(app)/assistant-actions.ts`): the user types or speaks a request; a fast model picks the workflow (`src/lib/assistant.ts`) and shows a short plan with one Start button. Documents open a prefilled brief; research starts directly. If the model is unavailable, a keyword router takes over. Free to use, rate-limited per user.
- **Voice** (`/api/transcribe`): the browser records and converts to 16 kHz WAV; `TRANSCRIBE_PROVIDER` picks OpenAI (default) or Wispr Flow (`WISPR_API_KEY`). Up to 3 minutes per recording.
- **Daily briefing** (`src/lib/briefing.ts`): tenders closing within 21 days, overdue invoices, quotes opened but unanswered, sent documents with no reply, due pipeline steps, finished research and facts to confirm. Built from the database, no AI call.

## Document standards and quality checks (PDQS)

- **Standards** (`docs/standards/PDQS.md`, structured in `src/lib/standards/`): PDQS/001 business proposal, PDQS/010 tender technical proposal, PDQS/002 business plans (lean, standard, bankable, investor). Each lists mandatory and optional sections (some mandatory only from Standard length up), and the tables a section must contain (scope matrix, schedule, risk register, deliverables register, personnel plan, equipment schedule, RACI, inspection and test plan, SWOT, competitor benchmark, roadmap, use of funds, relevant experience).
- **Planning:** the outline planner must include every mandatory section; missing ones are added in the standard's position, and closing sections are kept last.
- **Tables** are structured data (`section.table`), editable in the editor and rendered in exports. "Relevant experience" rows must cite a confirmed fact; unsourced rows are dropped.
- **Tender exports** add a live technical compliance matrix from the extracted requirements.
- **Quality score** (`src/lib/quality/`, PDQS/014): automatic checks give a score, a readiness level (Incomplete → Premium quality) and issues to fix. Critical failures — a quotation total that doesn't match its lines, no line items or customer, an unanswered mandatory tender requirement, prices in a technical envelope — block sending unless the user confirms they've checked them.

## Addresses

Split setup (recommended): `MARKETING_HOST=deark.ai`, `APP_HOST=app.deark.ai`, `APP_URL=https://app.deark.ai`. deark.ai serves the landing page, pricing and legal pages; everything else redirects to app.deark.ai; www and the Railway address redirect too. Supabase Site URL: `https://app.deark.ai`. Leave these empty until the domains are active on Railway.
