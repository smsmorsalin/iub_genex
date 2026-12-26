import { describe, expect, it } from "vitest";
import {
  calculateCgpa,
  computeCgpaFromRecords,
  computeEarnedCredits,
  computeGpaCredits,
  computeUniqueCourses,
  computeWithdrawals,
  getLatestAttempts,
  type CourseRecord,
} from "./grades";
import {
  DEFAULT_ATTENDANCE,
  DEFAULT_COURSES,
} from "./sample-data";
import { buildAdvice } from "./advice";

describe("calculateCgpa", () => {
  it("A (3cr) + B (3cr) = 3.50", () => {
    const rows = [
      { id: "1", credits: 3, grade: "A" as const },
      { id: "2", credits: 3, grade: "B" as const },
    ];
    expect(calculateCgpa(rows)).toBeCloseTo(3.5, 5);
  });

  it("previous 3.00 over 30 cr, retake C to A (3 cr) = 3.20", () => {
    const rows = [
      { id: "1", credits: 3, grade: "A" as const, oldGrade: "C" as const },
    ];
    expect(calculateCgpa(rows, { cgpa: 3, credits: 30 })).toBeCloseTo(3.2, 5);
  });

  it("previous 3.00 over 30 cr, new A (3 cr) = 3.09", () => {
    const rows = [{ id: "1", credits: 3, grade: "A" as const }];
    expect(calculateCgpa(rows, { cgpa: 3, credits: 30 })).toBeCloseTo(
      (3 * 30 + 4 * 3) / 33,
      5,
    );
    expect(calculateCgpa(rows, { cgpa: 3, credits: 30 })).toBeCloseTo(
      3.0909,
      4,
    );
  });

  it("ignores W and I grades", () => {
    const rows = [
      { id: "1", credits: 3, grade: "A" as const },
      { id: "2", credits: 3, grade: "W" as const },
      { id: "3", credits: 3, grade: "I" as const },
    ];
    expect(calculateCgpa(rows)).toBeCloseTo(4, 5);
  });

  it("returns 0 for empty input", () => {
    expect(calculateCgpa([])).toBe(0);
  });
});

describe("course records", () => {
  it("computes demo transcript deterministically", () => {
    expect(computeCgpaFromRecords(DEFAULT_COURSES)).toBeCloseTo(2.9222, 3);
    expect(computeEarnedCredits(DEFAULT_COURSES)).toBe(24);
    expect(computeGpaCredits(DEFAULT_COURSES)).toBe(27);
    expect(computeUniqueCourses(DEFAULT_COURSES)).toBe(9);
    expect(computeWithdrawals(DEFAULT_COURSES)).toBe(1);
  });

  it("uses the latest graded attempt for a retaken course", () => {
    const attempts = getLatestAttempts(DEFAULT_COURSES);
    const cse101 = attempts.find((attempt) => attempt.code === "CSE 101");
    expect(cse101?.record.grade).toBe("A-");
    expect(cse101?.attempts).toBe(2);
  });

  it("treats a course with only W as not graded", () => {
    const records: CourseRecord[] = [
      {
        id: "1",
        code: "ABC 100",
        title: "Sample",
        credits: 3,
        grade: "W",
        group: "Other",
        semester: "Spring 2026",
      },
    ];
    const attempts = getLatestAttempts(records);
    expect(attempts[0]?.graded).toBe(false);
    expect(computeCgpaFromRecords(records)).toBe(0);
  });
});

describe("buildAdvice", () => {
  it("finds mandatory retake, improvement candidate, and attendance alert", () => {
    const advice = buildAdvice(DEFAULT_COURSES, DEFAULT_ATTENDANCE);
    expect(advice.mandatory[0]?.courseCode).toBe("CSE 216");
    expect(advice.improvements.length).toBeGreaterThan(0);
    expect(advice.improvements[0]?.gain).toBeGreaterThan(0);
    expect(advice.attendance[0]?.courseCode).toBe("CSE 210");
  });
});
