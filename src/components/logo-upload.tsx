"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { uploadLogo, removeLogo, type LogoState } from "@/app/(app)/settings/logo-actions";
import { ConfirmSubmit } from "@/components/confirm-submit";

export function LogoUpload({ currentUrl, canEdit }: { currentUrl: string | null; canEdit: boolean }) {
  const [state, action, pending] = useActionState<LogoState, FormData>(uploadLogo, undefined);
  const [preview, setPreview] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const shown = state?.error && !pending ? currentUrl : preview ?? currentUrl;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  return (
    <section className="card flex flex-col gap-4 p-6" aria-labelledby="logo-h">
      <div>
        <h2 id="logo-h" className="section-title">Company logo</h2>
        <p className="hint mt-1">Shown at the top of your PDFs, Word files and client links. PNG, JPG, WebP or SVG, up to 1 MB. A wide logo on a transparent background looks best.</p>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        <div className="flex h-24 w-56 items-center justify-center rounded-xl border border-dashed border-[#c9d3e3] bg-[repeating-conic-gradient(#f3f5f9_0%_25%,#fff_0%_50%)] bg-[length:16px_16px] p-3">
          {shown
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={shown} alt="Company logo preview" className="max-h-full max-w-full object-contain" />
            : <span className="text-sm text-muted">No logo yet</span>}
        </div>
        {canEdit && (
          <div className="flex flex-col gap-2">
            <form ref={form} action={action} className="flex flex-wrap items-center gap-2">
              <label className="btn-secondary cursor-pointer">
                {shown ? "Replace logo" : "Choose logo"}
                <input type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only"
                  onChange={(e) => {
                    const f = e.currentTarget.files?.[0];
                    if (!f) return;
                    setPreview(URL.createObjectURL(f));
                    form.current?.requestSubmit();
                  }} />
              </label>
              {pending && <span className="text-sm text-muted" role="status">Uploading…</span>}
            </form>
            {currentUrl && !pending && (
              <form action={async () => { setPreview(null); await removeLogo(); }}>
                <ConfirmSubmit label="Remove logo" className="text-sm font-semibold text-bad hover:underline" question="Remove your logo from the workspace?" confirmLabel="Remove" />
              </form>
            )}
          </div>
        )}
      </div>
      {state?.error && <p className="text-sm font-semibold text-bad" role="alert">{state.error}</p>}
      {state?.ok && !pending && <p className="text-sm font-semibold text-money" role="status">Logo saved. New exports will use it.</p>}
    </section>
  );
}
