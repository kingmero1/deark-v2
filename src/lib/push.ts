import "server-only";
import { createSign, type KeyObject, createPrivateKey } from "node:crypto";
import http2 from "node:http2";
import { supabaseAdmin } from "./supabase/admin";

/**
 * Push notifications to the DEARK AI phone apps.
 *   Android: Firebase Cloud Messaging HTTP v1 — FIREBASE_SERVICE_ACCOUNT (the service-account JSON).
 *   iOS: Apple Push Notification service with a token key — APNS_KEY (.p8 contents), APNS_KEY_ID, APPLE_TEAM_ID,
 *        APNS_BUNDLE_ID (default ai.deark.app), APNS_SANDBOX=true for development builds.
 * Each side does nothing until its settings are present. Failures never affect the job that triggered them.
 */
export type Push = { title: string; body: string; url?: string };

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
export function jwt(header: object, claims: object, key: KeyObject | string, alg: "RS256" | "ES256") {
  const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
  const signer = createSign("SHA256");
  signer.update(input);
  const k = typeof key === "string" ? createPrivateKey(key) : key;
  const sig = alg === "ES256" ? signer.sign({ key: k, dsaEncoding: "ieee-p1363" }) : signer.sign(k);
  return `${input}.${b64url(sig)}`;
}

let fcmToken: { token: string; exp: number } | null = null;
async function fcmAccessToken() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  if (fcmToken && fcmToken.exp > Date.now() + 60_000) return { token: fcmToken.token, project: JSON.parse(raw).project_id as string };
  const sa = JSON.parse(raw) as { client_email: string; private_key: string; project_id: string };
  const now = Math.floor(Date.now() / 1000);
  const assertion = jwt({ alg: "RS256", typ: "JWT" }, { iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }, sa.private_key, "RS256");
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }) });
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) throw new Error("FCM auth failed");
  fcmToken = { token: json.access_token, exp: Date.now() + (json.expires_in ?? 3600) * 1000 };
  return { token: json.access_token, project: sa.project_id };
}

async function sendAndroid(token: string, p: Push) {
  const auth = await fcmAccessToken();
  if (!auth) return "skipped";
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${auth.project}/messages:send`, {
    method: "POST", headers: { Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { token, notification: { title: p.title, body: p.body }, data: p.url ? { url: p.url } : {}, android: { priority: "high" } } }),
  });
  if (res.status === 404 || res.status === 400) return "gone";
  return res.ok ? "sent" : "error";
}

let apnsJwt: { token: string; at: number } | null = null;
function apnsToken() {
  const key = process.env.APNS_KEY, kid = process.env.APNS_KEY_ID, team = process.env.APPLE_TEAM_ID;
  if (!key || !kid || !team) return null;
  if (apnsJwt && Date.now() - apnsJwt.at < 45 * 60_000) return apnsJwt.token;
  const token = jwt({ alg: "ES256", kid }, { iss: team, iat: Math.floor(Date.now() / 1000) }, createPrivateKey(key.replace(/\\n/g, "\n")), "ES256");
  apnsJwt = { token, at: Date.now() };
  return token;
}

function sendIos(deviceToken: string, p: Push): Promise<string> {
  const token = apnsToken();
  if (!token) return Promise.resolve("skipped");
  const host = process.env.APNS_SANDBOX === "true" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";
  return new Promise((resolve) => {
    const client = http2.connect(host);
    client.on("error", () => resolve("error"));
    const req = client.request({
      ":method": "POST", ":path": `/3/device/${deviceToken}`, authorization: `bearer ${token}`,
      "apns-topic": process.env.APNS_BUNDLE_ID || "ai.deark.app", "apns-push-type": "alert", "apns-priority": "10",
    });
    let status = 0;
    req.on("response", (h) => { status = Number(h[":status"]); });
    req.on("end", () => { client.close(); resolve(status === 200 ? "sent" : status === 410 || status === 400 ? "gone" : "error"); });
    req.on("error", () => { client.close(); resolve("error"); });
    req.end(JSON.stringify({ aps: { alert: { title: p.title, body: p.body }, sound: "default" }, url: p.url }));
    req.resume();
  });
}

/** Send to every phone the user has signed in on. Never throws. */
export async function pushToUser(userId: string, p: Push) {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT && !process.env.APNS_KEY) return 0;
  try {
    const db = supabaseAdmin();
    const { data } = await db.from("devices").select("token, platform").eq("user_id", userId);
    let sent = 0;
    for (const d of data ?? []) {
      const result = await (d.platform === "ios" ? sendIos(d.token, p) : sendAndroid(d.token, p)).catch(() => "error");
      if (result === "sent") sent++;
      if (result === "gone") await db.from("devices").delete().eq("token", d.token);
    }
    return sent;
  } catch (e) {
    console.error("[push]", e);
    return 0;
  }
}
