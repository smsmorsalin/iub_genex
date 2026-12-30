import { describe, expect, it } from "vitest";
import {
  buildCoursePlanCsv,
  buildCoursePlanSvg,
  getCoursePlanKey,
} from "./course-plan";
import type { Section } from "./routine";

const section = (id: string, courseId = "CSE 201"): Section => ({
  id,
  courseId,
  courseName: 'Data, "Structures"',
  section: 2,
  credit: 3,
  time: "MW: 09:40-11:10",
  faculty: "Demo Faculty",
  seats: 8,
  kind: "Theory",
});

describe("course plan exports", () => {
  it("uses a stable key regardless of section order", () => {
    expect(getCoursePlanKey([section("second"), section("first")])).toBe(
      getCoursePlanKey([section("first"), section("second")]),
    );
  });

  it("exports plan metadata and all section details as escaped CSV", () => {
    const csv = buildCoursePlanCsv("Option 1", [section("cse201-2")], "2026-12-30");

    expect(csv).toContain('"Plan","Option 1"');
    expect(csv).toContain('"Course code","Course name","Section","Time"');
    expect(csv).toContain('"CSE 201","Data, ""Structures""","2"');
    expect(csv).toContain('"Demo Faculty","8","3","Theory"');
  });

  it("neutralizes spreadsheet formulas in exported text fields", () => {
    const csv = buildCoursePlanCsv(
      "Option 1",
      [{ ...section("formula"), faculty: "=HYPERLINK(\"bad\")" }],
      "2026-12-30",
    );

    expect(csv).toContain("'=HYPERLINK");
  });

  it("exports a safe SVG image with schedule details", () => {
    const svg = buildCoursePlanSvg(
      'Plan <&"',
      [
        {
          ...section("svg"),
          courseId: "CSE <201&",
          time: "MW: 09:00-10:30",
        },
        { ...section("tba"), courseId: "ENG 101", time: "TBA" },
      ],
      "Today <&",
    );

    expect(svg).toContain("Plan &lt;&amp;&quot;");
    expect(svg).toContain("CSE &lt;201&amp;");
    expect(svg).toContain("Today &lt;&amp;");
    expect(svg).toContain("ENG 101 Sec 2");
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("<svg");
    expect(svg).toContain("9:00 AM–10:30 AM");
  });
});
