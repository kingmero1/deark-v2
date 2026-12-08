/**
 * After a new deploy, a page that was already open still points at the old build: its
 * JavaScript chunks are gone and its server action IDs no longer exist. Both throw on the
 * client (no server digest). A single full reload fixes them, so the error screens do that.
 */
const STALE = /ChunkLoadError|Loading chunk|Loading CSS chunk|Failed to fetch dynamically imported module|Importing a module script failed|Server Action .* was not found|failed-to-find-server-action|unexpected response was received from the server|Failed to fetch/i;

export function isStaleDeploy(error: { name?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return STALE.test(`${error.name ?? ""} ${error.message ?? ""}`);
}

const KEY = "deark:reloaded-at";

/** Reload once per minute at most, so a real outage can't cause a reload loop. */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Storage blocked (private mode): still reload, the browser has no loop memory either way.
  }
  window.location.reload();
  return true;
}
