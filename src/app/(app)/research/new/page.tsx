import Link from "next/link";
import { requireWorkspace } from "@/lib/workspace";
import { effectivePlan } from "@/lib/plans";
import { ResearchForm } from "./research-form";

export const metadata = { title: "New research" };

export default async function NewResearchPage({ searchParams }: { searchParams: Promise<{ kind?: string; subject?: string; client?: string }> }) {
  const sp = await searchParams;
  const { supabase, ws } = await requireWorkspace();
  const allowed = effectivePlan(ws.plan, ws.monthly_ai_credits).research;
  const { data: clients } = await supabase.from("clients").select("id, name").eq("workspace_id", ws.id).order("name");
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header>
        <Link href="/research" className="text-sm font-semibold text-brand">← Research</Link>
        <h1 className="page-title mt-1">New research</h1>
        <p className="mt-1 text-[17px] text-muted">We search the web, read the sources and write a brief with a citation for every finding.</p>
      </header>
      {allowed ? <ResearchForm clients={clients ?? []} initial={{ kind: sp.kind, subject: sp.subject, clientId: sp.client }} /> : (
        <section className="card flex flex-col items-start gap-3 p-6">
          <h2 className="section-title">Research is on the Plus plan and above</h2>
          <p className="text-muted">Research clients, markets, competitors and tenders with a source for every finding, and use it in your proposals.</p>
          <Link href="/settings/plan?need=research" className="btn-primary">See plans</Link>
        </section>
      )}
    </div>
  );
}
