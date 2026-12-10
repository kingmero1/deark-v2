/** iOS Universal Links: lets the DEARK AI app open app.deark.ai links. Needs APPLE_TEAM_ID. */
export function GET() {
  const team = process.env.APPLE_TEAM_ID;
  const appID = `${team}.${process.env.APNS_BUNDLE_ID || "ai.deark.app"}`;
  const body = team ? { applinks: { details: [{ appIDs: [appID], components: [{ "/": "/*", comment: "Every app page" }] }] }, webcredentials: { apps: [appID] } } : { applinks: { details: [] } };
  return Response.json(body, { headers: { "Cache-Control": "public, max-age=3600" } });
}
