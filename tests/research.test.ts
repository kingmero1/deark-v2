import { describe, expect, it, vi } from "vitest";
vi.mock("../src/lib/ai/run", () => ({ aiObject: vi.fn(), addUsage: vi.fn() }));
vi.mock("../src/lib/ai/models", () => ({ MODELS: { research: { id: "m" } }, WEB_SEARCH_CALL_USD: 0, costUsd: () => 0, researchModel: vi.fn(), webSearchTool: vi.fn() }));
import { cleanCitations, numberSources } from "../src/lib/jobs/research";

describe("research sources", () => {
  it("numbers tool sources first, then URLs from the notes, without duplicates", () => {
    const s = numberSources(
      [{ url: "https://example.org/report", title: "Annual report" }, { url: "https://example.org/report" }],
      "Output rose to 40,000 bpd in 2025 (https://news.example.com/a?utm_source=x). See also https://example.org/report.",
    );
    expect(s.map((x) => x.url)).toEqual(["https://example.org/report", "https://news.example.com/a"]);
    expect(s[0]).toMatchObject({ n: 1, title: "Annual report" });
    expect(s[1]).toMatchObject({ n: 2, title: "news.example.com" });
  });
  it("drops citations that point at no source", () => {
    expect(cleanCitations([{ text: "x", sources: [1, 1, 3, 9, 0] }], 3)).toEqual([{ text: "x", sources: [1, 3] }]);
  });
});
