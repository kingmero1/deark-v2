import { Sidebar } from "@/components/sidebar";
import { requireWorkspace } from "@/lib/workspace";
import { creditStatus } from "@/lib/credits";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, ws, workspaces, user } = await requireWorkspace();
  const credits = await creditStatus(supabase, ws);
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar workspace={ws} workspaces={workspaces} credits={{ used: credits.used, total: credits.total, plan: credits.plan.name, once: credits.plan.creditsPeriod === "once" }}
        user={{ name: (user.user_metadata?.full_name as string | undefined) ?? null, email: user.email ?? "" }} />
      <main className="min-w-0 flex-1 px-4 py-5 md:px-10 md:py-8">{children}</main>
    </div>
  );
}
