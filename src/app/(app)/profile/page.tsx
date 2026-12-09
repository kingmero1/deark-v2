import { requireWorkspace } from "@/lib/workspace";
import { Uploader } from "@/components/uploader";
import { addFact, confirmAllFromFile, rejectAllFromFile, setFactStatus, updateFact } from "./actions";
import { FactsManager } from "@/components/facts-manager";

export const metadata = { title: "Business profile" };

const KIND_LABEL: Record<string, string> = {
  company: "Company", offering: "What you sell", project: "Past project", client: "Client", certification: "Certification",
  team: "Team", term: "Terms & tax", other: "Other",
};
const GROUPS = ["company", "offering", "project", "client", "certification", "team", "term", "other"];

function KindSelect({ value }: { value?: string }) {
  return (
    <select name="kind" defaultValue={value ?? "project"} className="input h-11 w-auto" aria-label="Fact type">
      {GROUPS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
    </select>
  );
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const { supabase, ws } = await requireWorkspace();
  const [{ data: pending }, { data: confirmed }, { data: files }] = await Promise.all([
    supabase.from("facts").select("id, kind, text, source_page, source_file_id").eq("workspace_id", ws.id).eq("status", "pending").order("created_at").limit(200),
    supabase.from("facts").select("id, kind, text, source_file_id").eq("workspace_id", ws.id).eq("status", "confirmed").order("created_at", { ascending: false }).limit(1000),
    supabase.from("files").select("id, name").eq("workspace_id", ws.id),
  ]);
  const fileName = new Map((files ?? []).map((f) => [f.id, f.name]));
  const pendingByFile = new Map<string, NonNullable<typeof pending>>();
  for (const f of pending ?? []) {
    const k = f.source_file_id ?? "manual";
    pendingByFile.set(k, [...(pendingByFile.get(k) ?? []), f]);
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header>
        {welcome && <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-brand">Step 2 · Add your business facts</p>}
        <h1 className="page-title">Business profile</h1>
        <p className="mt-1 max-w-2xl text-[17px] leading-relaxed text-muted">
          Drafts only use facts you confirm here — it never invents clients, numbers or credentials. Anything missing shows in drafts as a yellow <span className="needs-info">[needs info]</span> tag.
        </p>
      </header>

      <Uploader workspaceId={ws.id} purpose="facts" title="Import from your documents"
        body="Upload a company profile, past proposals, invoices or CVs (PDF, Word). We pull out the facts for you to check." />

      {[...pendingByFile.entries()].map(([fileId, facts]) => (
        <section key={fileId} className="card overflow-hidden" aria-label="Facts to review">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-2 px-5 py-4">
            <h2 className="font-display text-lg font-bold">Found in “{fileName.get(fileId) ?? "upload"}” · {facts.length} to review</h2>
            {fileId !== "manual" && (
              <div className="flex gap-2">
                <form action={rejectAllFromFile.bind(null, fileId)}><button className="btn-secondary btn-sm">Reject all</button></form>
                <form action={confirmAllFromFile.bind(null, fileId)}><button className="btn-soft btn-sm">Confirm all</button></form>
              </div>
            )}
          </div>
          {facts.map((f) => (
            <form key={f.id} action={updateFact.bind(null, f.id)} className="flex flex-wrap items-start gap-3 border-b border-line-2 px-5 py-4 last:border-0">
              <KindSelect value={f.kind} />
              <div className="min-w-[280px] flex-1">
                <textarea name="text" defaultValue={f.text} rows={2} className="textarea" aria-label="Fact" />
                {f.source_page && <div className="mt-1 text-[13px] text-muted">Source: page {f.source_page}</div>}
              </div>
              <div className="flex gap-2">
                <button formAction={setFactStatus.bind(null, f.id, "rejected")} className="btn-secondary btn-sm">Reject</button>
                <button className="btn btn-sm bg-money-soft text-money-ink hover:bg-[#cdeee0]">Confirm</button>
              </div>
            </form>
          ))}
        </section>
      ))}

      <section className="card flex flex-col gap-4 p-5" aria-labelledby="add-h">
        <h2 id="add-h" className="font-display text-lg font-bold">Add a fact by hand</h2>
        <form action={addFact} className="flex flex-wrap items-start gap-3">
          <KindSelect />
          <textarea name="text" rows={2} className="textarea min-w-[280px] flex-1" placeholder="e.g. Installed a 40 kWp hybrid solar system for a 60-bed hotel in 2024" required minLength={3} />
          <button className="btn-primary">Add</button>
        </form>
      </section>

      <FactsManager facts={(confirmed ?? []).map((f) => ({ id: f.id, kind: f.kind, text: f.text, file: f.source_file_id ? fileName.get(f.source_file_id) ?? "an upload" : null }))} />
    </div>
  );
}
