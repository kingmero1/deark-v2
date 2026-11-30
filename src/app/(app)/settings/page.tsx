import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/workspace";
import { signOut } from "@/app/login/actions";
import { CountryFields } from "@/components/country-fields";

export const metadata = { title: "Brand & settings" };

async function save(form: FormData) {
  "use server";
  const { supabase, ws, role } = await requireWorkspace();
  if (role !== "owner") throw new Error("Only the workspace owner can change settings.");
  const color = String(form.get("brand_color"));
  const currency = String(form.get("currency"));
  await supabase.from("workspaces").update({
    name: String(form.get("name")).trim(), vat_rate: Number(form.get("tax_rate") || 0), country: String(form.get("country") || "XX").slice(0, 2),
    tax_label: String(form.get("tax_label") || "Tax").slice(0, 30), ...(/^[A-Z]{3}$/.test(currency) ? { currency } : {}),
    brand_color: /^#[0-9a-f]{6}$/i.test(color) ? color : "#011D4D",
  }).eq("id", ws.id);
  revalidatePath("/", "layout");
}

export default async function SettingsPage() {
  const { ws, role, user } = await requireWorkspace();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="page-title">Brand &amp; settings</h1>
      <form action={save} className="card flex flex-col gap-4 p-6">
        <label className="label">Business name<input name="name" defaultValue={ws.name} className="input" required disabled={role !== "owner"} /></label>
        <CountryFields country={ws.country} currency={ws.currency} taxLabel={ws.tax_label} taxRate={Number(ws.vat_rate)} disabled={role !== "owner"} />
        <p className="hint">Changing the currency affects new documents only.</p>
        <label className="label max-w-xs">Brand colour <span className="hint">Used in your PDF templates</span><input name="brand_color" type="color" defaultValue={ws.brand_color} className="input p-1" disabled={role !== "owner"} /></label>
        {role === "owner" && <button className="btn-primary self-start">Save settings</button>}
      </form>
      <a href="/settings/usage" className="card flex items-center justify-between p-6 hover:border-[#b3d1fb]">
        <span><strong>Usage &amp; costs</strong><span className="block text-sm text-muted">AI credits, tasks run and estimated AI spend this month</span></span>
        <span className="font-semibold text-brand">Open →</span>
      </a>
      <form action={signOut} className="card flex items-center justify-between p-6">
        <span>Signed in as <strong>{user.email}</strong></span>
        <button className="btn-secondary">Sign out</button>
      </form>
    </div>
  );
}
