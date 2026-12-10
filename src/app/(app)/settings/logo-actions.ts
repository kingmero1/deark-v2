"use server";
import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/workspace";

const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };
const MAX_LOGO_BYTES = 1024 * 1024;

export type LogoState = { error?: string; ok?: boolean } | undefined;

/** Upload a company logo to "<workspace>/brand/" and point the workspace at it. Owner only. */
export async function uploadLogo(_: LogoState, form: FormData): Promise<LogoState> {
  const { supabase, ws, role } = await requireWorkspace();
  if (role !== "owner") return { error: "Only the workspace owner can change the logo." };
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image first." };
  const ext = TYPES[file.type];
  if (!ext) return { error: "Use a PNG, JPG, WebP or SVG image." };
  if (file.size > MAX_LOGO_BYTES) return { error: "That image is over 1 MB. Try a smaller version." };
  if (ext === "svg" && /<script|on\w+\s*=|javascript:/i.test(await file.text())) return { error: "That SVG contains scripts. Export a plain SVG or a PNG instead." };

  const path = `${ws.id}/brand/logo-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("files").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { error: "Upload failed. Please try again." };
  const old = ws.logo_path;
  await supabase.from("workspaces").update({ logo_path: path }).eq("id", ws.id);
  if (old && old.startsWith(`${ws.id}/brand/`)) await supabase.storage.from("files").remove([old]);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeLogo() {
  const { supabase, ws, role } = await requireWorkspace();
  if (role !== "owner" || !ws.logo_path) return;
  await supabase.from("workspaces").update({ logo_path: null }).eq("id", ws.id);
  if (ws.logo_path.startsWith(`${ws.id}/brand/`)) await supabase.storage.from("files").remove([ws.logo_path]);
  revalidatePath("/", "layout");
}

const LETTERHEAD_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_LETTERHEAD_BYTES = 2 * 1024 * 1024;

/** Upload a letterhead header or footer image. Owner only. */
export async function uploadLetterhead(_: LogoState, form: FormData): Promise<LogoState> {
  const { supabase, ws, role } = await requireWorkspace();
  if (role !== "owner") return { error: "Only the workspace owner can change the letterhead." };
  const part = form.get("part") === "footer" ? "footer" : "header";
  const file = form.get("image");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image first." };
  const ext = LETTERHEAD_TYPES[file.type];
  if (!ext) return { error: "Use a PNG, JPG or WebP image of your letterhead." };
  if (file.size > MAX_LETTERHEAD_BYTES) return { error: "That image is over 2 MB. Export it at about 2000 pixels wide." };
  const path = `${ws.id}/brand/letterhead-${part}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("files").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { error: "Upload failed. Please try again." };
  const column = part === "footer" ? "letterhead_footer_path" : "letterhead_path";
  const old = part === "footer" ? ws.letterhead_footer_path : ws.letterhead_path;
  await supabase.from("workspaces").update({ [column]: path }).eq("id", ws.id);
  if (old && old.startsWith(`${ws.id}/brand/`)) await supabase.storage.from("files").remove([old]);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeLetterhead(part: "header" | "footer") {
  const { supabase, ws, role } = await requireWorkspace();
  const old = part === "footer" ? ws.letterhead_footer_path : ws.letterhead_path;
  if (role !== "owner" || !old) return;
  await supabase.from("workspaces").update({ [part === "footer" ? "letterhead_footer_path" : "letterhead_path"]: null }).eq("id", ws.id);
  if (old.startsWith(`${ws.id}/brand/`)) await supabase.storage.from("files").remove([old]);
  revalidatePath("/", "layout");
}
