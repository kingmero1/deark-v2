/**
 * Android App Links: lets the DEARK AI app open app.deark.ai links. ANDROID_SHA256_CERT_FINGERPRINTS is a
 * comma-separated list of signing-certificate SHA-256 fingerprints (Play Console → App integrity).
 */
export function GET() {
  const prints = (process.env.ANDROID_SHA256_CERT_FINGERPRINTS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const body = prints.length ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: process.env.ANDROID_PACKAGE || "ai.deark.app", sha256_cert_fingerprints: prints } }] : [];
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=3600" } });
}
