import { describe, expect, it } from "vitest";
import {
  BRIDGE_SOURCE,
  BRIDGE_VERSION,
  buildBridgeBundle,
  formatSemester,
  sanitizeCatalogCourses,
  sanitizeCatalogue,
  sanitizeCourseGroupCredits,
  sanitizeOfferedCourses,
  sanitizePrerequisites,
  sanitizeProfile,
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
        room: "402",
      },
    ]);
    expect(JSON.stringify(result)).not.toContain("Real Student");
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("keeps optional title, credit, and group fields only when IRAS sends them", () => {
    const result = sanitizeRegisteredCourses({
      data: [
        {
          courseId: "cse201",
          section: 2,
          regYear: "2026",
          regSemester: "2",
          grade: "a-",
          classCount: 20,
          attend: 18,
          courseName: "Data Structures",
          creditHour: "3.0",
          courseGroupName: "Core Courses",
          studentId: "999999",
          cgpa: "3.99",
        },
        {
          courseId: "mat101",
          section: 1,
          regYear: "2025",
          regSemester: "1",
          grade: "B+",
          classCount: 0,
          attend: 0,
        },
      ],
    });
    expect(result.records[0]).toMatchObject({
      courseId: "CSE201",
      semester: "Spring 2026",
      grade: "A-",
      courseName: "Data Structures",
      credits: 3,
      groupName: "Core Courses",
    });
    expect(result.records[1]).not.toHaveProperty("courseName");
    expect(result.records[1]).not.toHaveProperty("credits");
    expect(result.records[1]).not.toHaveProperty("groupName");
    const text = JSON.stringify(result);
    expect(text).not.toContain("999999");
    expect(text).not.toContain("3.99");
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
          creditAttemted: "15",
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
        creditsAttempted: "15",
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

describe("sanitizeCourseGroupCredits", () => {
  it("keeps earned-credit totals and drops student ID and official CGPA", () => {
    const result = sanitizeCourseGroupCredits({
      data: [
        {
          studentId: "999999",
          cgpa: "3.75",
          totalCreditEarned: "42",
          waivedCredit: "6",
          courseGroupId: "02",
          courseGroupName: "Core Courses",
          groupCreditEarned: "21",
        },
        { studentId: "999999", cgpa: "3.75" },
      ],
      total: 1,
    });
    expect(result.skipped).toBe(1);
    expect(result.rows).toEqual([
      {
        courseGroupId: "02",
        courseGroupName: "Core Courses",
        groupCreditEarned: 21,
        totalCreditEarned: 42,
        waivedCredit: 6,
      },
    ]);
    const text = JSON.stringify(result);
    expect(text).not.toContain("999999");
    expect(text).not.toContain("3.75");
    expect(sanitizeCourseGroupCredits({ message: "EPF" })).toEqual({
      rows: [],
      skipped: 0,
      recognized: false,
    });
  });
});

describe("sanitizePrerequisites", () => {
  it("keeps prerequisite links and drops extra fields", () => {
    const result = sanitizePrerequisites({
      data: [
        {
          courseId: "cse301",
          preReqCourseId: "cse201",
          courseName: "Data Structures",
          groupId: "1",
          grade: "b+",
          gradePoint: "3.3",
          studentId: "999999",
          extra: "drop me",
        },
        { courseId: "CSE301" },
      ],
    });
    expect(result.skipped).toBe(1);
    expect(result.rows).toEqual([
      {
        courseId: "CSE301",
        preReqCourseId: "CSE201",
        courseName: "Data Structures",
        groupId: "1",
        grade: "B+",
        gradePoint: 3.3,
      },
    ]);
    expect(JSON.stringify(result)).not.toContain("999999");
    expect(JSON.stringify(result)).not.toContain("drop me");
    expect(sanitizePrerequisites({ data: {} })).toEqual({
      rows: [],
      skipped: 0,
      recognized: false,
    });
  });
});

describe("sanitizeCatalogCourses", () => {
  it("reads the createHour spelling and keeps course title, credit, and group", () => {
    const result = sanitizeCatalogCourses({
      data: [
        {
          courseId: "cse201",
          courseName: "Data Structures",
          createHour: 3.0,
          courseGroupName: "Core Courses",
          studentId: "999999",
          grade: "A",
        },
        { courseName: "No code" },
      ],
    });
    expect(result.skipped).toBe(1);
    expect(result.rows).toEqual([
      {
        courseId: "CSE201",
        courseName: "Data Structures",
        credits: 3,
        groupName: "Core Courses",
      },
    ]);
    expect(JSON.stringify(result)).not.toContain("999999");
    expect(sanitizeCatalogCourses({ data: [] })).toEqual({
      rows: [],
      skipped: 0,
      recognized: true,
    });
  });
});

describe("sanitizeProfile", () => {
  it("keeps only the display name and student ID from the profile response", () => {
    expect(
      sanitizeProfile({
        data: [
          {
            userId: 2211234,
            fullName: "  Demo   Student ",
            email: "secret@example.com",
            phone: "0000000000",
            profileImage: "https://example.test/photo.jpg",
            address: "do not keep",
          },
        ],
      }),
    ).toEqual({ studentName: "Demo Student", studentId: "2211234" });
    expect(
      sanitizeProfile({ data: { userId: "2211234", userFullName: "Demo User" } }),
    ).toEqual({ studentName: "Demo User", studentId: "2211234" });
    expect(
      sanitizeProfile({ data: { userId: "2211234", firstName: "Demo" } }),
    ).toEqual({ studentName: "Demo", studentId: "2211234" });
  });

  it("rejects unsafe student IDs and missing data", () => {
    expect(
      sanitizeProfile({ data: [{ userId: "../other", fullName: "Demo" }] }),
    ).toEqual({ studentName: "Demo", studentId: null });
    expect(sanitizeProfile({ message: "EPF" })).toEqual({
      studentName: "",
      studentId: null,
    });
    expect(sanitizeProfile(null)).toEqual({
      studentName: "",
      studentId: null,
    });
  });
});

describe("buildBridgeBundle", () => {
  it("builds the versioned bundle the app expects", () => {
    const bundle = buildBridgeBundle({
      offeredSections: [{ courseId: "CSE201" }],
      registeredCourses: [],
      catalogue: [],
      courseGroupCredits: [{ courseGroupName: "Core Courses" }],
      prerequisites: [{ courseId: "CSE301" }],
      catalogCourses: [{ courseId: "CSE201" }],
      capturedAt: "2026-12-27T10:00:00.000Z",
    });
    expect(bundle).toEqual({
      source: BRIDGE_SOURCE,
      version: BRIDGE_VERSION,
      capturedAt: "2026-12-27T10:00:00.000Z",
      offeredSections: [{ courseId: "CSE201" }],
      registeredCourses: [],
      catalogue: [],
      courseGroupCredits: [{ courseGroupName: "Core Courses" }],
      prerequisites: [{ courseId: "CSE301" }],
      catalogCourses: [{ courseId: "CSE201" }],
    });
  });

  it("includes a cleaned profile only when one was synced", () => {
    const bundle = buildBridgeBundle({
      profile: {
        studentName: "  Demo   Student ",
        studentId: " 2211234 ",
        email: "secret@example.com",
      },
      capturedAt: "2026-12-27T10:00:00.000Z",
    });
    expect(bundle.profile).toEqual({
      studentName: "Demo Student",
      studentId: "2211234",
    });
    expect(JSON.stringify(bundle)).not.toContain("secret");

    const withoutProfile = buildBridgeBundle({
      profile: { studentName: "", studentId: "" },
    });
    expect(withoutProfile).not.toHaveProperty("profile");
  });
});
