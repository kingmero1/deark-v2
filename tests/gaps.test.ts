import { describe, expect, it } from "vitest";
import { fillGap, findGaps, leaveOutGap, fillText, leaveOutText } from "@/lib/gaps";

const sec = (paragraphs: string[], extra: object = {}) => ({ id: "q", heading: "Quality", paragraphs: paragraphs.map((text) => ({ text, sources: [] })), bullets: [], gaps: ["agreed diesel specification"], ...extra });

describe("gaps", () => {
  const text = "The plan will identify the grade and test methods: [needs info: agreed diesel specification] . A commercial grade alone is not enough.";
  it("finds gaps with label and sentence", () => {
    const g = findGaps([sec([text])]);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ label: "agreed diesel specification", key: "0:p:0::0", sectionId: "q" });
    expect(g[0].context).toContain("test methods");
    expect(g[0].context).not.toContain("commercial grade");
  });
  it("fills in place and tidies spacing", () => {
    expect(fillText(text, 0, "EN 590 (ULSD, 10 ppm sulphur)")).toBe("The plan will identify the grade and test methods: EN 590 (ULSD, 10 ppm sulphur). A commercial grade alone is not enough.");
  });
  it("leaves out only the sentence holding the gap", () => {
    expect(leaveOutText(text, 0)).toBe("A commercial grade alone is not enough.");
    expect(leaveOutText("First. Second [needs info: x] here. Third.", 0)).toBe("First. Third.");
  });
  it("updates sections, sources and notes; drops emptied paragraphs", () => {
    const [g] = findGaps([sec([text])]);
    const filled = fillGap([sec([text])], g, "EN 590", "F9");
    expect(filled[0].paragraphs[0].sources).toEqual(["F9"]);
    expect(filled[0].gaps).toEqual([]);
    const gone = leaveOutGap([sec(["Only [needs info: x] here."])], findGaps([sec(["Only [needs info: x] here."])])[0]);
    expect(gone[0].paragraphs).toHaveLength(0);
  });
  it("handles table cells and second occurrences", () => {
    const s = sec(["A [needs info: one] and B [needs info: two]."], { table: { title: "T", columns: ["a", "b"], rows: [{ cells: ["x", "[needs info: referee]"], sources: [] }] } });
    const g = findGaps([s]);
    expect(g.map((x) => x.key)).toEqual(["0:p:0::0", "0:p:0::1", "0:t:0:1:0"]);
    expect(fillGap([s], g[1], "2")[0].paragraphs[0].text).toBe("A [needs info: one] and B 2.");
    expect(leaveOutGap([s], g[2])[0].table!.rows[0].cells[1]).toBe("—");
  });
});
