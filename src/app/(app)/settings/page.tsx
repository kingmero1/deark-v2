import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/workspace";
import { deleteAccount, signOut } from "@/app/login/actions";
import { CountryFields } from "@/components/country-fields";
import { planById } from "@/lib/plans";
import { LogoUpload } from "@/components/logo-upload";
import { LetterheadUpload } from "@/components/letterhead-upload";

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
    address: String(form.get("address") || "").trim().slice(0, 300) || null, phone: String(form.get("phone") || "").trim().slice(0, 40) || null,
    email: String(form.get("email") || "").trim().slice(0, 200) || null, website: String(form.get("website") || "").trim().slice(0, 200) || null,
    brand_color: /^#[0-9a-f]{6}$/i.test(color) ? color : "#011D4D",
  }).eq("id", ws.id);
  revalidatePath("/", "layout");
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { supabase, ws, role, user } = await requireWorkspace();
  const logoUrl = ws.logo_path?.startsWith(`${ws.id}/`)
    ? (await supabase.storage.from("files").createSignedUrl(ws.logo_path, 3600)).data?.signedUrl ?? null
    : null;
  const signed = async (path: string | null) => path?.startsWith(`${ws.id}/`) ? (await supabase.storage.from("files").createSignedUrl(path, 3600)).data?.signedUrl ?? null : null;
  const [lhHeader, lhFooter] = await Promise.all([signed(ws.letterhead_path), signed(ws.letterhead_footer_path)]);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="page-title">Brand &amp; settings</h1>
      <LogoUpload currentUrl={logoUrl} canEdit={role === "owner"} />
      <LetterheadUpload headerUrl={lhHeader} footerUrl={lhFooter} canEdit={role === "owner"} />
      <form action={save} className="card flex flex-col gap-4 p-6">
        <label className="label">Business name<input name="name" defaultValue={ws.name} className="input" required disabled={role !== "owner"} /></label>
        <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2" disabled={role !== "owner"}>
          <legend className="mb-2 text-[15px] font-semibold">Contact details <span className="hint">Shown on your documents and used in “Next steps”</span></legend>
          <label className="label sm:col-span-2">Address<input name="address" defaultValue={ws.address ?? ""} maxLength={300} className="input" /></label>
          <label className="label">Phone<input name="phone" defaultValue={ws.phone ?? ""} maxLength={40} className="input" /></label>
          <label className="label">Email<input name="email" type="email" defaultValue={ws.email ?? ""} maxLength={200} className="input" /></label>
          <label className="label sm:col-span-2">Website<input name="website" defaultValue={ws.website ?? ""} maxLength={200} className="input" placeholder="www.example.com" /></label>
        </fieldset>
        <CountryFields country={ws.country} currency={ws.currency} taxLabel={ws.tax_label} taxRate={Number(ws.vat_rate)} disabled={role !== "owner"} />
        <p className="hint">Changing the currency affects new documents only.</p>
        <label className="label max-w-xs">Brand colour <span className="hint">Used in your PDF templates</span><input name="brand_color" type="color" defaultValue={ws.brand_color} className="input p-1" disabled={role !== "owner"} /></label>
        {role === "owner" && <button className="btn-primary self-start">Save settings</button>}
      </form>
      <a href="/settings/plan" className="card flex items-center justify-between p-6 hover:border-[#b3d1fb]">
        <span><strong>Plan</strong><span className="block text-sm text-muted">{planById(ws.plan).name} plan · compare plans and credits</span></span>
        <span className="font-semibold text-brand">Open →</span>
      </a>
      <a href="/settings/usage" className="card flex items-center justify-between p-6 hover:border-[#b3d1fb]">
        <span><strong>Usage &amp; costs</strong><span className="block text-sm text-muted">Credits used, tasks run and estimated costs this month</span></span>
        <span className="font-semibold text-brand">Open →</span>
      </a>
      <form action={signOut} className="card flex items-center justify-between p-6">
        <span>Signed in as <strong>{user.email}</strong></span>
        <button className="btn-secondary">Sign out</button>
      </form>
      <details id="delete-account" className="card p-6" open={error === "confirm-delete"}>
        <summary className="cursor-pointer font-semibold text-bad">Delete my account</summary>
        <form action={deleteAccount} className="mt-3 flex flex-col gap-3">
          <p className="text-[15px] text-muted">This permanently deletes your account{role === "owner" ? <>, and <strong>every workspace you own</strong> — its documents, clients, research and files. Any paid plan is cancelled first</> : null}. It can&apos;t be undone. Workspaces you were only invited to are not affected.</p>
          <label className="label max-w-xs">Type DELETE to confirm<input name="confirm" className="input" autoComplete="off" required /></label>
          {error === "confirm-delete" && <p role="alert" className="text-sm font-semibold text-bad">Type DELETE in capitals to confirm.</p>}
          <button className="btn self-start border border-[#f3b4b4] bg-bad-soft text-bad hover:bg-[#fbd5d5]">Delete my account permanently</button>
        </form>
      </details>
    </div>
  );
}
