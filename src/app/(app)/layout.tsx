import { Sidebar } from "@/components/sidebar";
import { requireWorkspace } from "@/lib/workspace";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, ws, workspaces, user } = await requireWorkspace();
  const month = new Date().toISOString().slice(0, 8) + "01";
  const { data: use } = await supabase.from("usage").select("ai_credits_used").eq("workspace_id", ws.id).eq("month", month).maybeSingle();
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar workspace={ws} workspaces={workspaces} credits={{ used: use?.ai_credits_used ?? 0, total: ws.monthly_ai_credits, plan: ws.plan }}
        user={{ name: (user.user_metadata?.full_name as string | undefined) ?? null, email: user.email ?? "" }} />
      <main className="min-w-0 flex-1 px-4 py-5 md:px-10 md:py-8">{children}</main>
    </div>
  );
}
