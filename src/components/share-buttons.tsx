"use client";
import { useState, useSyncExternalStore } from "react";

const noop = () => () => {};

type Props = { pdfUrl: string; fileName: string; title: string; link?: string | null };

/**
 * Share from a phone with the system share sheet (WhatsApp, Mail, Files…).
 * "Share link" opens the sheet at once. "Share PDF" first downloads the file, then asks for a
 * second tap — browsers only open the share sheet straight from a tap, not after a download.
 * Where the share sheet isn't available (most desktops) it copies the link or downloads the PDF.
 */
export function ShareButtons({ pdfUrl, fileName, title, link }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Read on the client only, so server and first client render match.
  const canShare = useSyncExternalStore(noop, () => typeof navigator.share === "function", () => false);

  const run = async (fn: () => Promise<void>) => {
    setNote(null);
    try { await fn(); } catch (e) {
      if ((e as Error)?.name === "AbortError") return; // closed the share sheet
      setNote("Couldn't open sharing on this device. Use Download PDF instead.");
    }
  };

  const shareLink = () => run(async () => {
    if (!link) return;
    // Inside the phone app: the native share sheet (WhatsApp, email…).
    const native = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins: { Share?: { share: (o: object) => Promise<unknown> } } } }).Capacitor;
    if (native?.isNativePlatform?.() && native.Plugins.Share) { await native.Plugins.Share.share({ title, text: title, url: link, dialogTitle: "Send to client" }); return; }
    if (canShare) { await navigator.share({ title, text: title, url: link }); return; }
    await navigator.clipboard.writeText(link);
    setNote("Client link copied.");
  });

  const preparePdf = () => run(async () => {
    setBusy(true);
    try {
      const res = await fetch(pdfUrl, { credentials: "same-origin" });
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok) { setNote((await res.text()).replace(/<[^>]+>/g, "").slice(0, 200) || "The PDF could not be made."); return; }
      if (!type.includes("application/pdf")) {
        setNote(link ? "PDF files aren't available on this server yet — share the client link instead; they can download the PDF from it." : "PDF files aren't available on this server yet. Use Download PDF and print to PDF.");
        return;
      }
      const f = new File([await res.blob()], `${fileName}.pdf`, { type: "application/pdf" });
      if (!canShare || !navigator.canShare?.({ files: [f] })) {
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(f), download: f.name });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
        setNote("This browser can't attach files to the share sheet, so the PDF was downloaded instead.");
        return;
      }
      setFile(f);
    } finally { setBusy(false); }
  });

  const sharePdf = () => run(async () => {
    if (!file) return;
    await navigator.share({ files: [file], title });
    setFile(null);
  });

  return (
    <div className="flex w-full flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {link && <button type="button" onClick={shareLink} className="btn-secondary btn-sm">{canShare ? "Share link" : "Copy client link"}</button>}
        {canShare && (file
          ? <button type="button" onClick={sharePdf} className="btn-primary btn-sm">Tap to share PDF</button>
          : <button type="button" onClick={preparePdf} disabled={busy} className="btn-secondary btn-sm">{busy ? "Preparing PDF…" : "Share PDF"}</button>)}
      </div>
      {note && <p role="status" className="text-sm text-muted">{note}</p>}
    </div>
  );
}
