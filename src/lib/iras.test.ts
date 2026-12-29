import { describe, expect, it } from "vitest";
import {
  IRAS_BUNDLE_SOURCE,
  IRAS_BUNDLE_VERSION,
  buildIrasAttendanceCandidates,
  irasBundleToSections,
  mergeIrasAttendance,
  parseIrasBridgeBundle,
  selectCurrentRegisteredCourses,
  summarizeIrasBundle,
  type IrasBridgeBundle,
} from "./iras";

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
      creditsEarned: "12",
      creditsForGpa: "12",
      doneCredit: "12",
      minRequirement: "9",
      maxRequirement: "9",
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

    const wrongVersion = { ...validBundle(), version: 2 };
    expect(parseIrasBridgeBundle(wrongVersion).ok).toBe(false);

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
    const raw = {
      ...validBundle(),
      password: "secret",
      token: "secret",
      offeredSections: [
        {
          ...validBundle().offeredSections[0],
          studentId: "123456",
          nid: "0000000000",
          grade: "A",
          gp: 4,
          extra: "drop me",
        },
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
    expect(JSON.stringify(result.bundle)).not.toContain("secret");
    expect(JSON.stringify(result.bundle)).not.toContain("123456");
    expect(JSON.stringify(result.bundle)).not.toContain("drop me");
  });

  it("skips rows without required identifiers and reports warnings", () => {
    const raw = {
      ...validBundle(),
      offeredSections: [
        validBundle().offeredSections[0],
        { courseName: "No code" },
        "not an object",
      ],
      registeredCourses: [{ grade: "A" }],
      catalogue: [{ groupName: "" }],
      capturedAt: "not-a-date",
    };
    const result = parseIrasBridgeBundle(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.bundle.offeredSections).toHaveLength(1);
    expect(result.bundle.registeredCourses).toHaveLength(0);
    expect(result.bundle.catalogue).toHaveLength(0);
    expect(result.warnings.join(" ")).toContain("offeredSections: skipped 2 rows");
    expect(result.warnings.join(" ")).toContain("capturedAt");
    expect(Number.isNaN(new Date(result.bundle.capturedAt).getTime())).toBe(false);
  });

  it("sanitizes numeric fields and clamps attended to held", () => {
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
  it("counts sections, courses, open seats, unknown times, advisors and groups", () => {
    const summary = summarizeIrasBundle(validBundle());
    expect(summary).toMatchObject({
      offeredSections: 2,
      uniqueCourses: 2,
      openSections: 1,
      unknownTimeSections: 1,
      registeredCourses: 1,
      catalogueRows: 1,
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
    },
    {
      courseId: "CSE 210",
      section: 1,
      semester: "Autumn 2026",
      grade: "C+",
      held: 14,
      attended: 7,
      classTime: "MW: 11:20-12:50",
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
    },
    {
      courseId: "CSE 201",
      section: 2,
      semester: "Spring 2027",
      grade: "",
      held: 10,
      attended: 6,
      classTime: "MW: 08:00-09:30",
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
});

describe("selectCurrentRegisteredCourses", () => {
  it("keeps blank-grade rows and the latest row per course", () => {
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
});

describe("buildIrasAttendanceCandidates", () => {
  it("maps in-progress rows, fills titles from offered sections, and reports gaps", () => {
    const { candidates, skipped } = buildIrasAttendanceCandidates(currentBundle());
    expect(skipped).toBe(2);
    expect(candidates).toEqual([
      {
        courseId: "CSE 201",
        title: "Data Structures",
        held: 10,
        attended: 6,
        semester: "Spring 2027",
        section: 2,
        classTime: "MW: 08:00-09:30",
      },
      {
        courseId: "PHY 101",
        title: "",
        held: 8,
        attended: 8,
        semester: "Spring 2027",
        section: 1,
        classTime: "MW: 08:00-09:30",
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
      held: 10,
      attended: 6,
      plannedTotal: 30,
      source: "iras",
    });
    expect(result.records[1]).toMatchObject({
      id: "iras-att-PHY-101",
      code: "PHY 101",
      title: "Untitled course (add title yourself)",
      held: 8,
      attended: 8,
      plannedTotal: 8,
      source: "iras",
    });
  });
});
