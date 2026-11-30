import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";
import { CountryFields } from "@/components/country-fields";

export const metadata = { title: "Set up your workspace" };

async function createWorkspace(form: FormData) {
  "use server";
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const id = crypto.randomUUID();
  const { error } = await supabase.from("workspaces").insert({
    id, name: String(form.get("name")).trim(), country: String(form.get("country") || "XX").slice(0, 2),
    currency: /^[A-Z]{3}$/.test(String(form.get("currency"))) ? String(form.get("currency")) : "USD",
    tax_label: String(form.get("tax_label") || "Tax").slice(0, 30), vat_rate: Number(form.get("tax_rate") || 0), created_by: auth.user.id,
  });
  if (error) throw new Error(error.message);
  (await cookies()).set("ws", id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/profile?welcome=1");
}

export default async function Onboarding() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-lg">
        <div className="mb-8 flex justify-center"><Logo height={40} /></div>
        <form action={createWorkspace} className="card flex flex-col gap-4 p-7">
          <h1 className="font-display text-xl font-extrabold md:text-2xl">Tell us about your business</h1>
          <p className="text-muted">This creates your workspace. Next, you&apos;ll add the facts your documents are built from.</p>
          <label className="label">Business name<input name="name" className="input" placeholder="e.g. Brightline Engineering Ltd" required maxLength={200} /></label>
          <CountryFields />
          <button className="btn-primary">Create workspace</button>
        </form>
      </div>
    </main>
  );
}
