import { requireWorkspace } from "@/lib/workspace";
import { NewDocumentForm } from "./new-form";
import { effectivePlan } from "@/lib/plans";

export const metadata = { title: "New document" };

export default async function NewDocumentPage({ searchParams }: { searchParams: Promise<{ kind?: string; client?: string }> }) {
  const { kind, client } = await searchParams;
  const { supabase, ws } = await requireWorkspace();
  const [{ data: clients }, { data: catalog }, { data: projections }, { count: facts }] = await Promise.all([
    supabase.from("clients").select("id, name").eq("workspace_id", ws.id).order("name"),
    supabase.from("catalog_items").select("id, name, price, unit").eq("workspace_id", ws.id).eq("active", true).order("name"),
    supabase.from("documents").select("id, title").eq("workspace_id", ws.id).eq("kind", "projection").order("updated_at", { ascending: false }),
    supabase.from("facts").select("id", { count: "exact", head: true }).eq("workspace_id", ws.id).eq("status", "confirmed"),
  ]);
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header>
        <h1 className="page-title">New document</h1>
        <p className="mt-1 text-[17px] text-muted">Pick a type and answer a few questions. Drafts are built from your {facts ?? 0} confirmed business facts.</p>
      </header>
      <NewDocumentForm initialKind={kind ?? "proposal"} clientId={client} clients={clients ?? []} catalog={(catalog ?? []).map((c) => ({ ...c, price: Number(c.price) }))} projections={projections ?? []} currency={ws.currency} factCount={facts ?? 0} allowedKinds={effectivePlan(ws.plan, ws.monthly_ai_credits).kinds} />
    </div>
  );
}
