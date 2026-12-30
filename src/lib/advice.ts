import {
  GRADE_POINTS,
  computeCgpaFromRecords,
  computeGpaCredits,
  getLatestAttempts,
  gradePointOf,
  type CourseRecord,
} from "./grades";
import {
  attendancePercent,
  canStillMiss,
  type AttendanceRecord,
} from "./attendance";

export type AdviceItem = {
  id: string;
  kind: "mandatory" | "improvement" | "attendance";
  courseCode: string;
  courseTitle: string;
  grade?: string;
  percent?: number;
  gain?: number;
  reason: string;
};

export type AdviceResult = {
  mandatory: AdviceItem[];
  improvements: AdviceItem[];
  attendance: AdviceItem[];
  projection: {
    currentCgpa: number;
    maxCgpa: number;
    maxGain: number;
    retakesAssumed: number;
  };
};

/**
 * Deterministic suggestions using the planning notes in iub_genex-guide.md.
 * Not official academic advice; always confirm with an advisor.
 */
export function buildAdvice(
  records: CourseRecord[],
  attendance: AttendanceRecord[] = [],
  improvementLimit = 3,
): AdviceResult {
  const mandatory: AdviceItem[] = [];
  const improvements: AdviceItem[] = [];
  const totalCgpaCredits = computeGpaCredits(records);
  const currentCgpa = computeCgpaFromRecords(records);
  let maximumAddedGradePoints = 0;
  let retakesAssumed = 0;

  for (const attempt of getLatestAttempts(records)) {
    if (!attempt.graded) continue;
    const { record } = attempt;
    const gp = gradePointOf(record.grade);
    if (gp === null) continue;

    if (record.grade === "F") {
      const credits = Number(record.credits);
      const gain =
        totalCgpaCredits > 0 && Number.isFinite(credits) && credits > 0
          ? (GRADE_POINTS.A * credits) / totalCgpaCredits
          : 0;
      if (Number.isFinite(credits) && credits > 0) {
        maximumAddedGradePoints += GRADE_POINTS.A * credits;
        retakesAssumed += 1;
      }
      mandatory.push({
        id: `mandatory-${attempt.code}`,
        kind: "mandatory",
        courseCode: record.code,
        courseTitle: record.title,
        grade: record.grade,
        gain,
        reason:
          "Latest grade is F. The planning notes treat F as a mandatory retake in the immediate next semester.",
      });
      continue;
    }

    if (totalCgpaCredits > 0 && gp < GRADE_POINTS["A-"]) {
      const credits = Number(record.credits);
      const gain = Number.isFinite(credits) && credits > 0
        ? ((GRADE_POINTS.A - gp) * credits) / totalCgpaCredits
        : 0;
      if (gain > 0) {
        maximumAddedGradePoints += (GRADE_POINTS.A - gp) * credits;
        retakesAssumed += 1;
        improvements.push({
          id: `improvement-${attempt.code}`,
          kind: "improvement",
          courseCode: record.code,
          courseTitle: record.title,
          grade: record.grade,
          gain,
          reason:
            "An improvement retake could raise CGPA if the latest grade counts. The estimate assumes an A and is only the maximum possible gain.",
        });
      }
    }
  }

  improvements.sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0));
  const topImprovements = improvements.slice(0, improvementLimit);
  const maxCgpa =
    totalCgpaCredits > 0
      ? Math.min(
          4,
          currentCgpa + maximumAddedGradePoints / totalCgpaCredits,
        )
      : 0;

  const attendanceAlerts: AdviceItem[] = [];
  for (const record of attendance) {
    const percent = attendancePercent(record);
    if (percent === null || percent >= 60) continue;
    const remaining = canStillMiss(record);
    attendanceAlerts.push({
      id: `attendance-${record.id}`,
      kind: "attendance",
      courseCode: record.code,
      courseTitle: record.title,
      percent,
      reason: `Self-recorded attendance is ${percent.toFixed(
        0,
      )}%, below the 60% planning threshold. You have already used the allowed absences${
        remaining < 0 ? ` by ${Math.abs(remaining)}` : ""
      }.`,
    });
  }

  return {
    mandatory,
    improvements: topImprovements,
    attendance: attendanceAlerts,
    projection: {
      currentCgpa,
      maxCgpa,
      maxGain: Math.max(0, maxCgpa - currentCgpa),
      retakesAssumed,
    },
  };
}

export function formatGain(gain: number | undefined): string {
  if (gain === undefined) return "—";
  return `+${gain.toFixed(2)}`;
}
