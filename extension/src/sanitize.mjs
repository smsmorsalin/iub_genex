export const BRIDGE_SOURCE = "iub-genex-bridge";
export const BRIDGE_VERSION = 2;
export const MAX_ROWS = 5000;

const MAX_TEXT = 120;
const SEMESTER_NAMES = { "1": "Autumn", "2": "Spring", "3": "Summer" };

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value, max = MAX_TEXT) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanDisplayText(value, max) {
  return typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
    : "";
}

const PROFILE_ID_RE = /^[A-Za-z0-9_-]{1,32}$/;

/**
 * Whitelists the two profile fields the app displays: the student's IRAS
 * display name and student ID. Everything else in the profile response
 * (email, phone, address, photo URL, tokens, etc.) is dropped.
 */
export function sanitizeProfile(payload) {
  const data = Array.isArray(payload?.data)
    ? payload.data[0]
    : (payload?.data ?? payload);
  if (!isRecord(data)) return { studentName: "", studentId: null };
  const rawId =
    typeof data.userId === "string" || typeof data.userId === "number"
      ? String(data.userId).trim()
      : "";
  const rawName =
    data.fullName ??
    data.userFullName ??
    data.firstName ??
    data.studentName ??
    "";
  return {
    studentName: cleanDisplayText(rawName, 80),
    studentId: PROFILE_ID_RE.test(rawId) ? rawId : null,
  };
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

function cleanOptionalNumber(value, min, max) {
  const parsed = cleanNumber(value);
  if (parsed === null) return null;
  return Math.min(max, Math.max(min, parsed));
}

function cleanOptionalCredit(value) {
  return cleanOptionalNumber(value, 0, 500);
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
 * Optional title/credit/group fields are kept only when IRAS actually sends
 * them, so the app can enrich rows without guessing missing values.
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
    const record = {
      courseId,
      section: cleanNullableInt(row.section),
      semester: formatSemester(row.regSemester, row.regYear),
      grade: cleanText(row.grade, 4).toUpperCase(),
      held,
      attended:
        attended !== null && held !== null ? Math.min(attended, held) : attended,
      classTime: cleanText(row.classTime ?? row.timeSlot ?? row.time, 60),
      room: cleanText(row.roomId ?? row.room, 32),
    };
    const courseName = cleanText(row.courseName, 120);
    if (courseName) record.courseName = courseName;
    const credits = cleanNumber(
      row.creditHour ?? row.credit ?? row.credits,
    );
    if (credits !== null && credits > 0) {
      record.credits = Math.min(60, credits);
    }
    const groupName = cleanText(
      row.courseGroupName ?? row.categoryName,
      80,
    );
    if (groupName) record.groupName = groupName;
    records.push(record);
  }

  return { records, skipped, recognized };
}

/**
 * Whitelists degree-requirement rows from
 * `/api/v1/registration/student-catelogue-requirment/{id}`.
 * Row-level student identifiers, CGPA, aid flags, and catalog IDs are dropped.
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
      creditsAttempted: cleanText(
        row.creditAttemted ?? row.creditAttempted,
        12,
      ),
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

/**
 * Whitelists earned-credit totals from
 * `/api/v1/administration/student-course-group-credit/{id}`.
 * Row-level `studentId` and the official `cgpa` are dropped; CGPA is computed
 * in the app from fetched grades and credits. The profile endpoint's display
 * name/student ID are kept separately only so the app can show whose snapshot
 * is loaded.
 */
export function sanitizeCourseGroupCredits(payload) {
  const { list, recognized } = extractList(payload, ["data"]);
  const rows = [];
  let skipped = 0;

  for (const row of list.slice(0, MAX_ROWS)) {
    if (!isRecord(row)) {
      skipped += 1;
      continue;
    }
    const courseGroupId = cleanText(row.courseGroupId, 32);
    const courseGroupName = cleanText(row.courseGroupName, 80);
    if (!courseGroupId && !courseGroupName) {
      skipped += 1;
      continue;
    }
    rows.push({
      courseGroupId,
      courseGroupName,
      groupCreditEarned: cleanOptionalCredit(row.groupCreditEarned),
      totalCreditEarned: cleanOptionalCredit(row.totalCreditEarned),
      waivedCredit: cleanOptionalCredit(row.waivedCredit),
    });
  }

  return { rows, skipped, recognized };
}

/**
 * Whitelists prerequisite rows from
 * `/api/v1/registration/{id}/pre-requisite-courses`.
 */
export function sanitizePrerequisites(payload) {
  const { list, recognized } = extractList(payload, ["data"]);
  const rows = [];
  let skipped = 0;

  for (const row of list.slice(0, MAX_ROWS)) {
    if (!isRecord(row)) {
      skipped += 1;
      continue;
    }
    const courseId = cleanText(row.courseId, 32).toUpperCase();
    const preReqCourseId = cleanText(row.preReqCourseId, 32).toUpperCase();
    if (!courseId || !preReqCourseId) {
      skipped += 1;
      continue;
    }
    rows.push({
      courseId,
      preReqCourseId,
      courseName: cleanText(row.courseName, 120),
      groupId: cleanText(row.groupId, 32),
      grade: cleanText(row.grade, 4).toUpperCase(),
      gradePoint: cleanOptionalNumber(row.gradePoint, 0, 4),
    });
  }

  return { rows, skipped, recognized };
}

/**
 * Whitelists program course-catalog rows from
 * `/api/v1/common/catalouge-details/{id}/Foundation` and `/Major`.
 * Used to map registered course codes to titles, credit hours, and groups.
 */
export function sanitizeCatalogCourses(payload) {
  const { list, recognized } = extractList(payload, ["data"]);
  const rows = [];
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
    const creditsRaw = cleanNumber(
      row.createHour ?? row.creditHour ?? row.credits,
    );
    rows.push({
      courseId,
      courseName: cleanText(row.courseName, 120),
      credits:
        creditsRaw === null
          ? 0
          : Math.min(60, Math.max(0, creditsRaw)),
      groupName: cleanText(row.courseGroupName ?? row.groupName, 80),
    });
  }

  return { rows, skipped, recognized };
}

export function buildBridgeBundle({
  offeredSections = [],
  registeredCourses = [],
  catalogue = [],
  courseGroupCredits = [],
  prerequisites = [],
  catalogCourses = [],
  profile = null,
  capturedAt = new Date().toISOString(),
} = {}) {
  const bundle = {
    source: BRIDGE_SOURCE,
    version: BRIDGE_VERSION,
    capturedAt,
    offeredSections,
    registeredCourses,
    catalogue,
    courseGroupCredits,
    prerequisites,
    catalogCourses,
  };
  if (profile && typeof profile === "object") {
    const studentName = cleanDisplayText(profile.studentName, 80);
    const rawId = cleanDisplayText(profile.studentId, 32);
    const studentId = PROFILE_ID_RE.test(rawId) ? rawId : "";
    if (studentName || studentId) {
      bundle.profile = { studentName, studentId };
    }
  }
  return bundle;
}
