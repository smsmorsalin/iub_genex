export const BRIDGE_SOURCE = "iub-genex-bridge";
export const BRIDGE_VERSION = 1;
export const MAX_ROWS = 5000;

const MAX_TEXT = 120;
const SEMESTER_NAMES = { "1": "Autumn", "2": "Spring", "3": "Summer" };

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value, max = MAX_TEXT) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanNumber(value) {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function cleanNullableInt(value) {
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

export function formatSemester(regSemester, regYear) {
  const semester = SEMESTER_NAMES[String(regSemester ?? "").trim()] ?? "";
  const year = cleanText(regYear, 8);
  return [semester, year].filter(Boolean).join(" ");
}

function extractList(payload, path) {
  if (Array.isArray(payload)) return { list: payload, recognized: true };
  let current = payload;
  for (const key of path) {
    if (!isRecord(current) && !Array.isArray(current)) {
      return { list: [], recognized: false };
    }
    current = current[key];
  }
  return Array.isArray(current)
    ? { list: current, recognized: true }
    : { list: [], recognized: false };
}

/**
 * Whitelists fields from `/api/v1/registration/{id}/all-offer-courses`.
 * Everything else (including grade/gp/IDs) is dropped immediately.
 * `recognized` is false when the response does not contain the expected list,
 * so an error/unknown payload never wipes previously captured data.
 */
export function sanitizeOfferedCourses(payload) {
  const { list, recognized } = extractList(payload, [
    "data",
    "eligibleOfferCourses",
  ]);
  const sections = [];
  let skipped = 0;

  for (const row of list.slice(0, MAX_ROWS)) {
    if (!isRecord(row)) {
      skipped += 1;
      continue;
    }
    const courseId = cleanText(row.courseId, 32).toUpperCase();
    if (!courseId) {
      skipped += 1;
      continue;
    }
    const credits = cleanNumber(row.creditHour);
    const section = cleanNumber(row.section);
    const seats = cleanNumber(row.vacancy);
    sections.push({
      courseId,
      courseName: cleanText(row.courseName),
      credits: credits === null ? 0 : Math.min(60, Math.max(0, credits)),
      section: section === null ? 0 : Math.max(0, Math.trunc(section)),
      time: cleanText(row.timeSlot, 60),
      faculty: cleanText(row.facualtyName ?? row.facultyName, 80),
      seats: seats === null ? 0 : Math.max(0, Math.trunc(seats)),
      semester: formatSemester(row.regSemester, row.regYear),
    });
  }

  return { sections, skipped, recognized };
}

/**
 * Whitelists fields from `/api/v1/registration/student-registered-courses/{id}/all`.
 * `classCount` and `attend` become held/attended; extra fields are dropped.
 */
export function sanitizeRegisteredCourses(payload) {
  const { list, recognized } = extractList(payload, ["data"]);
  const records = [];
  let skipped = 0;

  for (const row of list.slice(0, MAX_ROWS)) {
    if (!isRecord(row)) {
      skipped += 1;
      continue;
    }
    const courseId = cleanText(row.courseId, 32).toUpperCase();
    if (!courseId) {
      skipped += 1;
      continue;
    }
    const held = cleanNullableInt(row.classCount);
    const attended = cleanNullableInt(row.attend);
    records.push({
      courseId,
      section: cleanNullableInt(row.section),
      semester: formatSemester(row.regSemester, row.regYear),
      grade: cleanText(row.grade, 4).toUpperCase(),
      held,
      attended:
        attended !== null && held !== null ? Math.min(attended, held) : attended,
      classTime: cleanText(row.classTime, 60),
    });
  }

  return { records, skipped, recognized };
}

/**
 * Whitelists degree-requirement rows from
 * `/api/v1/registration/student-catelogue-requirment/{id}`.
 * Student identifiers, CGPA, aid flags, and catalog IDs are never kept.
 */
export function sanitizeCatalogue(payload) {
  const { list, recognized } = extractList(payload, ["data"]);
  const rows = [];
  let skipped = 0;

  for (const row of list.slice(0, MAX_ROWS)) {
    if (!isRecord(row)) {
      skipped += 1;
      continue;
    }
    const cleaned = {
      groupName: cleanText(row.courseGroupName, 80),
      courseType: cleanText(row.courseTypeName, 60),
      advisorName: cleanText(row.advisorName, 80),
      creditsEarned: cleanText(row.creditEarned, 12),
      creditsForGpa: cleanText(row.creditForGPA, 12),
      doneCredit: cleanText(row.doneCredit, 12),
      minRequirement: cleanText(row.minRequirment, 12),
      maxRequirement: cleanText(row.maxRequirment, 12),
    };
    if (Object.values(cleaned).every((value) => value === "")) {
      skipped += 1;
      continue;
    }
    rows.push(cleaned);
  }

  return { rows, skipped, recognized };
}

export function buildBridgeBundle({
  offeredSections = [],
  registeredCourses = [],
  catalogue = [],
  capturedAt = new Date().toISOString(),
} = {}) {
  return {
    source: BRIDGE_SOURCE,
    version: BRIDGE_VERSION,
    capturedAt,
    offeredSections,
    registeredCourses,
    catalogue,
  };
}
