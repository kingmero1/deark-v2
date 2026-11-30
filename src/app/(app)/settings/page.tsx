import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/workspace";
import { signOut } from "@/app/login/actions";

export const metadata = { title: "Brand & settings" };

async function save(form: FormData) {
  "use server";
  const { supabase, ws, role } = await requireWorkspace();
  if (role !== "owner") throw new Error("Only the workspace owner can change settings.");
  const color = String(form.get("brand_color"));
  await supabase.from("workspaces").update({
    name: String(form.get("name")).trim(), vat_rate: Number(form.get("vat_rate")), currency: String(form.get("currency")),
    brand_color: /^#[0-9a-f]{6}$/i.test(color) ? color : "#0E3B5C",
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
        <div className="grid grid-cols-3 gap-4">
          <label className="label">Currency<select name="currency" defaultValue={ws.currency} className="input" disabled={role !== "owner"}><option>NGN</option><option>USD</option></select></label>
          <label className="label">VAT rate (%)<input name="vat_rate" type="number" step="0.1" defaultValue={ws.vat_rate} className="input" disabled={role !== "owner"} /></label>
          <label className="label">Brand colour<input name="brand_color" type="color" defaultValue={ws.brand_color} className="input p-1" disabled={role !== "owner"} /></label>
        </div>
        <p className="hint">The brand colour is used in your PDF templates.</p>
        {role === "owner" && <button className="btn-primary self-start">Save settings</button>}
      </form>
      <form action={signOut} className="card flex items-center justify-between p-6">
        <span>Signed in as <strong>{user.email}</strong></span>
        <button className="btn-secondary">Sign out</button>
      </form>
    </div>
  );
}
