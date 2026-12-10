import { Sidebar } from "@/components/sidebar";
import { requireWorkspace, trialDaysLeft } from "@/lib/workspace";
import { creditStatus } from "@/lib/credits";
import { isAdmin } from "@/lib/billing/report";
import { AssistantPanel } from "@/components/assistant-panel";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, ws, workspaces, user } = await requireWorkspace();
  const credits = await creditStatus(supabase, ws);
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar workspace={ws} workspaces={workspaces} credits={{ used: credits.used, total: credits.total, plan: credits.plan.name, once: credits.plan.creditsPeriod === "once", trialDays: trialDaysLeft(ws) }}
        user={{ name: (user.user_metadata?.full_name as string | undefined) ?? null, email: user.email ?? "", admin: isAdmin(user.email) }} />
      <main className="min-w-0 flex-1 px-4 pb-24 pt-5 md:px-10 md:py-8 md:pb-24">{children}</main>
      <AssistantPanel />
    </div>
  );
}
