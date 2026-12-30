import { describe, expect, it } from "vitest";
import {
  BRIDGE_SOURCE,
  BRIDGE_VERSION,
  buildBridgeBundle,
  formatSemester,
  sanitizeCatalogue,
  sanitizeOfferedCourses,
  sanitizeRegisteredCourses,
} from "./sanitize.mjs";

describe("formatSemester", () => {
  it("maps observed semester codes and handles missing parts", () => {
    expect(formatSemester("1", "2026")).toBe("Autumn 2026");
    expect(formatSemester("2", "2027")).toBe("Spring 2027");
    expect(formatSemester("3", "2027")).toBe("Summer 2027");
    expect(formatSemester("", "2027")).toBe("2027");
    expect(formatSemester("1", "")).toBe("Autumn");
    expect(formatSemester(null, undefined)).toBe("");
  });
});

describe("sanitizeOfferedCourses", () => {
  const raw = {
    data: {
      eligibleOfferCourses: [
        {
          courseId: "cse201",
          courseName: "Data Structures",
          creditHour: 3.0,
          section: 1.0,
          capacity: 30.0,
          enrolled: 22.0,
          vacancy: 8.0,
          timeSlot: "ST: 0800-0930",
          facualtyName: "Demo Faculty A",
          regYear: "2027",
          regSemester: "2",
          grade: "A",
          gp: 4.0,
          studentId: "999999",
          nid: "0000000000",
        },
        { courseName: "Missing code" },
        null,
      ],
    },
    success: false,
    message: "Success",
  };

  it("keeps only whitelisted fields even when success is false", () => {
    const result = sanitizeOfferedCourses(raw);
    expect(result.skipped).toBe(2);
    expect(result.sections).toEqual([
      {
        courseId: "CSE201",
        courseName: "Data Structures",
        credits: 3,
        section: 1,
        time: "ST: 0800-0930",
        faculty: "Demo Faculty A",
        seats: 8,
        semester: "Spring 2027",
      },
    ]);
    expect(Object.keys(result.sections[0]).sort()).toEqual(
      [
        "courseId",
        "courseName",
        "credits",
        "faculty",
        "seats",
        "section",
        "semester",
        "time",
      ].sort(),
    );
    expect(JSON.stringify(result)).not.toContain("999999");
    expect(JSON.stringify(result)).not.toContain("nid");
  });

  it("handles a direct list and missing numeric fields safely", () => {
    const result = sanitizeOfferedCourses([
      { courseId: "MAT101", courseName: "Calculus", section: "2" },
    ]);
    expect(result.sections[0]).toMatchObject({
      courseId: "MAT101",
      credits: 0,
      section: 2,
      seats: 0,
      time: "",
      faculty: "",
      semester: "",
    });
  });

  it("marks an unexpected response shape as unrecognized", () => {
    expect(sanitizeOfferedCourses({ message: "EPF" })).toEqual({
      sections: [],
      skipped: 0,
      recognized: false,
    });
    expect(sanitizeOfferedCourses({ data: { eligibleOfferCourses: [] } })).toEqual({
      sections: [],
      skipped: 0,
      recognized: true,
    });
  });
});

describe("sanitizeRegisteredCourses", () => {
  it("whitelists registered rows and clamps attendance", () => {
    const result = sanitizeRegisteredCourses({
      data: [
        {
          courseId: "cse210",
          section: 1,
          regYear: "2026",
          regSemester: "3",
          grade: "c+",
          classCount: 14,
          attend: 20,
          roomId: "402",
          studentName: "Real Student",
          cookies: "secret",
        },
        { grade: "A" },
      ],
      success: false,
    });
    expect(result.skipped).toBe(1);
    expect(result.records).toEqual([
      {
        courseId: "CSE210",
        section: 1,
        semester: "Summer 2026",
        grade: "C+",
        held: 14,
        attended: 14,
        classTime: "",
      },
    ]);
    expect(JSON.stringify(result)).not.toContain("Real Student");
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("marks an unexpected registered-courses shape as unrecognized", () => {
    expect(sanitizeRegisteredCourses({ data: {} })).toEqual({
      records: [],
      skipped: 0,
      recognized: false,
    });
    expect(sanitizeRegisteredCourses({ data: [] })).toEqual({
      records: [],
      skipped: 0,
      recognized: true,
    });
  });
});

describe("sanitizeCatalogue", () => {
  it("keeps only requirement and advisor fields", () => {
    const result = sanitizeCatalogue({
      data: [
        {
          studentId: "123",
          admissionCode: "ADM-1",
          advisorId: "0000",
          advisorName: "Demo Advisor",
          cgpa: "3.75",
          courseGroupName: "Core Courses",
          courseTypeName: "Mandatory",
          creditEarned: "12",
          creditForGPA: "12",
          doneCredit: "12",
          maxRequirment: "9",
          minRequirment: "9",
          concentrationId: "CAT-55",
        },
        { cgpa: "3.9" },
      ],
    });
    expect(result.skipped).toBe(1);
    expect(result.rows).toEqual([
      {
        groupName: "Core Courses",
        courseType: "Mandatory",
        advisorName: "Demo Advisor",
        creditsEarned: "12",
        creditsForGpa: "12",
        doneCredit: "12",
        minRequirement: "9",
        maxRequirement: "9",
      },
    ]);
    const text = JSON.stringify(result);
    expect(text).not.toContain("123");
    expect(text).not.toContain("ADM-1");
    expect(text).not.toContain("3.75");
    expect(text).not.toContain("CAT-55");
  });

  it("marks an unexpected catalogue shape as unrecognized", () => {
    expect(sanitizeCatalogue("Not found")).toEqual({
      rows: [],
      skipped: 0,
      recognized: false,
    });
    expect(sanitizeCatalogue({ data: [] })).toEqual({
      rows: [],
      skipped: 0,
      recognized: true,
    });
  });
});

describe("buildBridgeBundle", () => {
  it("builds the versioned bundle the app expects", () => {
    const bundle = buildBridgeBundle({
      offeredSections: [{ courseId: "CSE201" }],
      registeredCourses: [],
      catalogue: [],
      capturedAt: "2026-12-27T10:00:00.000Z",
    });
    expect(bundle).toEqual({
      source: BRIDGE_SOURCE,
      version: BRIDGE_VERSION,
      capturedAt: "2026-12-27T10:00:00.000Z",
      offeredSections: [{ courseId: "CSE201" }],
      registeredCourses: [],
      catalogue: [],
    });
  });
});
