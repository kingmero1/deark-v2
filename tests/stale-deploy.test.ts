import { describe, expect, it } from "vitest";
import { isStaleDeploy } from "@/lib/stale-deploy";
import { sectionsText } from "@/lib/export/render";

describe("stale deploy detection", () => {
  it("spots chunk and server-action errors", () => {
    expect(isStaleDeploy({ name: "ChunkLoadError", message: "Loading chunk 123 failed." })).toBe(true);
    expect(isStaleDeploy(new Error('Server Action "7f3a" was not found on the server.'))).toBe(true);
    expect(isStaleDeploy(new TypeError("Failed to fetch dynamically imported module: /_next/x.js"))).toBe(true);
  });
  it("ignores ordinary errors", () => {
    expect(isStaleDeploy(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    expect(isStaleDeploy(null)).toBe(false);
  });
});

describe("sectionsText on partial content", () => {
  it("never throws", () => {
    expect(() => sectionsText({ sections: [{ heading: "A" } as never, null as never, { heading: "B", paragraphs: [{ text: "x" }], table: { rows: [{}] } } as never] })).not.toThrow();
    expect(sectionsText({ sections: "bad" as never })).toBe("");
  });
});
