import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims: async () => ({ data: { claims: { sub: "u" } } }) } }) }));
const req = (url: string) => new NextRequest(url, { headers: { host: new URL(url).host } });
const env = { ...process.env };
afterEach(() => { process.env = { ...env }; });

describe("address routing", () => {
  const split = () => { process.env.MARKETING_HOST = "deark.ai"; process.env.APP_HOST = "app.deark.ai"; };
  const where = (r: Response) => r.headers.get("location");

  it("keeps the website on deark.ai and sends app pages to app.deark.ai", async () => {
    split();
    const { proxy } = await import("../src/proxy");
    expect(where(await proxy(req("https://deark.ai/login?next=/x")))).toBe("https://app.deark.ai/login?next=/x");
    expect(where(await proxy(req("https://deark.ai/documents/1")))).toBe("https://app.deark.ai/documents/1");
    expect(where(await proxy(req("https://deark.ai/")))).toBeNull();
    expect(where(await proxy(req("https://deark.ai/pricing")))).toBeNull();
    expect(where(await proxy(req("https://www.deark.ai/pricing")))).toBe("https://deark.ai/pricing");
    expect(where(await proxy(req("https://app.deark.ai/")))).toBe("https://app.deark.ai/dashboard");
    expect(where(await proxy(req("https://app.deark.ai/pricing")))).toBe("https://deark.ai/pricing");
    expect(where(await proxy(req("https://deark-ai-production.up.railway.app/d/abc")))).toBe("https://app.deark.ai/d/abc");
  });

  it("serves terms, privacy, cancellation and support from the website", async () => {
    split();
    const { proxy } = await import("../src/proxy");
    for (const p of ["/terms", "/privacy", "/cancellation", "/support"]) {
      expect(where(await proxy(req(`https://deark.ai${p}`)))).toBeNull();
      expect(where(await proxy(req(`https://app.deark.ai${p}`)))).toBe(`https://deark.ai${p}`);
    }
  });

  it("does nothing until the addresses are set", async () => {
    delete process.env.MARKETING_HOST; delete process.env.APP_HOST; delete process.env.CANONICAL_HOST;
    const { proxy } = await import("../src/proxy");
    expect(where(await proxy(req("https://deark-ai-production.up.railway.app/documents")))).toBeNull();
  });
});
