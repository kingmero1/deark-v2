import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/workspace";
import { editorContext } from "@/lib/actions-common";
import { money } from "@/lib/format";
import { ConfirmSubmit } from "@/components/confirm-submit";

export const metadata = { title: "Products & prices" };

async function addItem(form: FormData) {
  "use server";
  const { supabase, ws } = await editorContext();
  await supabase.from("catalog_items").insert({
    workspace_id: ws.id, name: String(form.get("name")).trim(), description: String(form.get("description") || "") || null,
    unit: String(form.get("unit") || "each"), price: Number(form.get("price") || 0), currency: ws.currency, taxable: form.get("taxable") === "on",
  });
  revalidatePath("/catalog");
}
async function removeItem(id: string) {
  "use server";
  const { supabase, ws } = await editorContext();
  await supabase.from("catalog_items").update({ active: false }).eq("id", id).eq("workspace_id", ws.id);
  revalidatePath("/catalog");
}

export default async function CatalogPage() {
  const { supabase, ws } = await requireWorkspace();
  const { data: items } = await supabase.from("catalog_items").select("*").eq("workspace_id", ws.id).eq("active", true).order("name");
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header>
        <h1 className="page-title">Products &amp; prices</h1>
        <p className="mt-1 text-[17px] text-muted">Quotes and proposals take prices from this list, so prices are never guessed.</p>
      </header>
      <form action={addItem} className="card grid grid-cols-1 gap-3 p-5 md:grid-cols-[2fr_2fr_1fr_1fr_auto]">
        <label className="label">Name<input name="name" className="input" required placeholder="e.g. 10 kW hybrid inverter" /></label>
        <label className="label">Description <span className="hint">Optional</span><input name="description" className="input" /></label>
        <label className="label">Unit<input name="unit" className="input" defaultValue="each" /></label>
        <label className="label">Price ({ws.currency})<input name="price" type="number" min="0" step="0.01" className="input" required /></label>
        <div className="flex flex-col justify-end gap-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="taxable" defaultChecked className="h-5 w-5" />{ws.tax_label} applies</label>
          <button className="btn-primary">Add</button>
        </div>
      </form>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[600px] text-[15px]">
          <thead><tr className="bg-[#fafbfd] text-left text-[13px] text-muted"><th className="px-5 py-2.5 font-semibold">Item</th><th className="px-2 font-semibold">Unit</th><th className="px-2 text-right font-semibold">Price</th><th className="px-2 font-semibold">{ws.tax_label}</th><th className="px-5" /></tr></thead>
          <tbody>
            {(items ?? []).map((i) => (
              <tr key={i.id} className="border-t border-line-2">
                <td className="px-5 py-3"><div className="font-semibold">{i.name}</div>{i.description && <div className="text-[13px] text-muted">{i.description}</div>}</td>
                <td className="px-2">{i.unit}</td>
                <td className="px-2 text-right font-semibold tabular-nums">{money(i.price, i.currency)}</td>
                <td className="px-2">{i.taxable ? "Yes" : "No"}</td>
                <td className="px-5 text-right"><form action={removeItem.bind(null, i.id)}><ConfirmSubmit label="Remove" question="Remove this item?" confirmLabel="Remove" /></form></td>
              </tr>
            ))}
            {!items?.length && <tr><td colSpan={5} className="px-5 py-6 text-muted">No items yet. Add what you sell so quotes and proposals can use real prices.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
