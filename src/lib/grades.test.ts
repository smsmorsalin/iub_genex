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

  it("clamps retake deductions to [0, 4] instead of producing negative CGPA", () => {
    const rows = [
      { id: "1", credits: 3, grade: "F" as const, oldGrade: "A" as const },
    ];
    expect(calculateCgpa(rows, { cgpa: 2, credits: 3 })).toBe(0);
  });
});

describe("course records", () => {
  it("picks the chronologically latest semester even when array order is reversed", () => {
    const records: CourseRecord[] = [
      {
        id: "new",
        code: "CSE 201",
        title: "Data Structures",
        credits: 3,
        grade: "A",
        group: "Core Courses",
        semester: "Autumn 2026",
      },
      {
        id: "old",
        code: "CSE201",
        title: "Data Structures",
        credits: 3,
        grade: "C",
        group: "Core Courses",
        semester: "Spring 2025",
      },
    ];
    expect(computeCgpaFromRecords(records)).toBeCloseTo(4, 5);
    expect(computeGpaCredits(records)).toBe(3);
  });

  it("ignores invalid or negative credits in record CGPA totals", () => {
    const records: CourseRecord[] = [
      {
        id: "1",
        code: "CSE 201",
        title: "Data Structures",
        credits: 3,
        grade: "A",
        group: "Core Courses",
        semester: "Spring 2026",
      },
      {
        id: "2",
        code: "BAD 101",
        title: "Corrupt row",
        credits: -3,
        grade: "F",
        group: "Other",
        semester: "Spring 2026",
      },
      {
        id: "3",
        code: "GAP 101",
        title: "Missing credits",
        credits: 0,
        grade: "B",
        group: "Other",
        semester: "Spring 2026",
      },
    ];
    expect(computeCgpaFromRecords(records)).toBeCloseTo(4, 5);
    expect(computeGpaCredits(records)).toBe(3);
    expect(computeEarnedCredits(records)).toBe(3);
  });
  it("computes demo transcript deterministically", () => {
    expect(computeCgpaFromRecords(DEFAULT_COURSES)).toBeCloseTo(2.9222, 3);
    expect(computeEarnedCredits(DEFAULT_COURSES)).toBe(24);
    expect(computeGpaCredits(DEFAULT_COURSES)).toBe(27);
    expect(computeUniqueCourses(DEFAULT_COURSES)).toBe(9);
    expect(computeWithdrawals(DEFAULT_COURSES)).toBe(0);
  });

  it("counts only courses whose latest attempt is a withdrawal", () => {
    const records: CourseRecord[] = [
      {
        id: "w-retaken",
        code: "CSE 101",
        title: "Programming",
        credits: 3,
        grade: "W",
        group: "Core Courses",
        semester: "Spring 2025",
      },
      {
        id: "retake-graded",
        code: "CSE101",
        title: "Programming",
        credits: 3,
        grade: "B",
        group: "Core Courses",
        semester: "Autumn 2025",
      },
      {
        id: "w-open",
        code: "MAT 200",
        title: "Mathematics",
        credits: 3,
        grade: "W",
        group: "Core Courses",
        semester: "Spring 2026",
      },
    ];

    expect(computeWithdrawals(records)).toBe(1);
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
