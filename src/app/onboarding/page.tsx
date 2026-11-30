import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";

export const metadata = { title: "Set up your workspace" };

async function createWorkspace(form: FormData) {
  "use server";
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const id = crypto.randomUUID();
  const { error } = await supabase.from("workspaces").insert({
    id, name: String(form.get("name")).trim(), currency: String(form.get("currency") || "NGN"),
    vat_rate: Number(form.get("vat") || 7.5), created_by: auth.user.id,
  });
  if (error) throw new Error(error.message);
  (await cookies()).set("ws", id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/profile?welcome=1");
}

export default async function Onboarding() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <form action={createWorkspace} className="card flex flex-col gap-4 p-7">
          <h1 className="font-display text-2xl font-extrabold">Tell us about your business</h1>
          <p className="text-muted">This creates your workspace. Next, you&apos;ll add the facts the AI is allowed to use.</p>
          <label className="label">Business name<input name="name" className="input" placeholder="e.g. Okoro Solar Ltd" required maxLength={200} /></label>
          <div className="grid grid-cols-2 gap-4">
            <label className="label">Currency
              <select name="currency" className="input" defaultValue="NGN"><option value="NGN">NGN ₦</option><option value="USD">USD $</option></select>
            </label>
            <label className="label">VAT rate (%)<input name="vat" type="number" step="0.1" min="0" max="100" defaultValue="7.5" className="input" /></label>
          </div>
          <button className="btn-primary">Create workspace</button>
        </form>
      </div>
    </main>
  );
}
