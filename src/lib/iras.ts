import { parseTime, type Section } from "./routine";

export const IRAS_BUNDLE_SOURCE = "iub-genex-bridge";
export const IRAS_BUNDLE_VERSION = 1;
export const IRAS_BUNDLE_MAX_ROWS = 5000;

export type IrasOfferedSection = {
  courseId: string;
  courseName: string;
  credits: number;
  section: number;
  time: string;
  faculty: string;
  seats: number;
  semester: string;
};

export type IrasRegisteredCourse = {
  courseId: string;
  section: number | null;
  semester: string;
  grade: string;
  held: number | null;
  attended: number | null;
  classTime: string;
};

export type IrasCatalogueRow = {
  groupName: string;
  courseType: string;
  advisorName: string;
  creditsEarned: string;
  creditsForGpa: string;
  doneCredit: string;
  minRequirement: string;
  maxRequirement: string;
};

export type IrasBridgeBundle = {
  source: typeof IRAS_BUNDLE_SOURCE;
  version: typeof IRAS_BUNDLE_VERSION;
  capturedAt: string;
  offeredSections: IrasOfferedSection[];
  registeredCourses: IrasRegisteredCourse[];
  catalogue: IrasCatalogueRow[];
};

export type IrasBundleParseResult =
  | { ok: true; bundle: IrasBridgeBundle; warnings: string[] }
  | { ok: false; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, max = 120): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanNumber(value: unknown, fallback = 0): number {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
}

function cleanNullableInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.trunc(parsed));
}

function cleanOfferedRow(row: unknown): IrasOfferedSection | null {
  if (!isRecord(row)) return null;
  const courseId = cleanText(row.courseId, 32).toUpperCase();
  if (!courseId) return null;
  return {
    courseId,
    courseName: cleanText(row.courseName, 120),
    credits: Math.min(60, Math.max(0, cleanNumber(row.credits))),
    section: Math.max(0, Math.trunc(cleanNumber(row.section))),
    time: cleanText(row.time, 60),
    faculty: cleanText(row.faculty, 80),
    seats: Math.max(0, Math.trunc(cleanNumber(row.seats))),
    semester: cleanText(row.semester, 40),
  };
}

function cleanRegisteredRow(row: unknown): IrasRegisteredCourse | null {
  if (!isRecord(row)) return null;
  const courseId = cleanText(row.courseId, 32).toUpperCase();
  if (!courseId) return null;
  const held = cleanNullableInt(row.held);
  const attended = cleanNullableInt(row.attended);
  return {
    courseId,
    section: cleanNullableInt(row.section),
    semester: cleanText(row.semester, 40),
    grade: cleanText(row.grade, 4).toUpperCase(),
    held,
    attended:
      attended !== null && held !== null ? Math.min(attended, held) : attended,
    classTime: cleanText(row.classTime, 60),
  };
}

function cleanCatalogueRow(row: unknown): IrasCatalogueRow | null {
  if (!isRecord(row)) return null;
  const cleaned: IrasCatalogueRow = {
    groupName: cleanText(row.groupName, 80),
    courseType: cleanText(row.courseType, 60),
    advisorName: cleanText(row.advisorName, 80),
    creditsEarned: cleanText(row.creditsEarned, 12),
    creditsForGpa: cleanText(row.creditsForGpa, 12),
    doneCredit: cleanText(row.doneCredit, 12),
    minRequirement: cleanText(row.minRequirement, 12),
    maxRequirement: cleanText(row.maxRequirement, 12),
  };
  const hasContent = Object.values(cleaned).some((value) => value !== "");
  return hasContent ? cleaned : null;
}

export function parseIrasBridgeBundle(input: unknown): IrasBundleParseResult {
  if (!isRecord(input)) {
    return { ok: false, errors: ["The file is not a JSON object."] };
  }

  const errors: string[] = [];
  if (input.source !== IRAS_BUNDLE_SOURCE) {
    errors.push("This is not an IUB Genex Bridge export (wrong or missing source).");
  }
  if (input.version !== IRAS_BUNDLE_VERSION) {
    errors.push(
      `Unsupported bridge export version. Expected version ${IRAS_BUNDLE_VERSION}; update the extension or app and try again.`,
    );
  }

  const offeredRows = Array.isArray(input.offeredSections)
    ? input.offeredSections
    : null;
  const registeredRows = Array.isArray(input.registeredCourses)
    ? input.registeredCourses
    : null;
  const catalogueRows = Array.isArray(input.catalogue)
    ? input.catalogue
    : null;

  if (!offeredRows) errors.push("offeredSections must be a list.");
  if (!registeredRows) errors.push("registeredCourses must be a list.");
  if (!catalogueRows) errors.push("catalogue must be a list.");
  if (errors.length > 0 || !offeredRows || !registeredRows || !catalogueRows) {
    return { ok: false, errors };
  }

  const warnings: string[] = [];

  const rawCapturedAt = cleanText(input.capturedAt, 40);
  const capturedAt =
    rawCapturedAt && !Number.isNaN(new Date(rawCapturedAt).getTime())
      ? rawCapturedAt
      : new Date().toISOString();
  if (rawCapturedAt !== capturedAt) {
    warnings.push("capturedAt was missing or invalid; used the import time instead.");
  }

  function takeRows(rows: unknown[], label: string): unknown[] {
    if (rows.length <= IRAS_BUNDLE_MAX_ROWS) return rows;
    warnings.push(
      `${label}: kept the first ${IRAS_BUNDLE_MAX_ROWS} rows (${rows.length} supplied).`,
    );
    return rows.slice(0, IRAS_BUNDLE_MAX_ROWS);
  }

  function collect<T>(
    rows: unknown[],
    label: string,
    clean: (row: unknown) => T | null,
  ): T[] {
    const result: T[] = [];
    let skipped = 0;
    for (const row of rows) {
      const cleaned = clean(row);
      if (cleaned) result.push(cleaned);
      else skipped += 1;
    }
    if (skipped > 0) {
      warnings.push(`${label}: skipped ${skipped} row${skipped === 1 ? "" : "s"} without a course code.`);
    }
    return result;
  }

  const offeredSections = collect(
    takeRows(offeredRows, "offeredSections"),
    "offeredSections",
    cleanOfferedRow,
  );
  const registeredCourses = collect(
    takeRows(registeredRows, "registeredCourses"),
    "registeredCourses",
    cleanRegisteredRow,
  );
  const catalogue = collect(
    takeRows(catalogueRows, "catalogue"),
    "catalogue",
    cleanCatalogueRow,
  );

  return {
    ok: true,
    bundle: {
      source: IRAS_BUNDLE_SOURCE,
      version: IRAS_BUNDLE_VERSION,
      capturedAt,
      offeredSections,
      registeredCourses,
      catalogue,
    },
    warnings,
  };
}

function inferKind(courseId: string, courseName: string): "Theory" | "Lab" {
  const compact = courseId.replace(/\s+/g, "").toUpperCase();
  return compact.endsWith("L") || /\blab\b/i.test(courseName) ? "Lab" : "Theory";
}

export function irasBundleToSections(bundle: IrasBridgeBundle): Section[] {
  return bundle.offeredSections.map((row, index) => ({
    id: `iras-${row.courseId}-${row.section}-${index}`,
    courseId: row.courseId,
    courseName: row.courseName || row.courseId,
    section: row.section,
    credit: row.credits,
    time: row.time,
    faculty: row.faculty || "Faculty TBA",
    seats: row.seats,
    kind: inferKind(row.courseId, row.courseName),
  }));
}

export type IrasBundleSummary = {
  offeredSections: number;
  uniqueCourses: number;
  openSections: number;
  unknownTimeSections: number;
  registeredCourses: number;
  catalogueRows: number;
  advisors: string[];
  groups: string[];
};

export function summarizeIrasBundle(bundle: IrasBridgeBundle): IrasBundleSummary {
  const courseIds = new Set<string>();
  const advisors = new Set<string>();
  const groups = new Set<string>();
  let openSections = 0;
  let unknownTimeSections = 0;

  for (const section of bundle.offeredSections) {
    courseIds.add(section.courseId);
    if (section.seats > 0) openSections += 1;
    if (parseTime(section.time) === null) unknownTimeSections += 1;
  }
  for (const row of bundle.catalogue) {
    if (row.advisorName) advisors.add(row.advisorName);
    if (row.groupName) groups.add(row.groupName);
  }

  return {
    offeredSections: bundle.offeredSections.length,
    uniqueCourses: courseIds.size,
    openSections,
    unknownTimeSections,
    registeredCourses: bundle.registeredCourses.length,
    catalogueRows: bundle.catalogue.length,
    advisors: Array.from(advisors).sort((a, b) => a.localeCompare(b)),
    groups: Array.from(groups).sort((a, b) => a.localeCompare(b)),
  };
}
