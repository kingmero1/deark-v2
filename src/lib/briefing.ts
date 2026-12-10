import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { money } from "./format";

export type BriefItem = { tone: "urgent" | "money" | "info"; text: string; href: string; action: string };
export type Suggestion = { label: string; prompt?: string; href?: string };

const day = 86_400_000;
const daysUntil = (iso: string, now: number) => Math.ceil((Date.parse(iso) - now) / day);
const total = (t: unknown) => Number((t as { total?: number } | null)?.total ?? 0);

/** A short, personal briefing built from the workspace's own data. No AI call, so it's instant and free. */
export async function buildBriefing(db: SupabaseClient, ws: { id: string; currency: string; plan_source?: string; trial_ends_at?: string | null }) {
  const now = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const [tenders, waiting, invoices, deals, pending, research] = await Promise.all([
    db.from("tenders").select("document_id, closing_at, reference, documents(title, status)").eq("workspace_id", ws.id)
      .gte("closing_at", new Date(now).toISOString()).lte("closing_at", new Date(now + 21 * day).toISOString()).order("closing_at").limit(5),
    db.from("documents").select("id, title, kind, status, totals, updated_at, clients(name)").eq("workspace_id", ws.id)
      .in("kind", ["quote", "proposal"]).in("status", ["sent", "viewed"]).order("updated_at").limit(20),
    db.from("documents").select("id, title, status, totals, due_date, clients(name)").eq("workspace_id", ws.id).eq("kind", "invoice")
      .in("status", ["sent", "viewed", "overdue"]).lt("due_date", today).order("due_date").limit(20),
    db.from("deals").select("id, title, next_step, next_step_due, clients(name)").eq("workspace_id", ws.id)
      .not("stage", "in", "(won,lost)").lte("next_step_due", today).order("next_step_due").limit(5),
    db.from("facts").select("id", { count: "exact", head: true }).eq("workspace_id", ws.id).eq("status", "pending"),
    db.from("research_briefs").select("id, title").eq("workspace_id", ws.id).eq("status", "done").gte("refreshed_at", new Date(now - day).toISOString()).limit(3),
  ]);

  const items: BriefItem[] = [];
  const openReqs = new Map<string, number>();
  const tenderIds = (tenders.data ?? []).map((t) => t.document_id);
  if (tenderIds.length) {
    const { data: reqs } = await db.from("requirements").select("document_id").in("document_id", tenderIds).in("status", ["gap", "in_review"]);
    for (const r of reqs ?? []) openReqs.set(r.document_id, (openReqs.get(r.document_id) ?? 0) + 1);
  }
  for (const t of tenders.data ?? []) {
    const d = daysUntil(t.closing_at, now);
    const open = openReqs.get(t.document_id) ?? 0;
    const name = t.reference || (t.documents as unknown as { title: string } | null)?.title || "A tender";
    items.push({ tone: d <= 7 ? "urgent" : "info", text: `${name} closes in ${d} day${d === 1 ? "" : "s"}${open ? `; ${open} requirement${open === 1 ? "" : "s"} still open` : "; all requirements covered"}.`, href: `/documents/${t.document_id}`, action: "Open tender" });
  }

  const inv = invoices.data ?? [];
  if (inv.length) {
    const sum = inv.reduce((s, d) => s + total(d.totals), 0);
    const first = inv[0];
    const late = Math.max(1, -daysUntil(first.due_date!, now));
    items.push({ tone: "money", text: inv.length === 1
      ? `${first.title} for ${(first.clients as unknown as { name: string } | null)?.name ?? "a client"} is ${late} day${late === 1 ? "" : "s"} overdue (${money(total(first.totals), ws.currency)}).`
      : `${inv.length} invoices are overdue, ${money(sum, ws.currency)} in total.`,
      href: inv.length === 1 ? `/documents/${first.id}` : "/documents?view=follow-up", action: "Send a reminder" });
  }

  const viewed = (waiting.data ?? []).filter((d) => d.status === "viewed");
  const stale = (waiting.data ?? []).filter((d) => d.status === "sent" && now - Date.parse(d.updated_at) > 4 * day);
  if (viewed.length) {
    const v = viewed[viewed.length - 1];
    items.push({ tone: "money", text: viewed.length === 1
      ? `${(v.clients as unknown as { name: string } | null)?.name ?? "A client"} opened ${v.title} but hasn't replied. A follow-up now is well timed.`
      : `${viewed.length} quotes and proposals were opened but not answered yet.`,
      href: viewed.length === 1 ? `/documents/${v.id}` : "/documents?view=follow-up", action: "Follow up" });
  }
  if (stale.length) items.push({ tone: "info", text: `${stale.length} document${stale.length === 1 ? " was" : "s were"} sent over 4 days ago with no reply.`, href: "/documents?view=follow-up", action: "Review" });

  for (const d of deals.data ?? []) {
    items.push({ tone: "info", text: `${d.next_step ?? "Next step due"} — ${(d.clients as unknown as { name: string } | null)?.name ?? d.title}.`, href: "/pipeline", action: "Open pipeline" });
  }
  for (const r of research.data ?? []) items.push({ tone: "info", text: `Your research "${r.title}" is ready.`, href: `/research/${r.id}`, action: "Read" });
  if ((pending.count ?? 0) > 0) items.push({ tone: "info", text: `${pending.count} new business fact${pending.count === 1 ? "" : "s"} from your uploads need${pending.count === 1 ? "s" : ""} confirming before drafts can use ${pending.count === 1 ? "it" : "them"}.`, href: "/profile", action: "Confirm" });

  if (ws.plan_source === "trial" && ws.trial_ends_at) {
    const left = daysUntil(ws.trial_ends_at, now);
    if (left > 0 && left <= 7) {
      const { data: bill } = await db.rpc("billing_status", { ws: ws.id });
      const sub = (bill as { status: string; cancel_at_period_end: boolean; plan: string }[] | null)?.[0];
      const ends = `Your Enterprise trial ends in ${left} day${left === 1 ? "" : "s"}.`;
      if (sub?.status === "trialing" && !sub.cancel_at_period_end) {
        if (left <= 3) items.push({ tone: "info", text: `${ends} Your chosen plan starts then, on the card you added.`, href: "/settings/plan", action: "Manage" });
      } else {
        items.push({ tone: left <= 3 ? "urgent" : "info", text: `${ends} Choose a plan to keep every feature, or you'll move to the Free plan.`, href: "/settings/plan", action: "See plans" });
      }
    }
  }

  const order = { urgent: 0, money: 1, info: 2 } as const;
  items.sort((a, b) => order[a.tone] - order[b.tone]);

  // Suggestions under the ask box: from the user's own work first, then common starters.
  const suggestions: Suggestion[] = [];
  if (viewed.length + stale.length + inv.length) suggestions.push({ label: `Follow up on ${viewed.length + stale.length + inv.length} awaiting a reply`, href: "/documents?view=follow-up" });
  if (tenders.data?.[0]) suggestions.push({ label: `Check ${tenders.data[0].reference || "the next tender"} is ready`, href: `/documents/${tenders.data[0].document_id}` });
  suggestions.push(
    { label: "Prepare a business proposal", prompt: "Prepare a business proposal" },
    { label: "Analyse a tender", prompt: "Analyse a tender I've received" },
    { label: "Find new customers", prompt: "Find new customers for my business" },
    { label: "Research a client", prompt: "Research a client before I pitch to them" },
    { label: "Build a 5-year financial model", prompt: "Develop a five-year financial model" },
  );
  return { items: items.slice(0, 5), suggestions: suggestions.slice(0, 6) };
}
