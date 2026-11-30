"use server";
import { revalidatePath } from "next/cache";
import { editorContext } from "@/lib/actions-common";
import { startJob, CreditsExhausted } from "@/lib/jobs/dispatch";
import type { JobKind } from "@/lib/jobs";

/**
 * Called after the browser uploads a file to storage at "<workspace>/uploads/...".
 * Registers it and starts the matching job.
 */
export async function registerUpload(input: { path: string; name: string; mime: string; size: number; purpose: "facts" | "requirements" | "boq"; documentId?: string }) {
  const { supabase, ws, user } = await editorContext();
  if (!input.path.startsWith(`${ws.id}/`)) throw new Error("Invalid upload path");
  const { data: file, error } = await supabase.from("files").insert({
    workspace_id: ws.id, name: input.name.slice(0, 300), path: input.path, mime: input.mime, size_bytes: input.size, kind: "upload",
  }).select("id").single();
  if (error || !file) throw new Error(error?.message ?? "Could not save file");
  const kind: JobKind = input.purpose === "facts" ? "extract_facts" : input.purpose === "requirements" ? "extract_requirements" : "import_boq";
  try {
    const jobId = await startJob(kind, { workspaceId: ws.id, userId: user.id, fileId: file.id, documentId: input.documentId });
    return { ok: true as const, jobId };
  } catch (e) {
    if (e instanceof CreditsExhausted) return { ok: false as const, error: e.message };
    throw e;
  } finally {
    revalidatePath("/profile");
  }
}
