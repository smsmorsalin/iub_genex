export const GRADE_POINTS = {
  A: 4.0,
  "A-": 3.7,
  "B+": 3.3,
  B: 3.0,
  "B-": 2.7,
  "C+": 2.3,
  C: 2.0,
  "C-": 1.7,
  "D+": 1.3,
  D: 1.0,
  F: 0,
} as const;

export type LetterGrade = keyof typeof GRADE_POINTS;
export type GradeValue = LetterGrade | "W" | "I";

export const LETTER_GRADES = Object.keys(GRADE_POINTS) as LetterGrade[];
export const GRADE_VALUES: GradeValue[] = [...LETTER_GRADES, "W", "I"];

export const COURSE_GROUPS = [
  "Foundation Courses",
  "Core Courses",
  "Major",
  "Minor",
  "Elective",
  "Other",
] as const;

export type CourseGroup = (typeof COURSE_GROUPS)[number];

export type CourseRecord = {
  id: string;
  code: string;
  title: string;
  credits: number;
  grade: GradeValue;
  group: CourseGroup;
  semester: string;
  source?: "manual" | "iras";
};

export function isLetterGrade(value: string): value is LetterGrade {
  return Object.prototype.hasOwnProperty.call(GRADE_POINTS, value);
}

export function gradePointOf(grade: GradeValue): number | null {
  return isLetterGrade(grade) ? GRADE_POINTS[grade] : null;
}

export type CgpaRow = {
  id: string;
  label?: string;
  credits: number;
  grade: GradeValue;
  oldGrade?: GradeValue | "";
};

export type PreviousRecord = {
  cgpa: number;
  credits: number;
};

export function normalizeCourseCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function semesterSortKey(semester: string): [number, number] {
  const text = semester.toLowerCase();
  const yearMatch = text.match(/(?:19|20)\d{2}/);
  const year = yearMatch ? Number(yearMatch[0]) : 0;
  let season = 0;
  if (text.includes("spring")) season = 1;
  else if (text.includes("summer")) season = 2;
  else if (text.includes("autumn") || text.includes("fall")) season = 3;
  return [year, season];
}

export function sortRecordsChronologically(
  records: CourseRecord[],
): CourseRecord[] {
  return records
    .map((record, index) => ({ record, index }))
    .sort((a, b) => {
      const [yearA, seasonA] = semesterSortKey(
        a.record.semester || "Unknown semester",
      );
      const [yearB, seasonB] = semesterSortKey(
        b.record.semester || "Unknown semester",
      );
      if (yearA !== yearB) return yearA - yearB;
      if (seasonA !== seasonB) return seasonA - seasonB;
      return a.index - b.index;
    })
    .map((entry) => entry.record);
}

/**
 * CGPA from the project guide:
 * - W and I are ignored.
 * - Retake rows pass oldGrade to replace the old grade points.
 * - Previous CGPA is treated as exact, not rounded.
 * - Result is clamped to [0, 4] so mismatched retake inputs never produce
 *   impossible negative or >4.00 values.
 */
export function calculateCgpa(
  rows: CgpaRow[],
  prev: PreviousRecord = { cgpa: 0, credits: 0 },
): number {
  const prevCredits = Number.isFinite(prev.credits) ? Math.max(0, prev.credits) : 0;
  const prevCgpa = Number.isFinite(prev.cgpa) ? Math.min(4, Math.max(0, prev.cgpa)) : 0;

  let points = prevCgpa * prevCredits;
  let credits = prevCredits;

  for (const row of rows) {
    const rowCredits = Number(row.credits);
    if (!Number.isFinite(rowCredits) || rowCredits <= 0) continue;
    if (!isLetterGrade(row.grade)) continue;

    if (row.oldGrade && isLetterGrade(row.oldGrade)) {
      points -= GRADE_POINTS[row.oldGrade] * rowCredits;
    } else {
      credits += rowCredits;
    }
    points += GRADE_POINTS[row.grade] * rowCredits;
  }

  if (credits <= 0) return 0;
  return Math.min(4, Math.max(0, points / credits));
}

export type LatestAttempt = {
  code: string;
  record: CourseRecord;
  graded: boolean;
  attempts: number;
};

/**
 * Latest graded attempt per course code. W / I are not completed grades.
 * Records are sorted chronologically by semester first (oldest first, newest
 * last), preserving input order when semesters tie or are unknown.
 */
export function getLatestAttempts(records: CourseRecord[]): LatestAttempt[] {
  const map = new Map<
    string,
    { latestGraded?: CourseRecord; latest?: CourseRecord; attempts: number }
  >();

  for (const record of sortRecordsChronologically(records)) {
    const key = normalizeCourseCode(record.code);
    if (!key) continue;
    const entry = map.get(key) ?? { attempts: 0 };
    entry.attempts += 1;
    entry.latest = record;
    if (isLetterGrade(record.grade)) {
      entry.latestGraded = record;
    }
    map.set(key, entry);
  }

  return Array.from(map.entries()).map(([, entry]) => {
    const record = entry.latestGraded ?? entry.latest;
    const typed = record as CourseRecord;
    return {
      code: typed.code.trim().toUpperCase(),
      record: typed,
      graded: Boolean(entry.latestGraded),
      attempts: entry.attempts,
    };
  });
}

export function computeCgpaFromRecords(records: CourseRecord[]): number {
  let points = 0;
  let credits = 0;
  for (const attempt of getLatestAttempts(records)) {
    if (!attempt.graded) continue;
    const rowCredits = Number(attempt.record.credits);
    if (!Number.isFinite(rowCredits) || rowCredits <= 0) continue;
    const gp = gradePointOf(attempt.record.grade);
    if (gp === null) continue;
    points += gp * rowCredits;
    credits += rowCredits;
  }
  return credits > 0 ? Math.min(4, Math.max(0, points / credits)) : 0;
}

export function computeGpaCredits(records: CourseRecord[]): number {
  let credits = 0;
  for (const attempt of getLatestAttempts(records)) {
    if (!attempt.graded) continue;
    const rowCredits = Number(attempt.record.credits);
    if (!Number.isFinite(rowCredits) || rowCredits <= 0) continue;
    credits += rowCredits;
  }
  return credits;
}

export function computeEarnedCredits(records: CourseRecord[]): number {
  let credits = 0;
  for (const attempt of getLatestAttempts(records)) {
    if (!attempt.graded) continue;
    const rowCredits = Number(attempt.record.credits);
    if (!Number.isFinite(rowCredits) || rowCredits <= 0) continue;
    const gp = gradePointOf(attempt.record.grade);
    if (gp !== null && gp > 0) credits += rowCredits;
  }
  return credits;
}

export function computeMissingCreditsCount(records: CourseRecord[]): number {
  let count = 0;
  for (const attempt of getLatestAttempts(records)) {
    if (!attempt.graded) continue;
    const rowCredits = Number(attempt.record.credits);
    if (!Number.isFinite(rowCredits) || rowCredits <= 0) count += 1;
  }
  return count;
}

export function computeUniqueCourses(records: CourseRecord[]): number {
  return getLatestAttempts(records).filter((attempt) => attempt.graded).length;
}

export function computeWithdrawals(records: CourseRecord[]): number {
  const latestByCourse = new Map<string, CourseRecord>();
  for (const record of sortRecordsChronologically(records)) {
    const key = normalizeCourseCode(record.code);
    if (key) latestByCourse.set(key, record);
  }
  return Array.from(latestByCourse.values()).filter(
    (record) => record.grade === "W",
  ).length;
}
