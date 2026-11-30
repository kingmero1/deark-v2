"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { editorContext } from "@/lib/actions-common";
import { embedPendingFacts } from "@/lib/jobs";

const KINDS = ["company", "offering", "project", "client", "certification", "team", "term", "other"] as const;

function refreshEmbeddings(workspaceId: string) {
  after(() => embedPendingFacts(workspaceId).catch((e) => console.error("[embed]", e)));
}

export async function setFactStatus(id: string, status: "confirmed" | "rejected") {
  const { supabase, ws, user } = await editorContext();
  await supabase.from("facts").update({
    status, confirmed_by: status === "confirmed" ? user.id : null, confirmed_at: status === "confirmed" ? new Date().toISOString() : null,
  }).eq("id", id).eq("workspace_id", ws.id);
  if (status === "confirmed") refreshEmbeddings(ws.id);
  revalidatePath("/profile");
}

export async function confirmAllFromFile(fileId: string) {
  const { supabase, ws, user } = await editorContext();
  await supabase.from("facts").update({ status: "confirmed", confirmed_by: user.id, confirmed_at: new Date().toISOString() })
    .eq("workspace_id", ws.id).eq("source_file_id", fileId).eq("status", "pending");
  refreshEmbeddings(ws.id);
  revalidatePath("/profile");
}

export async function updateFact(id: string, form: FormData) {
  const { supabase, ws, user } = await editorContext();
  const text = String(form.get("text") ?? "").trim();
  const kind = String(form.get("kind"));
  if (text.length < 3 || !KINDS.includes(kind as (typeof KINDS)[number])) return;
  await supabase.from("facts").update({ text, kind, status: "confirmed", confirmed_by: user.id, confirmed_at: new Date().toISOString(), embedding: null })
    .eq("id", id).eq("workspace_id", ws.id);
  refreshEmbeddings(ws.id);
  revalidatePath("/profile");
}

export async function addFact(form: FormData) {
  const { supabase, ws, user } = await editorContext();
  const text = String(form.get("text") ?? "").trim();
  const kind = String(form.get("kind"));
  if (text.length < 3 || !KINDS.includes(kind as (typeof KINDS)[number])) return;
  await supabase.from("facts").insert({ workspace_id: ws.id, kind, text, status: "confirmed", confirmed_by: user.id, confirmed_at: new Date().toISOString() });
  refreshEmbeddings(ws.id);
  revalidatePath("/profile");
}

export async function deleteFact(id: string) {
  const { supabase, ws } = await editorContext();
  await supabase.from("facts").delete().eq("id", id).eq("workspace_id", ws.id);
  revalidatePath("/profile");
}
