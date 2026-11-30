import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Service client for background jobs and the public client-view page.
 * Bypasses RLS — every query MUST filter by workspace_id explicitly.
 */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
