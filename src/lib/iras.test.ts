import { describe, expect, it } from "vitest";
import {
  IRAS_BUNDLE_SOURCE,
  IRAS_BUNDLE_VERSION,
  buildIrasAttendanceCandidates,
  buildIrasGradeCandidates,
  irasBundleToSections,
  listIrasAttendanceSemesters,
  mergeIrasAttendance,
  mergeIrasGrades,
  parseIrasBridgeBundle,
  replaceIrasAttendance,
  replaceIrasGrades,
  selectCurrentRegisteredCourses,
  summarizeIrasBundle,
  type IrasBridgeBundle,
} from "./iras";
import type { CourseRecord } from "./grades";

const validBundle = (): IrasBridgeBundle => ({
  source: IRAS_BUNDLE_SOURCE,
  version: IRAS_BUNDLE_VERSION,
  capturedAt: "2026-12-27T10:00:00.000Z",
  offeredSections: [
    {
      courseId: "CSE 201",
      courseName: "Data Structures",
      credits: 3,
      section: 1,
      time: "ST: 08:00-09:30",
      faculty: "Demo Faculty A",
      seats: 8,
      semester: "Spring 2027",
    },
    {
      courseId: "CSE 201L",
      courseName: "Data Structures Lab",
      credits: 1,
      section: 2,
      time: "TBA",
      faculty: "",
      seats: 0,
      semester: "Spring 2027",
    },
  ],
  registeredCourses: [
    {
      courseId: "CSE 210",
      section: 1,
      semester: "Autumn 2026",
      grade: "C+",
      held: 14,
      attended: 7,
      classTime: "MW: 11:20-12:50",
    },
  ],
  catalogue: [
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
  ],
  courseGroupCredits: [
    {
      courseGroupId: "02",
      courseGroupName: "Core Courses",
      groupCreditEarned: 12,
      totalCreditEarned: 42,
      waivedCredit: 6,
    },
  ],
  prerequisites: [
    {
      courseId: "CSE 301",
      preReqCourseId: "CSE 201",
      courseName: "Data Structures",
      groupId: "1",
      grade: "B+",
      gradePoint: 3.3,
    },
  ],
  catalogCourses: [
    {
      courseId: "CSE 210",
      courseName: "Electronics I",
      credits: 3,
      groupName: "Core Courses",
    },
  ],
});

describe("parseIrasBridgeBundle", () => {
  it("accepts a valid bridge export and preserves whitelisted fields", () => {
    const result = parseIrasBridgeBundle(validBundle());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings).toEqual([]);
    expect(result.bundle.offeredSections).toHaveLength(2);
    expect(result.bundle.registeredCourses[0]?.courseId).toBe("CSE 210");
    expect(result.bundle.catalogue[0]?.advisorName).toBe("Demo Advisor");
    expect(result.bundle.catalogue[0]?.creditsAttempted).toBe("15");
    expect(result.bundle.courseGroupCredits[0]?.totalCreditEarned).toBe(42);
    expect(result.bundle.prerequisites[0]?.preReqCourseId).toBe("CSE 201");
    expect(result.bundle.catalogCourses[0]?.credits).toBe(3);
  });

  it("upgrades a version 1 export without the new lists and defaults them to empty", () => {
    const v1 = {
      source: IRAS_BUNDLE_SOURCE,
      version: 1,
      capturedAt: "2026-12-27T10:00:00.000Z",
      offeredSections: validBundle().offeredSections,
      registeredCourses: validBundle().registeredCourses,
      catalogue: validBundle().catalogue.map((row) => ({
        ...row,
        creditsAttempted: undefined,
      })),
    };
    const result = parseIrasBridgeBundle(v1);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bundle.version).toBe(IRAS_BUNDLE_VERSION);
    expect(result.bundle.courseGroupCredits).toEqual([]);
    expect(result.bundle.prerequisites).toEqual([]);
    expect(result.bundle.catalogCourses).toEqual([]);
    expect(result.bundle.catalogue[0]?.creditsAttempted).toBe("");
  });

  it("rejects non-objects, wrong source, wrong version, and missing lists", () => {
    expect(parseIrasBridgeBundle(null).ok).toBe(false);
    expect(parseIrasBridgeBundle([]).ok).toBe(false);

    const wrongSource = { ...validBundle(), source: "other" };
    const sourceResult = parseIrasBridgeBundle(wrongSource);
    expect(sourceResult.ok).toBe(false);
    if (!sourceResult.ok) {
      expect(sourceResult.errors.join(" ")).toContain("source");
    }

    const wrongVersion = { ...validBundle(), version: 3 };
    const versionResult = parseIrasBridgeBundle(wrongVersion);
    expect(versionResult.ok).toBe(false);
    if (!versionResult.ok) {
      expect(versionResult.errors.join(" ")).toContain("version");
    }

    const missingLists = {
      source: IRAS_BUNDLE_SOURCE,
      version: IRAS_BUNDLE_VERSION,
      capturedAt: "2026-12-27T10:00:00.000Z",
    };
    const listResult = parseIrasBridgeBundle(missingLists);
    expect(listResult.ok).toBe(false);
    if (!listResult.ok) {
      expect(listResult.errors).toHaveLength(3);
    }
  });

  it("drops unknown or sensitive fields from uploaded JSON", () => {
    const base = validBundle();
    const raw = {
      ...base,
      password: "secret",
      token: "secret",
      offeredSections: [
        {
          ...base.offeredSections[0],
          studentId: "123456",
          nid: "0000000000",
          grade: "A",
          gp: 4,
          extra: "drop me",
        },
      ],
      registeredCourses: [
        {
          ...base.registeredCourses[0],
          studentId: "123456",
          cgpa: "3.99",
          nid: "0000000000",
          extra: "drop me",
        },
      ],
      courseGroupCredits: [
        {
          ...base.courseGroupCredits[0],
          studentId: "123456",
          cgpa: "3.99",
          extra: "drop me",
        },
      ],
      prerequisites: [
        { ...base.prerequisites[0], studentId: "123456", extra: "drop me" },
      ],
      catalogCourses: [
        { ...base.catalogCourses[0], studentId: "123456", extra: "drop me" },
      ],
    };
    const result = parseIrasBridgeBundle(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(result.bundle.offeredSections[0] ?? {}).sort()).toEqual(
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
    expect(Object.keys(result.bundle.registeredCourses[0] ?? {}).sort()).toEqual(
      [
        "attended",
        "classTime",
        "courseId",
        "grade",
        "held",
        "room",
        "section",
        "semester",
      ].sort(),
    );
    expect(Object.keys(result.bundle.courseGroupCredits[0] ?? {}).sort()).toEqual(
      [
        "courseGroupId",
        "courseGroupName",
        "groupCreditEarned",
        "totalCreditEarned",
        "waivedCredit",
      ].sort(),
    );
    expect(Object.keys(result.bundle.prerequisites[0] ?? {}).sort()).toEqual(
      [
        "courseId",
        "courseName",
        "grade",
        "gradePoint",
        "groupId",
        "preReqCourseId",
      ].sort(),
    );
    expect(Object.keys(result.bundle.catalogCourses[0] ?? {}).sort()).toEqual(
      ["courseId", "courseName", "credits", "groupName"].sort(),
    );
    const text = JSON.stringify(result.bundle);
    expect(text).not.toContain("secret");
    expect(text).not.toContain("123456");
    expect(text).not.toContain("3.99");
    expect(text).not.toContain("drop me");
  });

  it("skips rows without required identifiers and reports warnings", () => {
    const base = validBundle();
    const raw = {
      ...base,
      offeredSections: [
        base.offeredSections[0],
        { courseName: "No code" },
        "not an object",
      ],
      registeredCourses: [{ grade: "A" }],
      catalogue: [{ groupName: "" }],
      courseGroupCredits: [{ studentId: "999999" }],
      prerequisites: [{ courseId: "CSE 301" }],
      catalogCourses: [{ courseName: "No code" }],
      capturedAt: "not-a-date",
    };
    const result = parseIrasBridgeBundle(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bundle.offeredSections).toHaveLength(1);
    expect(result.bundle.registeredCourses).toHaveLength(0);
    expect(result.bundle.catalogue).toHaveLength(0);
    expect(result.bundle.courseGroupCredits).toHaveLength(0);
    expect(result.bundle.prerequisites).toHaveLength(0);
    expect(result.bundle.catalogCourses).toHaveLength(0);
    expect(result.warnings.join(" ")).toContain("offeredSections: skipped 2 rows");
    expect(result.warnings.join(" ")).toContain("prerequisites: skipped 1 row");
    expect(result.warnings.join(" ")).toContain("catalogCourses: skipped 1 row");
    expect(result.warnings.join(" ")).toContain("capturedAt");
    expect(Number.isNaN(new Date(result.bundle.capturedAt).getTime())).toBe(false);
  });

  it("accepts the optional fetched IRAS profile and drops extra profile fields", () => {
    const raw = {
      ...validBundle(),
      profile: {
        studentName: "  Demo   Student ",
        studentId: " 2211234 ",
        email: "secret@example.com",
        photo: "https://example.test/photo.jpg",
        token: "secret",
      },
    };
    const result = parseIrasBridgeBundle(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bundle.profile).toEqual({
      studentName: "Demo Student",
      studentId: "2211234",
    });
    const text = JSON.stringify(result.bundle);
    expect(text).not.toContain("secret");
    expect(text).not.toContain("example.com");
    expect(text).not.toContain("photo.jpg");
  });

  it("omits the profile when it is missing or empty", () => {
    const missing = parseIrasBridgeBundle(validBundle());
    expect(missing.ok).toBe(true);
    if (missing.ok) expect(missing.bundle).not.toHaveProperty("profile");

    const empty = parseIrasBridgeBundle({
      ...validBundle(),
      profile: { studentName: "   ", studentId: "" },
    });
    expect(empty.ok).toBe(true);
    if (empty.ok) expect(empty.bundle).not.toHaveProperty("profile");
  });

  it("rejects a version 2 bundle with non-array new lists", () => {
    const raw = { ...validBundle(), prerequisites: { data: [] } };
    const result = parseIrasBridgeBundle(raw);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.join(" ")).toContain("prerequisites must be a list");
  });

  it("sanitizes numeric fields, clamps attended to held, and keeps optional registered fields", () => {
    const raw = {
      ...validBundle(),
      offeredSections: [
        {
          courseId: " cse101 ",
          courseName: "Programming",
          credits: "3",
          section: "1.9",
          time: "MW: 09:40-11:10",
          faculty: "Demo Faculty",
          seats: "-4",
          semester: "Spring 2027",
        },
      ],
      registeredCourses: [
        {
          courseId: "cse101",
          section: 1,
          semester: "Spring 2027",
          grade: "a-",
          held: 10,
          attended: 15,
          classTime: "MW: 09:40-11:10",
          courseName: "Programming",
          credits: "3",
          groupName: "Foundation Courses",
        },
      ],
      courseGroupCredits: [
        {
          courseGroupId: "01",
          courseGroupName: "Foundation Courses",
          groupCreditEarned: "9",
          totalCreditEarned: "60",
          waivedCredit: "-5",
        },
      ],
      prerequisites: [
        {
          courseId: "cse201",
          preReqCourseId: "cse101",
          courseName: "Programming",
          groupId: "1",
          grade: "a",
          gradePoint: 7,
        },
      ],
      catalogCourses: [
        {
          courseId: " cse101 ",
          courseName: "Programming",
          credits: "-2",
          groupName: "Foundation Courses",
        },
      ],
    };
    const result = parseIrasBridgeBundle(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bundle.offeredSections[0]).toMatchObject({
      courseId: "CSE101",
      credits: 3,
      section: 1,
      seats: 0,
    });
    expect(result.bundle.registeredCourses[0]).toMatchObject({
      courseId: "CSE101",
      grade: "A-",
      held: 10,
      attended: 10,
      courseName: "Programming",
      credits: 3,
      groupName: "Foundation Courses",
    });
    expect(result.bundle.courseGroupCredits[0]).toMatchObject({
      groupCreditEarned: 9,
      totalCreditEarned: 60,
      waivedCredit: 0,
    });
    expect(result.bundle.prerequisites[0]).toMatchObject({
      courseId: "CSE201",
      preReqCourseId: "CSE101",
      grade: "A",
      gradePoint: 4,
    });
    expect(result.bundle.catalogCourses[0]).toMatchObject({
      courseId: "CSE101",
      credits: 0,
    });
  });
});

describe("irasBundleToSections", () => {
  it("maps offered sections to routine sections with inferred lab kind", () => {
    const sections = irasBundleToSections(validBundle());
    expect(sections).toHaveLength(2);
    expect(sections[0]).toMatchObject({
      courseId: "CSE 201",
      courseName: "Data Structures",
      section: 1,
      credit: 3,
      time: "ST: 08:00-09:30",
      faculty: "Demo Faculty A",
      seats: 8,
      kind: "Theory",
    });
    expect(sections[1]).toMatchObject({
      courseId: "CSE 201L",
      kind: "Lab",
      faculty: "Faculty TBA",
      seats: 0,
    });
    expect(new Set(sections.map((section) => section.id)).size).toBe(2);
  });
});

describe("summarizeIrasBundle", () => {
  it("counts sections, courses, open seats, unknown times, advisors, groups, and credits", () => {
    const summary = summarizeIrasBundle(validBundle());
    expect(summary).toMatchObject({
      offeredSections: 2,
      uniqueCourses: 2,
      openSections: 1,
      unknownTimeSections: 1,
      registeredCourses: 1,
      gradedRegisteredCourses: 1,
      catalogueRows: 1,
      courseGroupCreditRows: 1,
      prerequisiteRows: 1,
      catalogCourses: 1,
      totalCreditEarned: 42,
      advisors: ["Demo Advisor"],
      groups: ["Core Courses"],
    });
  });
});

const currentBundle = (): IrasBridgeBundle => ({
  ...validBundle(),
  registeredCourses: [
    {
      courseId: "CSE 201",
      section: 1,
      semester: "Spring 2027",
      grade: "",
      held: 12,
      attended: 10,
      classTime: "ST: 08:00-09:30",
      room: "BC6008",
    },
    {
      courseId: "CSE 210",
      section: 1,
      semester: "Autumn 2026",
      grade: "C+",
      held: 14,
      attended: 7,
      classTime: "MW: 11:20-12:50",
      room: "C4004",
      courseName: "Electronics I",
    },
    {
      courseId: "MAT 201",
      section: 2,
      semester: "Spring 2027",
      grade: "",
      held: 0,
      attended: 0,
      classTime: "SR: 10:00-11:30",
    },
    {
      courseId: "PHY 101",
      section: 1,
      semester: "Spring 2027",
      grade: "",
      held: 8,
      attended: 9,
      classTime: "MW: 08:00-09:30",
      room: "C3001",
    },
    {
      courseId: "CSE 201",
      section: 2,
      semester: "Spring 2027",
      grade: "",
      held: 10,
      attended: 6,
      classTime: "MW: 08:00-09:30",
      room: "BC6008",
    },
    {
      courseId: "ENG 101",
      section: 1,
      semester: "Spring 2027",
      grade: "",
      held: null,
      attended: null,
      classTime: "ST: 11:20-12:50",
    },
  ],
  catalogCourses: [
    {
      courseId: "PHY 101",
      courseName: "Physics I",
      credits: 3,
      groupName: "Foundation Courses",
    },
  ],
});

describe("selectCurrentRegisteredCourses", () => {
  it("keeps the latest row per course inside the selected semester", () => {
    const current = selectCurrentRegisteredCourses(currentBundle());
    expect(current.map((row) => row.courseId)).toEqual([
      "CSE 201",
      "MAT 201",
      "PHY 101",
      "ENG 101",
    ]);
    expect(current.find((row) => row.courseId === "CSE 201")).toMatchObject({
      section: 2,
      held: 10,
      attended: 6,
    });
  });

  it("selects the latest registered semester with class counts instead of filtering by blank grade", () => {
    const bundle = validBundle();
    bundle.registeredCourses = [
      {
        courseId: "CSE 210",
        section: 1,
        semester: "Spring 2026",
        grade: "B",
        held: 30,
        attended: 20,
        classTime: "ST: 08:00-09:30",
      },
      {
        courseId: "CSE 216",
        section: 1,
        semester: "Autumn 2026",
        grade: "A",
        held: 33,
        attended: 32,
        classTime: "ST: 09:40-11:10",
      },
      {
        courseId: "CSE 210",
        section: 1,
        semester: "Autumn 2026",
        grade: "A",
        held: 35,
        attended: 33,
        classTime: "MW: 11:20-12:50",
      },
      {
        courseId: "MAT 251",
        section: 2,
        semester: "Autumn 2026",
        grade: "A",
        held: 23,
        attended: 21,
        classTime: "SR: 10:00-11:30",
      },
      {
        courseId: "CSE 317",
        section: 1,
        semester: "Autumn 2026",
        grade: "A-",
        held: 21,
        attended: 17,
        classTime: "MW: 08:00-09:30",
      },
      {
        courseId: "CSE 210",
        section: 2,
        semester: "Summer 2025",
        grade: "F",
        held: 1,
        attended: null,
        classTime: "",
      },
    ];

    const selected = selectCurrentRegisteredCourses(bundle);
    expect(selected.map((row) => row.courseId)).toEqual([
      "CSE 216",
      "CSE 210",
      "MAT 251",
      "CSE 317",
    ]);
    expect(selected.every((row) => row.semester === "Autumn 2026")).toBe(true);
    expect(selected.find((row) => row.courseId === "CSE 210")).toMatchObject({
      held: 35,
      attended: 33,
    });

    const result = buildIrasAttendanceCandidates(bundle);
    expect(result.semester).toBe("Autumn 2026");
    expect(result.skipped).toBe(0);
    expect(result.candidates.map((row) => row.courseId)).toEqual([
      "CSE 216",
      "CSE 210",
      "MAT 251",
      "CSE 317",
    ]);
  });

  it("prefers a row with usable counts when a course repeats inside the latest semester", () => {
    const bundle = validBundle();
    bundle.registeredCourses = [
      {
        courseId: "CSE 216",
        section: 2,
        semester: "Autumn 2026",
        grade: "A",
        held: 30,
        attended: 28,
        classTime: "ST: 09:40-11:10",
      },
      {
        courseId: "CSE 216",
        section: 1,
        semester: "Autumn 2026",
        grade: "A",
        held: null,
        attended: null,
        classTime: "ST: 09:40-11:10",
      },
    ];
    const selected = selectCurrentRegisteredCourses(bundle);
    expect(selected).toHaveLength(1);
    expect(selected[0]).toMatchObject({
      section: 2,
      held: 30,
      attended: 28,
    });
  });

  it("falls back to the latest earlier semester with counts when the newest rows have none", () => {
    const bundle = validBundle();
    bundle.registeredCourses = [
      {
        courseId: "CSE 390",
        section: 1,
        semester: "Spring 2027",
        grade: "",
        held: null,
        attended: null,
        classTime: "TBA",
      },
      {
        courseId: "CSE 317",
        section: 1,
        semester: "Autumn 2026",
        grade: "A-",
        held: 21,
        attended: 17,
        classTime: "MW: 08:00-09:30",
      },
    ];
    const result = buildIrasAttendanceCandidates(bundle);
    expect(result.semester).toBe("Autumn 2026");
    expect(result.candidates.map((row) => row.courseId)).toEqual(["CSE 317"]);
  });
});

describe("buildIrasAttendanceCandidates", () => {
  it("subtracts the extra IRAS held class while keeping attended counts", () => {
    const bundle = validBundle();
    bundle.registeredCourses = [
      {
        courseId: "CSE 210",
        section: 1,
        semester: "Autumn 2026",
        grade: "A",
        held: 35,
        attended: 33,
        classTime: "MW: 11:20-12:50",
      },
      {
        courseId: "CSE 216",
        section: 2,
        semester: "Autumn 2026",
        grade: "A",
        held: 33,
        attended: 32,
        classTime: "MW: 09:40-11:10",
      },
      {
        courseId: "CSE 317",
        section: 5,
        semester: "Autumn 2026",
        grade: "A-",
        held: 21,
        attended: 17,
        classTime: "ST: 09:40-11:10",
      },
      {
        courseId: "CSE 316",
        section: 3,
        semester: "Autumn 2026",
        grade: "B+",
        held: 1,
        attended: 1,
        classTime: "MW: 16:20-17:50",
      },
    ];

    const result = buildIrasAttendanceCandidates(bundle);
    expect(result.semester).toBe("Autumn 2026");
    expect(result.skipped).toBe(1);
    expect(result.candidates).toEqual([
      expect.objectContaining({
        courseId: "CSE 210",
        held: 34,
        attended: 33,
      }),
      expect.objectContaining({
        courseId: "CSE 216",
        held: 32,
        attended: 32,
      }),
      expect.objectContaining({
        courseId: "CSE 317",
        held: 20,
        attended: 17,
      }),
    ]);
  });

  it("maps usable rows, fills titles from offered sections and catalog, and reports gaps", () => {
    const { candidates, skipped, missingTitles, semester } =
      buildIrasAttendanceCandidates(currentBundle());
    expect(semester).toBe("Spring 2027");
    expect(skipped).toBe(2);
    expect(missingTitles).toBe(0);
    expect(candidates).toEqual([
      {
        courseId: "CSE 201",
        title: "Data Structures",
        held: 9,
        attended: 6,
        semester: "Spring 2027",
        section: 2,
        classTime: "MW: 08:00-09:30",
        room: "BC6008",
        grade: "",
      },
      {
        courseId: "PHY 101",
        title: "Physics I",
        held: 7,
        attended: 7,
        semester: "Spring 2027",
        section: 1,
        classTime: "MW: 08:00-09:30",
        room: "C3001",
        grade: "",
      },
    ]);
  });

  it("lists semesters with usable counts newest first", () => {
    expect(listIrasAttendanceSemesters(currentBundle())).toEqual([
      { semester: "Spring 2027", courseCount: 2 },
      { semester: "Autumn 2026", courseCount: 1 },
    ]);
  });

  it("can load a specific earlier semester when one is requested", () => {
    const result = buildIrasAttendanceCandidates(currentBundle(), "Autumn 2026");
    expect(result.semester).toBe("Autumn 2026");
    expect(result.candidates).toEqual([
      {
        courseId: "CSE 210",
        title: "Electronics I",
        held: 13,
        attended: 7,
        semester: "Autumn 2026",
        section: 1,
        classTime: "MW: 11:20-12:50",
        room: "C4004",
        grade: "C+",
      },
    ]);
  });
});

describe("mergeIrasAttendance", () => {
  it("updates matching courses while preserving user titles and planned totals", () => {
    const existing = [
      {
        id: "att-1",
        code: "CSE 201",
        title: "My own title",
        held: 5,
        attended: 5,
        plannedTotal: 30,
        source: "manual" as const,
      },
    ];
    const { candidates } = buildIrasAttendanceCandidates(currentBundle());
    const result = mergeIrasAttendance(existing, candidates);
    expect(result.added).toBe(1);
    expect(result.updated).toBe(1);
    expect(result.records).toHaveLength(2);
    expect(result.records[0]).toMatchObject({
      id: "att-1",
      code: "CSE 201",
      title: "My own title",
      held: 9,
      attended: 6,
      plannedTotal: 30,
      source: "iras",
    });
    expect(result.records[1]).toMatchObject({
      id: "iras-att-PHY-101",
      code: "PHY 101",
      title: "Physics I",
      held: 7,
      attended: 7,
      plannedTotal: 7,
      source: "iras",
    });
  });
});

describe("buildIrasGradeCandidates", () => {
  it("resolves title, credits, and group from registered row, catalog, or offered snapshot", () => {
    const bundle = validBundle();
    bundle.registeredCourses = [
      {
        courseId: "CSE 210",
        section: 1,
        semester: "Autumn 2026",
        grade: "c+",
        held: 14,
        attended: 7,
        classTime: "MW: 11:20-12:50",
        courseName: "Electronics I (IRAS row)",
        credits: 3,
        groupName: "Core Courses",
      },
      {
        courseId: "CSE 201",
        section: 2,
        semester: "Spring 2026",
        grade: "A-",
        held: 10,
        attended: 9,
        classTime: "ST: 08:00-09:30",
      },
      {
        courseId: "ENG 101",
        section: 1,
        semester: "Spring 2027",
        grade: "B",
        held: 8,
        attended: 8,
        classTime: "MW: 08:00-09:30",
      },
      {
        courseId: "MAT 101",
        section: 1,
        semester: "Autumn 2025",
        grade: "",
        held: 10,
        attended: 10,
        classTime: "ST: 08:00-09:30",
      },
      {
        courseId: "XXX 999",
        section: 1,
        semester: "Spring 2025",
        grade: "IP",
        held: 1,
        attended: 1,
        classTime: "TBA",
      },
    ];
    const result = buildIrasGradeCandidates(bundle);
    expect(result.pending).toBe(1);
    expect(result.unsupportedGrades).toBe(1);
    expect(result.unsupportedGradeValues).toEqual(["IP"]);
    expect(result.missingCredits).toBe(1);
    expect(result.missingTitles).toBe(1);
    expect(
      result.candidates.map((candidate) => ({
        id: candidate.courseId,
        grade: candidate.grade,
        credits: candidate.credits,
        title: candidate.title,
        group: candidate.group,
        semester: candidate.semester,
        missingCredits: candidate.missingCredits,
        missingTitle: candidate.missingTitle,
      })),
    ).toEqual([
      {
        id: "CSE 201",
        grade: "A-",
        credits: 3,
        title: "Data Structures",
        group: "Other",
        semester: "Spring 2026",
        missingCredits: false,
        missingTitle: false,
      },
      {
        id: "CSE 210",
        grade: "C+",
        credits: 3,
        title: "Electronics I (IRAS row)",
        group: "Core Courses",
        semester: "Autumn 2026",
        missingCredits: false,
        missingTitle: false,
      },
      {
        id: "ENG 101",
        grade: "B",
        credits: 0,
        title: "",
        group: "Other",
        semester: "Spring 2027",
        missingCredits: true,
        missingTitle: true,
      },
    ]);
  });

  it("ignores W and I for gap counts but keeps them as graded history rows", () => {
    const bundle = validBundle();
    bundle.registeredCourses = [
      {
        courseId: "CSE 201",
        section: 1,
        semester: "Spring 2026",
        grade: "W",
        held: 0,
        attended: 0,
        classTime: "",
      },
      {
        courseId: "CSE 210",
        section: 1,
        semester: "Spring 2026",
        grade: "I",
        held: 0,
        attended: 0,
        classTime: "",
      },
    ];
    const result = buildIrasGradeCandidates(bundle);
    expect(result.candidates.map((c) => c.grade)).toEqual(["W", "I"]);
    expect(result.unsupportedGrades).toBe(0);
  });
});

describe("mergeIrasGrades", () => {
  const existing: CourseRecord[] = [
    {
      id: "manual-1",
      code: "CSE 210",
      title: "My manual title",
      credits: 3,
      grade: "D",
      group: "Other",
      semester: "Autumn 2026",
      source: "manual",
    },
    {
      id: "manual-2",
      code: "CSE 301",
      title: "Algorithms",
      credits: 3,
      grade: "B",
      group: "Core Courses",
      semester: "Spring 2027",
      source: "manual",
    },
  ];

  it("updates matching rows, preserves manual title/credits, fills gaps, and appends missing courses chronologically", () => {
    const bundle = validBundle();
    bundle.registeredCourses = [
      {
        courseId: "CSE 210",
        section: 1,
        semester: "Autumn 2026",
        grade: "C+",
        held: 0,
        attended: 0,
        classTime: "",
        courseName: "Electronics from IRAS",
        credits: 4,
        groupName: "Core Courses",
      },
      {
        courseId: "ENG 101",
        section: 1,
        semester: "Autumn 2025",
        grade: "A-",
        held: 0,
        attended: 0,
        classTime: "",
      },
      {
        courseId: "CSE 220",
        section: 1,
        semester: "Spring 2026",
        grade: "B+",
        held: 0,
        attended: 0,
        classTime: "",
        courseName: "Algorithms II",
        credits: 3,
        groupName: "Major",
      },
    ];
    const build = buildIrasGradeCandidates(bundle);
    const result = mergeIrasGrades(existing, build.candidates);
    expect(result.added).toBe(2);
    expect(result.updated).toBe(1);
    expect(result.records.map((record) => record.code)).toEqual([
      "ENG 101",
      "CSE 220",
      "CSE 210",
      "CSE 301",
    ]);
    expect(result.records.find((record) => record.code === "CSE 210")).toMatchObject({
      id: "manual-1",
      title: "My manual title",
      credits: 3,
      grade: "C+",
      group: "Core Courses",
      source: "iras",
    });
    expect(result.records.find((record) => record.code === "CSE 220")).toMatchObject({
      id: "iras-grade-CSE-220-SPRING-2026",
      title: "Algorithms II",
      credits: 3,
      grade: "B+",
      group: "Major",
      source: "iras",
    });
    expect(result.records.find((record) => record.code === "ENG 101")).toMatchObject({
      title: "",
      credits: 0,
      grade: "A-",
      group: "Other",
      source: "iras",
    });
  });

  it("is idempotent when the same candidates are merged twice", () => {
    const build = buildIrasGradeCandidates(validBundle());
    const once = mergeIrasGrades(existing, build.candidates);
    const twice = mergeIrasGrades(once.records, build.candidates);
    expect(twice.added).toBe(0);
    expect(twice.updated).toBe(1);
    expect(twice.records).toEqual(once.records);
  });
});

describe("replaceIrasGrades", () => {
  it("replaces old records cleanly in chronological order with unique IDs", () => {
    const records = replaceIrasGrades([
      {
        courseId: "CSE 210",
        title: "Electronics I",
        credits: 3,
        grade: "B+",
        group: "Core Courses",
        semester: "Autumn 2026",
        missingTitle: false,
        missingCredits: false,
      },
      {
        courseId: "ENG 101",
        title: "English",
        credits: 3,
        grade: "A-",
        group: "Foundation Courses",
        semester: "Spring 2025",
        missingTitle: false,
        missingCredits: false,
      },
      {
        courseId: "CSE 210",
        title: "Electronics I",
        credits: 3,
        grade: "A",
        group: "Core Courses",
        semester: "Autumn 2026",
        missingTitle: false,
        missingCredits: false,
      },
    ]);

    expect(records.map((record) => record.code)).toEqual([
      "ENG 101",
      "CSE 210",
      "CSE 210",
    ]);
    expect(records.every((record) => record.source === "iras")).toBe(true);
    expect(new Set(records.map((record) => record.id)).size).toBe(
      records.length,
    );
  });

  it("returns an empty array when the snapshot has no graded rows", () => {
    expect(replaceIrasGrades([])).toEqual([]);
  });
});

describe("replaceIrasAttendance", () => {
  it("replaces old attendance rows with the new IRAS candidates", () => {
    const records = replaceIrasAttendance([
      {
        courseId: "CSE 201",
        section: 1,
        semester: "Autumn 2026",
        title: "Data Structures",
        held: 10,
        attended: 8,
        classTime: "ST: 08:00-09:30",
        room: "BC6008",
        grade: "A",
      },
    ]);

    expect(records).toEqual([
      {
        id: "iras-att-CSE-201",
        code: "CSE 201",
        title: "Data Structures",
        held: 10,
        attended: 8,
        plannedTotal: 10,
        source: "iras",
        semester: "Autumn 2026",
        section: 1,
        room: "BC6008",
        classTime: "ST: 08:00-09:30",
        grade: "A",
      },
    ]);
  });
});
