import { describe, expect, it } from "vitest";
import {
  compareCapturedAt,
  evaluateIrasBridgeBundle,
} from "./iras-extension";

function bundle(input: Record<string, unknown> = {}) {
  return {
    source: "iub-genex-bridge",
    version: 2,
    capturedAt: "2027-01-01T03:13:00.000Z",
    offeredSections: [],
    registeredCourses: [],
    catalogue: [],
    courseGroupCredits: [],
    prerequisites: [],
    catalogCourses: [],
    ...input,
  };
}

describe("evaluateIrasBridgeBundle", () => {
  it("accepts a non-empty bundle", () => {
    const result = evaluateIrasBridgeBundle(
      bundle({
        catalogCourses: [
          {
            courseId: "BBA 101",
            courseName: "Principles of Management",
            credits: 3,
            groupName: "Core Courses",
          },
        ],
      }),
    );

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.rowCount).toBe(1);
    expect(result.bundle.catalogCourses).toHaveLength(1);
  });

  it("treats an empty extension bundle as no data", () => {
    const result = evaluateIrasBridgeBundle(bundle());
    expect(result.status).toBe("empty");
  });

  it("rejects invalid extension data", () => {
    const result = evaluateIrasBridgeBundle({ source: "other" });
    expect(result.status).toBe("invalid");
  });
});

describe("compareCapturedAt", () => {
  it("orders timestamps so older extension data does not replace newer saved data", () => {
    expect(
      compareCapturedAt(
        "2027-01-01T03:13:00.000Z",
        "2026-12-30T23:48:00.000Z",
      ),
    ).toBe("newer");
    expect(
      compareCapturedAt(
        "2026-12-30T23:48:00.000Z",
        "2027-01-01T03:13:00.000Z",
      ),
    ).toBe("older");
    expect(
      compareCapturedAt(
        "2027-01-01T03:13:00.000Z",
        "2027-01-01T03:13:00.000Z",
      ),
    ).toBe("same");
  });

  it("accepts the first capture when none is saved", () => {
    expect(compareCapturedAt("2027-01-01T03:13:00.000Z", null)).toBe("newer");
  });
});
