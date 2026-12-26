import { describe, expect, it } from "vitest";
import {
  attendancePercent,
  attendanceStatus,
  attendedNeededToRecover,
  canStillMiss,
  maxAbsencesAllowed,
  overallAttendancePercent,
} from "./attendance";

describe("attendance helpers", () => {
  it("allows 40% absences for a 30-class course", () => {
    expect(maxAbsencesAllowed(30)).toBe(12);
    expect(maxAbsencesAllowed(25)).toBe(10);
  });

  it("calculates percent and overall percent", () => {
    expect(
      attendancePercent({
        id: "1",
        code: "A",
        title: "A",
        held: 10,
        attended: 8,
        plannedTotal: 30,
      }),
    ).toBeCloseTo(80, 5);
    expect(
      overallAttendancePercent([
        { id: "1", code: "A", title: "A", held: 10, attended: 8, plannedTotal: 30 },
        { id: "2", code: "B", title: "B", held: 10, attended: 6, plannedTotal: 30 },
      ]),
    ).toBeCloseTo(70, 5);
  });

  it("computes classes that can still be missed", () => {
    expect(
      canStillMiss({
        id: "1",
        code: "A",
        title: "A",
        held: 14,
        attended: 7,
        plannedTotal: 30,
      }),
    ).toBe(5);
  });

  it("computes classes needed to get back to 60%", () => {
    const record = {
      id: "1",
      code: "A",
      title: "A",
      held: 14,
      attended: 7,
      plannedTotal: 30,
    };
    expect(attendedNeededToRecover(record)).toBe(4);
    expect(attendanceStatus(50)).toBe("risk");
    expect(attendanceStatus(70)).toBe("watch");
    expect(attendanceStatus(85)).toBe("safe");
  });
});
