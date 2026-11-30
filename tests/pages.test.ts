import { describe, expect, it } from "vitest";
import { batchPages, joinPages, splitSavedPages } from "../src/lib/jobs/pages";

describe("saved pages", () => {
  it("round-trips page text, including blank lines inside a page", () => {
    const pages = [{ num: 1, text: "Clause 2.1\n\nValid certificate required" }, { num: 2, text: "Clause 3.4 HSE plan" }, { num: 3, text: "" }];
    expect(splitSavedPages(joinPages(pages))).toEqual(pages);
  });
  it("batches pages by size without splitting a page", () => {
    const pages = Array.from({ length: 10 }, (_, i) => ({ num: i + 1, text: "x".repeat(25_000) }));
    const b = batchPages(pages, 60_000);
    expect(b.map((x) => x.length)).toEqual([2, 2, 2, 2, 2]);
    expect(b.flat().map((p) => p.num)).toEqual(pages.map((p) => p.num));
  });
});
