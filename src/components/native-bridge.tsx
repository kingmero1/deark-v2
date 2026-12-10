"use client";
import { useEffect } from "react";

/**
 * Inside the DEARK AI phone app (Capacitor), the native shell injects `window.Capacitor`. This component
 * wires the web app to the phone: downloads go to the share sheet, the Android back button works,
 * app.deark.ai links open in place, other sites open in the browser, and the phone registers for
 * "your draft is ready" notifications. In a normal browser it does nothing.
 */
type Plugin = Record<string, (...a: unknown[]) => Promise<unknown>> & { addListener?: (e: string, cb: (x: never) => void) => unknown };
type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string; Plugins: Record<string, Plugin | undefined> };

const TOKEN_KEY = "deark-push-token";
const ASKED_KEY = "deark-push-asked";

function cap(): Cap | null {
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor;
  return c?.isNativePlatform?.() ? c : null;
}

async function saveAndShare(c: Cap, href: string) {
  const { Filesystem, Share } = c.Plugins;
  const res = await fetch(href, { credentials: "include" });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const type = res.headers.get("content-type") ?? "";
  // Pages (HTML previews, or PDF fallback to print) open in the app instead.
  if (type.startsWith("text/html")) { location.href = href; return; }
  const name = /filename="?([^";]+)"?/i.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "document";
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const written = (await Filesystem!.writeFile({ path: name, data: btoa(bin), directory: "CACHE" })) as { uri: string };
  await Share!.share({ title: name, url: written.uri, dialogTitle: "Save or send" });
}

export function NativeBridge() {
  useEffect(() => {
    const c = cap();
    if (!c) return;
    document.documentElement.classList.add("native-app");
    const { App, Browser, PushNotifications } = c.Plugins;

    // Links: downloads → share sheet; same-site new tabs → stay in the app; other sites → browser.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a || !a.href || e.defaultPrevented) return;
      const url = new URL(a.href, location.href);
      const same = url.origin === location.origin;
      const isFile = same && (/\/export(\?|$)/.test(url.pathname + url.search) || a.hasAttribute("download"));
      if (isFile && !/format=html/.test(url.search)) {
        e.preventDefault();
        saveAndShare(c, url.href).catch((err) => alertLater(err instanceof Error ? err.message : "Download failed"));
        return;
      }
      if (same && a.target === "_blank") { e.preventDefault(); location.href = url.href; return; }
      if (!same && /^https?:/.test(url.protocol) && !/(^|\.)deark\.ai$/.test(url.hostname) && !/paystack\.(com|co)$/.test(url.hostname)) {
        e.preventDefault();
        Browser?.open({ url: url.href });
      }
    };
    document.addEventListener("click", onClick, true);

    App?.addListener?.("backButton", ((ev: { canGoBack: boolean }) => { if (ev.canGoBack) history.back(); else App.exitApp?.(); }) as never);
    App?.addListener?.("appUrlOpen", ((ev: { url: string }) => {
      try { const u = new URL(ev.url); if (/(^|\.)deark\.ai$/.test(u.hostname)) location.href = u.pathname + u.search + u.hash; } catch { /* ignore */ }
    }) as never);

    // Signed out: forget this phone so its notifications stop.
    const onLogin = location.pathname.startsWith("/login");
    const saved = localStorage.getItem(TOKEN_KEY);
    if (onLogin && saved) {
      fetch("/api/devices", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: saved }) }).finally(() => localStorage.removeItem(TOKEN_KEY));
    }

    // Notifications: ask once, after sign-in, on the home screen.
    if (PushNotifications && location.pathname.startsWith("/dashboard")) {
      PushNotifications.addListener?.("registration", ((t: { value: string }) => {
        if (localStorage.getItem(TOKEN_KEY) === t.value) return;
        fetch("/api/devices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: t.value, platform: c.getPlatform?.() }) })
          .then((r) => { if (r.ok) localStorage.setItem(TOKEN_KEY, t.value); });
      }) as never);
      PushNotifications.addListener?.("pushNotificationActionPerformed", ((ev: { notification: { data?: { url?: string } } }) => {
        const u = ev.notification?.data?.url;
        if (u && u.startsWith("/")) location.href = u;
      }) as never);
      (async () => {
        const status = (await PushNotifications.checkPermissions()) as { receive: string };
        if (status.receive === "granted") { await PushNotifications.register(); return; }
        if (status.receive === "denied" || localStorage.getItem(ASKED_KEY)) return;
        localStorage.setItem(ASKED_KEY, "1");
        const asked = (await PushNotifications.requestPermissions()) as { receive: string };
        if (asked.receive === "granted") await PushNotifications.register();
      })().catch(() => undefined);
    }

    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}

function alertLater(msg: string) {
  const el = document.createElement("div");
  el.setAttribute("role", "alert");
  el.textContent = msg;
  el.style.cssText = "position:fixed;left:16px;right:16px;bottom:24px;z-index:9999;padding:12px 16px;border-radius:12px;background:#b91c1c;color:#fff;font:600 15px system-ui";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 5000);
}
