"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { removeLetterhead, uploadLetterhead, type LogoState } from "@/app/(app)/settings/logo-actions";
import { ConfirmSubmit } from "@/components/confirm-submit";

function Slot({ part, label, hint, currentUrl, canEdit }: { part: "header" | "footer"; label: string; hint: string; currentUrl: string | null; canEdit: boolean }) {
  const [state, action, pending] = useActionState<LogoState, FormData>(uploadLetterhead, undefined);
  const [preview, setPreview] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const shown = state?.error && !pending ? currentUrl : preview ?? currentUrl;
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  return (
    <div className="flex flex-col gap-2">
      <div className="text-[15px] font-semibold">{label} <span className="hint font-normal">{hint}</span></div>
      <div className="flex min-h-20 items-center justify-center rounded-xl border border-dashed border-[#c9d3e3] bg-white p-2">
        {shown
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={shown} alt={`${label} preview`} className="max-h-32 w-full object-contain" />
          : <span className="text-sm text-muted">None</span>}
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <form ref={form} action={action}>
            <input type="hidden" name="part" value={part} />
            <label className="btn-secondary btn-sm cursor-pointer">
              {shown ? "Replace" : "Upload"}
              <input type="file" name="image" accept="image/png,image/jpeg,image/webp" className="sr-only"
                onChange={(e) => { const f = e.currentTarget.files?.[0]; if (!f) return; setPreview(URL.createObjectURL(f)); form.current?.requestSubmit(); }} />
            </label>
          </form>
          {pending && <span className="text-sm text-muted" role="status">Uploading…</span>}
          {currentUrl && !pending && (
            <form action={async () => { setPreview(null); await removeLetterhead(part); }}>
              <ConfirmSubmit label="Remove" className="text-sm font-semibold text-bad hover:underline" question={`Remove the ${label.toLowerCase()}?`} confirmLabel="Remove" />
            </form>
          )}
        </div>
      )}
      {state?.error && <p className="text-sm font-semibold text-bad" role="alert">{state.error}</p>}
      {state?.ok && !pending && <p className="text-sm font-semibold text-money" role="status">Saved. New exports will use it.</p>}
    </div>
  );
}

/** Upload the company's own letterhead (header strip and optional footer) for exported documents. */
export function LetterheadUpload({ headerUrl, footerUrl, canEdit }: { headerUrl: string | null; footerUrl: string | null; canEdit: boolean }) {
  return (
    <section className="card flex flex-col gap-4 p-6" aria-labelledby="lh-h">
      <div>
        <h2 id="lh-h" className="section-title">Letterhead</h2>
        <p className="hint mt-1">Have a printed letterhead? Upload it as an image and your documents use it instead of the standard header. Crop it to just the strip that runs across the top (and the bottom, if it has one). PNG, JPG or WebP, about 2000 pixels wide, up to 2 MB.</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Slot part="header" label="Header" hint="top of the first page" currentUrl={headerUrl} canEdit={canEdit} />
        <Slot part="footer" label="Footer" hint="optional, end of the document" currentUrl={footerUrl} canEdit={canEdit} />
      </div>
    </section>
  );
}
