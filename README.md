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
