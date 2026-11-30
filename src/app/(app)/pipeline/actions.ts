"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { editorContext } from "@/lib/actions-common";

const STAGES = ["lead", "qualified", "proposal", "negotiation", "won", "lost"];
const PROB: Record<string, number> = { lead: 10, qualified: 25, proposal: 40, negotiation: 60, won: 100, lost: 0 };

export async function createClientRecord(form: FormData) {
  const { supabase, ws } = await editorContext();
  const { data, error } = await supabase.from("clients").insert({
    workspace_id: ws.id, name: String(form.get("name")).trim(), industry: String(form.get("industry") || "") || null,
    email: String(form.get("email") || "") || null, phone: String(form.get("phone") || "") || null, address: String(form.get("address") || "") || null,
  }).select("id").single();
  if (error) throw new Error(error.message);
  redirect(`/clients/${data.id}`);
}

export async function createDeal(form: FormData) {
  const { supabase, ws } = await editorContext();
  const stage = STAGES.includes(String(form.get("stage"))) ? String(form.get("stage")) : "lead";
  await supabase.from("deals").insert({
    workspace_id: ws.id, title: String(form.get("title")).trim(), client_id: String(form.get("client_id") || "") || null,
    value: Number(form.get("value") || 0), currency: ws.currency, stage, probability: PROB[stage],
    kind: form.get("kind") === "tender" ? "tender" : "direct", next_step: String(form.get("next_step") || "") || null,
  });
  revalidatePath("/pipeline");
}

export async function moveDeal(id: string, form: FormData) {
  const { supabase, ws } = await editorContext();
  const stage = String(form.get("stage"));
  if (!STAGES.includes(stage)) return;
  const { data: deal } = await supabase.from("deals").update({ stage, probability: PROB[stage] }).eq("id", id).eq("workspace_id", ws.id).select("client_id, title").single();
  if (deal?.client_id) {
    await supabase.from("activities").insert({ workspace_id: ws.id, client_id: deal.client_id, deal_id: id, kind: "stage", summary: `Deal “${deal.title}” moved to ${stage}` });
  }
  revalidatePath("/pipeline");
}

export async function addContact(clientId: string, form: FormData) {
  const { supabase, ws } = await editorContext();
  await supabase.from("contacts").insert({
    workspace_id: ws.id, client_id: clientId, name: String(form.get("name")).trim(), role: String(form.get("role") || "") || null,
    email: String(form.get("email") || "") || null, phone: String(form.get("phone") || "") || null, is_decision_maker: form.get("dm") === "on",
  });
  revalidatePath(`/clients/${clientId}`);
}

export async function logActivity(clientId: string, form: FormData) {
  const { supabase, ws } = await editorContext();
  const summary = String(form.get("summary") ?? "").trim();
  if (!summary) return;
  await supabase.from("activities").insert({ workspace_id: ws.id, client_id: clientId, kind: String(form.get("kind") || "note"), summary });
  revalidatePath(`/clients/${clientId}`);
}

export async function updateClient(clientId: string, form: FormData) {
  const { supabase, ws } = await editorContext();
  await supabase.from("clients").update({
    name: String(form.get("name")).trim(), industry: String(form.get("industry") || "") || null, address: String(form.get("address") || "") || null,
    tin: String(form.get("tin") || "") || null, email: String(form.get("email") || "") || null, phone: String(form.get("phone") || "") || null,
  }).eq("id", clientId).eq("workspace_id", ws.id);
  revalidatePath(`/clients/${clientId}`);
}
