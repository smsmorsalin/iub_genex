import { describe, expect, it } from "vitest";
import {
  deriveStudentFacultyContext,
  normalizeFacultyCourseCode,
  normalizeFacultyCourseTitle,
} from "./faculty-student-courses";
import type { IrasBridgeBundle } from "./iras";

function bundle(input: Partial<IrasBridgeBundle>): IrasBridgeBundle {
  return {
    source: "iub-genex-bridge",
    version: 2,
    capturedAt: "2026-01-01T00:00:00.000Z",
    offeredSections: [],
    registeredCourses: [],
    catalogue: [],
    courseGroupCredits: [],
    prerequisites: [],
    catalogCourses: [],
    ...input,
  };
}

describe("deriveStudentFacultyContext", () => {
  it("normalizes course codes and titles across spacing and punctuation", () => {
    expect(normalizeFacultyCourseCode(" cse 100 ")).toBe("CSE100");
    expect(normalizeFacultyCourseCode("CSE-100")).toBe("CSE100");
    expect(normalizeFacultyCourseTitle("Computer Programming I")).toBe(
      "computer programming i",
    );
  });

  it("collects every department's snapshot courses across all course groups", () => {
    const result = deriveStudentFacultyContext(
      bundle({
        catalogCourses: [
          { courseId: "BBA 101", courseName: "Principles of Management", credits: 3, groupName: "Core Courses" },
          { courseId: "BBA 102", courseName: "Financial Accounting", credits: 3, groupName: "Major" },
          { courseId: "ENG 101", courseName: "English Composition", credits: 3, groupName: "Foundation Courses" },
          { courseId: "TUR 101", courseName: "Tourism Basics", credits: 3, groupName: "Minor" },
        ],
        offeredSections: [
          {
            courseId: "BBA 101",
            courseName: "Principles of Management",
            credits: 3,
            section: 1,
            time: "",
            faculty: "Demo Faculty",
            seats: 30,
            semester: "Spring 2026",
          },
        ],
      }),
    );

    expect(result.hasSnapshotCourses).toBe(true);
    expect(result.myCourseKeys.has("BBA101")).toBe(true);
    expect(result.myCourseKeys.has("BBA102")).toBe(true);
    expect(result.myCourseKeys.has("ENG101")).toBe(true);
    expect(result.myCourseKeys.has("TUR101")).toBe(true);
    expect(result.myCourseTitleKeys.has("english composition")).toBe(true);
  });

  it("includes shared foundation and core courses for any department snapshot", () => {
    const cse = deriveStudentFacultyContext(
      bundle({
        catalogCourses: [
          { courseId: "CSE 100", courseName: "Programming I", credits: 3, groupName: "Core Courses" },
          { courseId: "ENG 101", courseName: "English Composition", credits: 3, groupName: "Foundation Courses" },
        ],
      }),
    );
    const bba = deriveStudentFacultyContext(
      bundle({
        catalogCourses: [
          { courseId: "BBA 101", courseName: "Principles of Management", credits: 3, groupName: "Core Courses" },
          { courseId: "ENG 101", courseName: "English Composition", credits: 3, groupName: "Foundation Courses" },
        ],
      }),
    );

    expect(cse.myCourseKeys.has("ENG101")).toBe(true);
    expect(bba.myCourseKeys.has("ENG101")).toBe(true);
    expect(cse.myCourseKeys.has("BBA101")).toBe(false);
    expect(bba.myCourseKeys.has("CSE100")).toBe(false);
  });

  it("handles a missing snapshot safely", () => {
    expect(deriveStudentFacultyContext(null)).toEqual({
      hasSnapshotCourses: false,
      myCourseKeys: new Set(),
      myCourseTitleKeys: new Set(),
    });
  });
});
