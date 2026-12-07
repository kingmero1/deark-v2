"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { editorContext } from "@/lib/actions-common";
import { startJob, JobRefused } from "@/lib/jobs/dispatch";
import { effectivePlan } from "@/lib/plans";
import { RESEARCH_KINDS, type ResearchKind } from "@/lib/research-kinds";

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

export async function createResearch(form: FormData) {
  const { supabase, ws, user } = await editorContext();
  if (!effectivePlan(ws.plan, ws.monthly_ai_credits).research) redirect("/settings/plan?need=research");
  const kind = str(form.get("kind")) as ResearchKind;
  if (!(kind in RESEARCH_KINDS)) throw new Error("Unknown research type");
  const subject = str(form.get("subject")).slice(0, 300);
  if (subject.length < 3) throw new Error("Say what to research.");
  const clientId = str(form.get("client_id")) || null;
  const title = kind === "custom" ? subject.slice(0, 120) : `${RESEARCH_KINDS[kind].label}: ${subject}`.slice(0, 160);

  const { data: r, error } = await supabase.from("research_briefs").insert({
    workspace_id: ws.id, kind, title, subject, focus: str(form.get("focus")).slice(0, 600) || null,
    region: str(form.get("region")).slice(0, 120) || null, client_id: clientId, created_by: user.id,
  }).select("id").single();
  if (error || !r) throw new Error(error?.message ?? "Could not start research");

  let notice = "";
  try {
    await startJob("research", { workspaceId: ws.id, userId: user.id, researchId: r.id });
  } catch (e) {
    await supabase.from("research_briefs").update({ status: "failed", error: e instanceof Error ? e.message : "Could not start" }).eq("id", r.id);
    if (!(e instanceof JobRefused)) throw e;
    notice = `?notice=${encodeURIComponent(e.message)}`;
  }
  if (clientId) await supabase.from("activities").insert({ workspace_id: ws.id, client_id: clientId, kind: "note", summary: `Research started: ${title}` });
  redirect(`/research/${r.id}${notice}`);
}

export async function refreshResearch(id: string) {
  const { supabase, ws, user } = await editorContext();
  await supabase.from("research_briefs").update({ status: "queued", error: null }).eq("id", id).eq("workspace_id", ws.id);
  try {
    await startJob("research", { workspaceId: ws.id, userId: user.id, researchId: id });
  } catch (e) {
    await supabase.from("research_briefs").update({ status: "done" }).eq("id", id).eq("workspace_id", ws.id).not("refreshed_at", "is", null);
    await supabase.from("research_briefs").update({ status: "failed" }).eq("id", id).eq("workspace_id", ws.id).is("refreshed_at", null);
    if (!(e instanceof JobRefused)) throw e;
    redirect(`/research/${id}?notice=${encodeURIComponent(e.message)}`);
  }
  revalidatePath(`/research/${id}`);
}

export async function deleteResearch(id: string) {
  const { supabase, ws } = await editorContext();
  await supabase.from("research_briefs").delete().eq("id", id).eq("workspace_id", ws.id);
  redirect("/research");
}
