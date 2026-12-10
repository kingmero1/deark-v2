import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Client used only to *send* sign-up and password-reset emails. It uses the implicit flow, so the link in
 * the email signs the person in from any browser or email app (the default code flow only works in the
 * browser that asked for the email). The tokens arrive in the link's #fragment and /auth/finish stores
 * them as the normal session cookies.
 */
export function emailLinkClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
