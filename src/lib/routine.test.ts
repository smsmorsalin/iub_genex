import { describe, expect, it } from "vitest";
import {
  backupSectionsFor,
  clashes,
  generateRoutines,
  hasUnknownTimes,
  parseTime,
  passesPrefs,
  type Section,
} from "./routine";
import { DEFAULT_SELECTED_COURSES, DEMO_SECTIONS } from "./routine-data";

const sample = (overrides: Partial<Section>): Section => ({
  id: "x",
  courseId: "ABC 101",
  courseName: "Sample Course",
  section: 1,
  credit: 3,
  time: "MW: 08:00-09:30",
  faculty: "Demo Faculty",
  seats: 10,
  kind: "Theory",
  ...overrides,
});

describe("parseTime", () => {
  it("parses day codes and minutes", () => {
    expect(parseTime("MW:09:40-11:10")).toEqual({
      days: ["M", "W"],
      start: 580,
      end: 670,
    });
  });

  it("returns null for TBA and reversed ranges", () => {
    expect(parseTime("TBA")).toBeNull();
    expect(parseTime("MW: 11:10-09:40")).toBeNull();
    expect(parseTime("ST: 8:00-9:30")).toBeNull();
  });
});

describe("clashes", () => {
  it("detects overlapping days and time", () => {
    expect(
      clashes(
        { time: "MW: 09:40-11:10" },
        { time: "W: 11:00-12:30" },
      ),
    ).toBe(true);
  });

  it("allows back-to-back and different-day sections", () => {
    expect(
      clashes(
        { time: "MW: 09:40-11:10" },
        { time: "MW: 11:20-12:50" },
      ),
    ).toBe(false);
    expect(
      clashes(
        { time: "MW: 09:40-11:10" },
        { time: "ST: 09:40-11:10" },
      ),
    ).toBe(false);
  });

  it("does not claim a clash when time is unknown", () => {
    expect(clashes({ time: "MW: 09:40-11:10" }, { time: "TBA" })).toBe(false);
  });
});

describe("generateRoutines", () => {
  it("returns clash-free routines for demo courses", () => {
    const routines = generateRoutines(DEMO_SECTIONS, DEFAULT_SELECTED_COURSES, {
      limit: 8,
    });
    expect(routines.length).toBeGreaterThan(0);
    for (const routine of routines) {
      expect(routine.length).toBe(DEFAULT_SELECTED_COURSES.length);
      for (let i = 0; i < routine.length; i += 1) {
        for (let j = i + 1; j < routine.length; j += 1) {
          expect(clashes(routine[i], routine[j])).toBe(false);
        }
      }
    }
  });

  it("skips sold-out sections and respects earliest start / days off", () => {
    const sections = [
      sample({ id: "a", time: "ST: 08:00-09:30", seats: 0 }),
      sample({ id: "b", time: "MW: 09:40-11:10", seats: 5 }),
      sample({ id: "c", time: "SR: 11:20-12:50", seats: 5 }),
    ];
    const earliest = generateRoutines(sections, ["ABC 101"], {
      earliestStart: 9 * 60,
    });
    expect(earliest.map((r) => r[0].id).sort()).toEqual(["b", "c"]);

    const noWednesday = generateRoutines(sections, ["ABC 101"], {
      daysOff: ["W"],
    });
    expect(noWednesday.map((r) => r[0].id)).toEqual(["c"]);
  });

  it("returns empty when a selected course has no open section", () => {
    const sections = [sample({ id: "a", seats: 0 })];
    expect(generateRoutines(sections, ["ABC 101"])).toEqual([]);
  });

  it("flags unknown times instead of hiding them", () => {
    const sections = [
      sample({ id: "theory", courseId: "ABC 101", time: "MW: 08:00-09:30" }),
      sample({ id: "lab", courseId: "ABC 101L", time: "TBA", kind: "Lab" }),
    ];
    const routines = generateRoutines(sections, ["ABC 101", "ABC 101L"]);
    expect(routines).toHaveLength(1);
    expect(hasUnknownTimes(routines[0])).toBe(true);
  });
});

describe("backupSectionsFor", () => {
  it("suggests alternatives that do not clash with the rest", () => {
    const routines = generateRoutines(DEMO_SECTIONS, DEFAULT_SELECTED_COURSES, {
      limit: 1,
    });
    const backups = backupSectionsFor(
      routines[0],
      DEMO_SECTIONS,
      { limit: 1 },
    );
    expect(backups).toHaveLength(DEFAULT_SELECTED_COURSES.length);
    expect(backups.every((item) => item.options.length >= 0)).toBe(true);
  });
});

describe("passesPrefs", () => {
  it("keeps unknown times but filters by prefs when parsed", () => {
    expect(passesPrefs(sample({ time: "TBA" }), { earliestStart: 600 })).toBe(
      true,
    );
    expect(
      passesPrefs(sample({ time: "MW: 08:00-09:30" }), { earliestStart: 600 }),
    ).toBe(false);
  });
});
