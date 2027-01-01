import type { AttendanceRecord } from "./attendance";
import {
  GRADE_VALUES,
  normalizeCourseCode,
  semesterSortKey,
  sortRecordsChronologically,
  type CourseGroup,
  type CourseRecord,
  type GradeValue,
} from "./grades";
import { parseTime, type Section } from "./routine";

export const IRAS_BUNDLE_SOURCE = "iub-genex-bridge";
export const IRAS_BUNDLE_VERSION = 2;
export const IRAS_BUNDLE_SUPPORTED_VERSIONS = [1, 2] as const;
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
  room?: string;
  courseName?: string;
  credits?: number;
  groupName?: string;
};

export type IrasCatalogueRow = {
  groupName: string;
  courseType: string;
  advisorName: string;
  creditsAttempted: string;
  creditsEarned: string;
  creditsForGpa: string;
  doneCredit: string;
  minRequirement: string;
  maxRequirement: string;
};

export type IrasCourseGroupCredit = {
  courseGroupId: string;
  courseGroupName: string;
  groupCreditEarned: number | null;
  totalCreditEarned: number | null;
  waivedCredit: number | null;
};

export type IrasPrerequisite = {
  courseId: string;
  preReqCourseId: string;
  courseName: string;
  groupId: string;
  grade: string;
  gradePoint: number | null;
};

export type IrasCatalogCourse = {
  courseId: string;
  courseName: string;
  credits: number;
  groupName: string;
};

export type IrasBridgeProfile = {
  studentName: string;
  studentId: string;
};

export type IrasBridgeBundle = {
  source: typeof IRAS_BUNDLE_SOURCE;
  version: typeof IRAS_BUNDLE_VERSION;
  capturedAt: string;
  profile?: IrasBridgeProfile;
  offeredSections: IrasOfferedSection[];
  registeredCourses: IrasRegisteredCourse[];
  catalogue: IrasCatalogueRow[];
  courseGroupCredits: IrasCourseGroupCredit[];
  prerequisites: IrasPrerequisite[];
  catalogCourses: IrasCatalogCourse[];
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

function cleanProfileText(value: unknown, max: number): string {
  return typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
    : "";
}

function cleanProfile(input: unknown): IrasBridgeProfile | null {
  if (!isRecord(input)) return null;
  const studentName = cleanProfileText(input.studentName, 80);
  const studentId = cleanProfileText(input.studentId, 32);
  if (!studentName && !studentId) return null;
  return { studentName, studentId };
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

function cleanNullableNumber(
  value: unknown,
  min: number,
  max: number,
): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(parsed)) return null;
  return Math.min(max, Math.max(min, parsed));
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
  const cleaned: IrasRegisteredCourse = {
    courseId,
    section: cleanNullableInt(row.section),
    semester: cleanText(row.semester, 40),
    grade: cleanText(row.grade, 4).toUpperCase(),
    held,
    attended:
      attended !== null && held !== null ? Math.min(attended, held) : attended,
    classTime: cleanText(row.classTime, 60),
    room: cleanText(row.room, 32),
  };
  const courseName = cleanText(row.courseName, 120);
  if (courseName) cleaned.courseName = courseName;
  const credits = cleanNumber(row.credits, Number.NaN);
  if (Number.isFinite(credits) && credits > 0) {
    cleaned.credits = Math.min(60, credits);
  }
  const groupName = cleanText(row.groupName, 80);
  if (groupName) cleaned.groupName = groupName;
  return cleaned;
}

function cleanCatalogueRow(row: unknown): IrasCatalogueRow | null {
  if (!isRecord(row)) return null;
  const cleaned: IrasCatalogueRow = {
    groupName: cleanText(row.groupName, 80),
    courseType: cleanText(row.courseType, 60),
    advisorName: cleanText(row.advisorName, 80),
    creditsAttempted: cleanText(row.creditsAttempted, 12),
    creditsEarned: cleanText(row.creditsEarned, 12),
    creditsForGpa: cleanText(row.creditsForGpa, 12),
    doneCredit: cleanText(row.doneCredit, 12),
    minRequirement: cleanText(row.minRequirement, 12),
    maxRequirement: cleanText(row.maxRequirement, 12),
  };
  const hasContent = Object.values(cleaned).some((value) => value !== "");
  return hasContent ? cleaned : null;
}

function cleanCourseGroupCreditRow(
  row: unknown,
): IrasCourseGroupCredit | null {
  if (!isRecord(row)) return null;
  const courseGroupId = cleanText(row.courseGroupId, 32);
  const courseGroupName = cleanText(row.courseGroupName, 80);
  if (!courseGroupId && !courseGroupName) return null;
  return {
    courseGroupId,
    courseGroupName,
    groupCreditEarned: cleanNullableNumber(row.groupCreditEarned, 0, 500),
    totalCreditEarned: cleanNullableNumber(row.totalCreditEarned, 0, 500),
    waivedCredit: cleanNullableNumber(row.waivedCredit, 0, 500),
  };
}

function cleanPrerequisiteRow(row: unknown): IrasPrerequisite | null {
  if (!isRecord(row)) return null;
  const courseId = cleanText(row.courseId, 32).toUpperCase();
  const preReqCourseId = cleanText(row.preReqCourseId, 32).toUpperCase();
  if (!courseId || !preReqCourseId) return null;
  return {
    courseId,
    preReqCourseId,
    courseName: cleanText(row.courseName, 120),
    groupId: cleanText(row.groupId, 32),
    grade: cleanText(row.grade, 4).toUpperCase(),
    gradePoint: cleanNullableNumber(row.gradePoint, 0, 4),
  };
}

function cleanCatalogCourseRow(row: unknown): IrasCatalogCourse | null {
  if (!isRecord(row)) return null;
  const courseId = cleanText(row.courseId, 32).toUpperCase();
  if (!courseId) return null;
  return {
    courseId,
    courseName: cleanText(row.courseName, 120),
    credits: Math.min(60, Math.max(0, cleanNumber(row.credits))),
    groupName: cleanText(row.groupName, 80),
  };
}

export function parseIrasBridgeBundle(input: unknown): IrasBundleParseResult {
  if (!isRecord(input)) {
    return { ok: false, errors: ["The file is not a JSON object."] };
  }

  const errors: string[] = [];
  if (input.source !== IRAS_BUNDLE_SOURCE) {
    errors.push("This is not an IUB Genex Bridge export (wrong or missing source).");
  }
  const version = input.version;
  if (
    version !== 1 &&
    version !== 2
  ) {
    errors.push(
      `Unsupported bridge export version. Expected version ${IRAS_BUNDLE_VERSION} (or an older supported version); update the extension or app and try again.`,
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

  function readOptionalRows(key: string): unknown[] | null {
    const value = (input as Record<string, unknown>)[key];
    if (value === undefined) {
      if (version === 2) warnings.push(`${key} was missing; treated as empty.`);
      return [];
    }
    if (!Array.isArray(value)) {
      errors.push(`${key} must be a list.`);
      return null;
    }
    return value;
  }

  const courseGroupCreditRows = readOptionalRows("courseGroupCredits");
  const prerequisiteRows = readOptionalRows("prerequisites");
  const catalogCourseRows = readOptionalRows("catalogCourses");
  if (errors.length > 0) return { ok: false, errors };

  const rawCapturedAt = cleanText(input.capturedAt, 40);
  const capturedAt =
    rawCapturedAt && !Number.isNaN(new Date(rawCapturedAt).getTime())
      ? rawCapturedAt
      : new Date().toISOString();
  if (rawCapturedAt !== capturedAt) {
    warnings.push("capturedAt was missing or invalid; used the import time instead.");
  }

  const profile = cleanProfile(input.profile);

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
      warnings.push(`${label}: skipped ${skipped} row${skipped === 1 ? "" : "s"} without required fields.`);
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
  const courseGroupCredits = collect(
    takeRows(courseGroupCreditRows ?? [], "courseGroupCredits"),
    "courseGroupCredits",
    cleanCourseGroupCreditRow,
  );
  const prerequisites = collect(
    takeRows(prerequisiteRows ?? [], "prerequisites"),
    "prerequisites",
    cleanPrerequisiteRow,
  );
  const catalogCourses = collect(
    takeRows(catalogCourseRows ?? [], "catalogCourses"),
    "catalogCourses",
    cleanCatalogCourseRow,
  );

  return {
    ok: true,
    bundle: {
      source: IRAS_BUNDLE_SOURCE,
      version: IRAS_BUNDLE_VERSION,
      capturedAt,
      ...(profile ? { profile } : {}),
      offeredSections,
      registeredCourses,
      catalogue,
      courseGroupCredits,
      prerequisites,
      catalogCourses,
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

export type IrasAttendanceCandidate = {
  courseId: string;
  title: string;
  held: number;
  attended: number;
  semester: string;
  section: number | null;
  classTime: string;
  room: string;
  grade: string;
};

export type IrasAttendanceSemesterOption = {
  semester: string;
  courseCount: number;
};

// IRAS registered-course rows include one extra class in the held/total count
// (for example, IRAS reports 33/35 for 33 attended out of 34 held classes).
// Subtract that extra class from held only; attended is already correct.
const IRAS_ATTENDANCE_EXTRA_HELD = 1;

function adjustedIrasAttendanceCounts(
  row: IrasRegisteredCourse,
): { held: number; attended: number } | null {
  if (row.held === null || row.attended === null) return null;
  const held = Math.max(0, row.held - IRAS_ATTENDANCE_EXTRA_HELD);
  if (held <= 0) return null;
  return { held, attended: Math.min(row.attended, held) };
}

function hasUsableAttendanceCounts(row: IrasRegisteredCourse): boolean {
  return adjustedIrasAttendanceCounts(row) !== null;
}

function compareSemesterKeys(
  a: [number, number],
  b: [number, number],
): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  return a[1] - b[1];
}

function dedupeSemesterRows(
  rows: IrasRegisteredCourse[],
): IrasRegisteredCourse[] {
  // One row per course inside one semester. Prefer a row that has actual
  // class counts; otherwise keep the later row (latest attempt).
  const byCourse = new Map<string, IrasRegisteredCourse>();
  for (const row of rows) {
    const key = normalizeCourseCode(row.courseId);
    const existing = byCourse.get(key);
    if (!existing) {
      byCourse.set(key, row);
      continue;
    }
    const rowUsable = hasUsableAttendanceCounts(row);
    const existingUsable = hasUsableAttendanceCounts(existing);
    if (rowUsable || !existingUsable) byCourse.set(key, row);
  }
  return Array.from(byCourse.values());
}

/**
 * Lists registered semesters that have at least one course with usable class
 * counts, newest first. Used by the Attendance semester/year pickers.
 */
export function listIrasAttendanceSemesters(
  bundle: IrasBridgeBundle,
): IrasAttendanceSemesterOption[] {
  const bySemester = new Map<
    string,
    { semester: string; courses: Set<string> }
  >();
  for (const row of bundle.registeredCourses) {
    if (!hasUsableAttendanceCounts(row)) continue;
    const semester = row.semester.trim() || "Unknown semester";
    const key = semester.toLowerCase();
    let entry = bySemester.get(key);
    if (!entry) {
      entry = { semester, courses: new Set() };
      bySemester.set(key, entry);
    }
    entry.courses.add(normalizeCourseCode(row.courseId));
  }
  return Array.from(bySemester.values())
    .map((entry) => ({
      semester: entry.semester,
      courseCount: entry.courses.size,
    }))
    .sort((a, b) => {
      const keyA = semesterSortKey(a.semester);
      const keyB = semesterSortKey(b.semester);
      if (keyA[0] !== keyB[0]) return keyB[0] - keyA[0];
      if (keyA[1] !== keyB[1]) return keyB[1] - keyA[1];
      return a.semester.localeCompare(b.semester);
    });
}

/**
 * Selects registered rows for a requested semester, or from the latest
 * semester that has class counts when none is requested. IRAS returns every
 * registered semester (often unordered, with graded rows and repeated
 * attempts), so selecting only "in-progress" rows or overwriting by course
 * across semesters can mix attempts or return nothing. Graded rows from the
 * chosen semester are valid attendance history and stay eligible.
 */
export function selectCurrentRegisteredCourses(
  bundle: IrasBridgeBundle,
  requestedSemester?: string,
): IrasRegisteredCourse[] {
  const rows = bundle.registeredCourses;
  if (rows.length === 0) return [];

  const requested = requestedSemester?.trim().toLowerCase() ?? "";
  if (requested) {
    const matches = rows.filter(
      (row) => row.semester.trim().toLowerCase() === requested,
    );
    if (matches.length > 0) return dedupeSemesterRows(matches);
  }

  const rowsWithCounts = rows.filter(hasUsableAttendanceCounts);
  const pool = rowsWithCounts.length > 0 ? rowsWithCounts : rows;

  let latestKey = semesterSortKey(pool[0].semester || "Unknown semester");
  for (const row of pool.slice(1)) {
    const key = semesterSortKey(row.semester || "Unknown semester");
    if (compareSemesterKeys(key, latestKey) > 0) latestKey = key;
  }

  const latestRows = rows.filter((row) =>
    compareSemesterKeys(
      semesterSortKey(row.semester || "Unknown semester"),
      latestKey,
    ) === 0,
  );
  return dedupeSemesterRows(latestRows);
}

/**
 * Builds attendance candidates for one registered semester (defaults to the
 * latest semester with class counts). Title is filled from the registered
 * row, the program course catalog, or the offered snapshot when available.
 */
export function buildIrasAttendanceCandidates(
  bundle: IrasBridgeBundle,
  requestedSemester?: string,
): {
  candidates: IrasAttendanceCandidate[];
  skipped: number;
  missingTitles: number;
  semester: string;
} {
  const offeredTitles = new Map<string, string>();
  for (const section of bundle.offeredSections) {
    if (section.courseName && !offeredTitles.has(section.courseId)) {
      offeredTitles.set(section.courseId, section.courseName);
    }
  }
  const catalogTitles = new Map<string, string>();
  for (const course of bundle.catalogCourses) {
    if (course.courseName && !catalogTitles.has(course.courseId)) {
      catalogTitles.set(course.courseId, course.courseName);
    }
  }

  const candidates: IrasAttendanceCandidate[] = [];
  const selected = selectCurrentRegisteredCourses(bundle, requestedSemester);
  const semester = selected.find((row) => row.semester)?.semester ?? "";
  let skipped = 0;
  let missingTitles = 0;

  for (const row of selected) {
    const counts = adjustedIrasAttendanceCounts(row);
    if (!counts) {
      skipped += 1;
      continue;
    }
    const title =
      row.courseName ||
      catalogTitles.get(row.courseId) ||
      offeredTitles.get(row.courseId) ||
      "";
    if (!title) missingTitles += 1;
    candidates.push({
      courseId: row.courseId,
      title,
      held: counts.held,
      attended: counts.attended,
      semester: row.semester,
      section: row.section,
      classTime: row.classTime,
      room: row.room ?? "",
      grade: row.grade,
    });
  }

  return { candidates, skipped, missingTitles, semester };
}

function attendanceMetaFromCandidate(candidate: IrasAttendanceCandidate) {
  return {
    semester: candidate.semester,
    section: candidate.section,
    room: candidate.room,
    classTime: candidate.classTime,
    grade: candidate.grade,
  };
}

export function replaceIrasAttendance(
  candidates: IrasAttendanceCandidate[],
): AttendanceRecord[] {
  const seen = new Set<string>();
  return candidates.map((candidate) => {
    const key = candidate.courseId.trim().toUpperCase();
    const baseId = `iras-att-${key.replace(/[^A-Z0-9]+/g, "-")}`;
    let id = baseId;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    seen.add(id);
    return {
      id,
      code: candidate.courseId,
      title: candidate.title || "Untitled course (add title yourself)",
      held: candidate.held,
      attended: candidate.attended,
      plannedTotal: Math.max(candidate.held, 1),
      source: "iras" as const,
      ...attendanceMetaFromCandidate(candidate),
    };
  });
}

export function mergeIrasAttendance(
  existing: AttendanceRecord[],
  candidates: IrasAttendanceCandidate[],
): { records: AttendanceRecord[]; added: number; updated: number } {
  const records = existing.map((record) => ({ ...record }));
  const indexByCode = new Map<string, number>();
  records.forEach((record, index) => {
    indexByCode.set(normalizeCourseCode(record.code), index);
  });

  let added = 0;
  let updated = 0;

  for (const candidate of candidates) {
    const key = normalizeCourseCode(candidate.courseId);
    const idPart = candidate.courseId
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "-");
    const existingIndex = indexByCode.get(key);
    if (existingIndex !== undefined) {
      const current = records[existingIndex];
      records[existingIndex] = {
        ...current,
        title: current.title || candidate.title,
        held: candidate.held,
        attended: candidate.attended,
        plannedTotal: Math.max(current.plannedTotal, candidate.held, 1),
        source: "iras",
        ...attendanceMetaFromCandidate(candidate),
      };
      updated += 1;
      continue;
    }

    records.push({
      id: `iras-att-${idPart}`,
      code: candidate.courseId,
      title: candidate.title || "Untitled course (add title yourself)",
      held: candidate.held,
      attended: candidate.attended,
      plannedTotal: Math.max(candidate.held, 1),
      source: "iras",
      ...attendanceMetaFromCandidate(candidate),
    });
    indexByCode.set(key, records.length - 1);
    added += 1;
  }

  return { records, added, updated };
}

const GRADE_VALUE_SET = new Set<string>(GRADE_VALUES);

export function mapToCourseGroup(rawName: string): CourseGroup {
  const lower = rawName.trim().toLowerCase();
  if (!lower) return "Other";
  if (lower.includes("foundation")) return "Foundation Courses";
  if (lower.includes("core")) return "Core Courses";
  if (lower.includes("major")) return "Major";
  if (lower.includes("minor")) return "Minor";
  if (lower.includes("elective")) return "Elective";
  return "Other";
}

export type IrasGradeCandidate = {
  courseId: string;
  title: string;
  credits: number;
  grade: GradeValue;
  group: CourseGroup;
  semester: string;
  missingCredits: boolean;
  missingTitle: boolean;
};

export type IrasGradeBuildResult = {
  candidates: IrasGradeCandidate[];
  pending: number;
  unsupportedGrades: number;
  unsupportedGradeValues: string[];
  missingCredits: number;
  missingTitles: number;
};

export type IrasCurrentCourseCandidate = {
  courseId: string;
  title: string;
  credits: number;
  grade: GradeValue | "";
  semester: string;
};

/**
 * Builds course rows from every registration in the newest semester, including
 * rows whose grades have already posted. The CGPA page decides whether a posted
 * grade is already represented in the saved transcript or needs adding.
 */
export function buildIrasCurrentCourseCandidates(
  bundle: IrasBridgeBundle,
): { candidates: IrasCurrentCourseCandidate[]; semester: string } {
  if (bundle.registeredCourses.length === 0) {
    return { candidates: [], semester: "" };
  }

  let latestKey = semesterSortKey(
    bundle.registeredCourses[0].semester || "Unknown semester",
  );
  for (const row of bundle.registeredCourses.slice(1)) {
    const key = semesterSortKey(row.semester || "Unknown semester");
    if (compareSemesterKeys(key, latestKey) > 0) latestKey = key;
  }

  const latestRows = dedupeSemesterRows(
    bundle.registeredCourses.filter(
      (row) =>
        compareSemesterKeys(
          semesterSortKey(row.semester || "Unknown semester"),
          latestKey,
        ) === 0,
    ),
  );
  const catalogByCourse = new Map(
    bundle.catalogCourses.map((course) => [
      normalizeCourseCode(course.courseId),
      course,
    ]),
  );
  const offeredByCourse = new Map<string, IrasOfferedSection>();
  for (const section of bundle.offeredSections) {
    const key = normalizeCourseCode(section.courseId);
    if (key && !offeredByCourse.has(key)) offeredByCourse.set(key, section);
  }

  const candidates = latestRows.flatMap((row) => {
    const grade = row.grade.trim().toUpperCase();
    const candidateGrade: GradeValue | "" = GRADE_VALUES.includes(grade as GradeValue)
      ? (grade as GradeValue)
      : "";

    const key = normalizeCourseCode(row.courseId);
    const catalog = catalogByCourse.get(key);
    const offered = offeredByCourse.get(key);
    const rowCredits = Number(row.credits);
    const credits =
      Number.isFinite(rowCredits) && rowCredits > 0
        ? rowCredits
        : catalog && catalog.credits > 0
          ? catalog.credits
          : offered?.credits ?? 0;

    return [
      {
        courseId: row.courseId,
        title:
          row.courseName || catalog?.courseName || offered?.courseName || "",
        credits,
        grade: candidateGrade,
        semester: row.semester || "Unknown semester",
      },
    ];
  });

  return {
    candidates,
    semester: latestRows.find((row) => row.semester)?.semester ?? "",
  };
}

/**
 * Maps graded registered rows into local transcript rows. Credits and titles
 * come from the row itself, the program course catalog, or the offered
 * snapshot. When none of those carry a value, the row is kept with an explicit
 * gap (credits 0 / empty title) instead of guessing. Official IRAS CGPA is
 * never used; CGPA is computed locally from these rows.
 */
export function buildIrasGradeCandidates(
  bundle: IrasBridgeBundle,
): IrasGradeBuildResult {
  const offeredByCourse = new Map<string, IrasOfferedSection>();
  for (const section of bundle.offeredSections) {
    const key = normalizeCourseCode(section.courseId);
    if (key && !offeredByCourse.has(key)) {
      offeredByCourse.set(key, section);
    }
  }
  const catalogByCourse = new Map<string, IrasCatalogCourse>();
  for (const course of bundle.catalogCourses) {
    const key = normalizeCourseCode(course.courseId);
    if (key && !catalogByCourse.has(key)) {
      catalogByCourse.set(key, course);
    }
  }

  const entries: Array<{ candidate: IrasGradeCandidate; index: number }> = [];
  const unsupportedValues = new Set<string>();
  let pending = 0;
  let unsupportedGrades = 0;
  let missingCredits = 0;
  let missingTitles = 0;
  let index = 0;

  for (const row of bundle.registeredCourses) {
    index += 1;
    const grade = row.grade.trim().toUpperCase();
    if (!grade) {
      pending += 1;
      continue;
    }
    if (!GRADE_VALUE_SET.has(grade)) {
      unsupportedGrades += 1;
      unsupportedValues.add(grade.slice(0, 4));
      continue;
    }

    const courseKey = normalizeCourseCode(row.courseId);
    const catalog = catalogByCourse.get(courseKey);
    const offered = offeredByCourse.get(courseKey);
    const credits =
      row.credits && row.credits > 0
        ? row.credits
        : catalog && catalog.credits > 0
          ? catalog.credits
          : offered && offered.credits > 0
            ? offered.credits
            : 0;
    const title =
      row.courseName || catalog?.courseName || offered?.courseName || "";
    const rawGroup = row.groupName || catalog?.groupName || "";
    const group = mapToCourseGroup(rawGroup);
    const isMissingCredits = credits <= 0;
    const isMissingTitle = title.trim() === "";
    if (isMissingCredits) missingCredits += 1;
    if (isMissingTitle) missingTitles += 1;

    entries.push({
      index,
      candidate: {
        courseId: row.courseId,
        title,
        credits,
        grade: grade as GradeValue,
        group,
        semester: row.semester || "Unknown semester",
        missingCredits: isMissingCredits,
        missingTitle: isMissingTitle,
      },
    });
  }

  entries.sort((a, b) => {
    const [yearA, seasonA] = semesterSortKey(a.candidate.semester);
    const [yearB, seasonB] = semesterSortKey(b.candidate.semester);
    if (yearA !== yearB) return yearA - yearB;
    if (seasonA !== seasonB) return seasonA - seasonB;
    return a.index - b.index;
  });

  return {
    candidates: entries.map((entry) => entry.candidate),
    pending,
    unsupportedGrades,
    unsupportedGradeValues: Array.from(unsupportedValues).sort(),
    missingCredits,
    missingTitles,
  };
}

function gradeRowKey(code: string, semester: string): string {
  return `${code.trim().toUpperCase()}|${semester.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

function idSlug(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "row";
}

export function replaceIrasGrades(
  candidates: IrasGradeCandidate[],
): CourseRecord[] {
  const seen = new Set<string>();
  const records: CourseRecord[] = candidates.map((candidate) => {
    const semester = candidate.semester || "Unknown semester";
    const baseId = `iras-grade-${idSlug(candidate.courseId)}-${idSlug(semester)}`;
    let id = baseId;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    seen.add(id);
    return {
      id,
      code: candidate.courseId,
      title: candidate.title,
      credits: candidate.credits,
      grade: candidate.grade,
      group: candidate.group,
      semester,
      source: "iras" as const,
    };
  });

  return sortRecordsChronologically(records);
}

export function mergeIrasGrades(
  existing: CourseRecord[],
  candidates: IrasGradeCandidate[],
): { records: CourseRecord[]; added: number; updated: number } {
  const records = existing.map((record) => ({ ...record }));
  const indexByKey = new Map<string, number>();
  records.forEach((record, index) => {
    const key = gradeRowKey(record.code, record.semester || "Unknown semester");
    if (!indexByKey.has(key)) indexByKey.set(key, index);
  });

  let added = 0;
  let updated = 0;

  for (const candidate of candidates) {
    const semester = candidate.semester || "Unknown semester";
    const key = gradeRowKey(candidate.courseId, semester);
    const existingIndex = indexByKey.get(key);
    if (existingIndex !== undefined) {
      const current = records[existingIndex];
      records[existingIndex] = {
        ...current,
        title: current.title || candidate.title,
        credits: current.credits > 0 ? current.credits : candidate.credits,
        grade: candidate.grade,
        group: current.group !== "Other" ? current.group : candidate.group,
        semester: current.semester || semester,
        source: "iras",
      };
      updated += 1;
      continue;
    }

    const baseId = `iras-grade-${idSlug(candidate.courseId)}-${idSlug(semester)}`;
    let id = baseId;
    let suffix = 2;
    while (records.some((record) => record.id === id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    records.push({
      id,
      code: candidate.courseId,
      title: candidate.title,
      credits: candidate.credits,
      grade: candidate.grade,
      group: candidate.group,
      semester,
      source: "iras",
    });
    indexByKey.set(key, records.length - 1);
    added += 1;
  }

  // Keep the saved transcript in chronological semester order after an IRAS
  // merge so an imported older semester never looks newer than a manual record.
  return { records: sortRecordsChronologically(records), added, updated };
}

export type IrasBundleSummary = {
  offeredSections: number;
  uniqueCourses: number;
  openSections: number;
  unknownTimeSections: number;
  registeredCourses: number;
  gradedRegisteredCourses: number;
  catalogueRows: number;
  courseGroupCreditRows: number;
  prerequisiteRows: number;
  catalogCourses: number;
  totalCreditEarned: number | null;
  advisors: string[];
  groups: string[];
};

export function summarizeIrasBundle(bundle: IrasBridgeBundle): IrasBundleSummary {
  const courseIds = new Set<string>();
  const advisors = new Set<string>();
  const groups = new Set<string>();
  let openSections = 0;
  let unknownTimeSections = 0;
  let gradedRegisteredCourses = 0;
  let totalCreditEarned: number | null = null;

  for (const section of bundle.offeredSections) {
    courseIds.add(section.courseId);
    if (section.seats > 0) openSections += 1;
    if (parseTime(section.time) === null) unknownTimeSections += 1;
  }
  for (const row of bundle.registeredCourses) {
    if (row.grade) gradedRegisteredCourses += 1;
  }
  for (const row of bundle.catalogue) {
    if (row.advisorName) advisors.add(row.advisorName);
    if (row.groupName) groups.add(row.groupName);
  }
  for (const row of bundle.courseGroupCredits) {
    if (row.courseGroupName) groups.add(row.courseGroupName);
    if (row.totalCreditEarned !== null) {
      totalCreditEarned =
        totalCreditEarned === null
          ? row.totalCreditEarned
          : Math.max(totalCreditEarned, row.totalCreditEarned);
    }
  }

  return {
    offeredSections: bundle.offeredSections.length,
    uniqueCourses: courseIds.size,
    openSections,
    unknownTimeSections,
    registeredCourses: bundle.registeredCourses.length,
    gradedRegisteredCourses,
    catalogueRows: bundle.catalogue.length,
    courseGroupCreditRows: bundle.courseGroupCredits.length,
    prerequisiteRows: bundle.prerequisites.length,
    catalogCourses: bundle.catalogCourses.length,
    totalCreditEarned,
    advisors: Array.from(advisors).sort((a, b) => a.localeCompare(b)),
    groups: Array.from(groups).sort((a, b) => a.localeCompare(b)),
  };
}
