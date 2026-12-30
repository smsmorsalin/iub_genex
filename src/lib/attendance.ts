export type AttendanceRecord = {
  id: string;
  code: string;
  title: string;
  held: number;
  attended: number;
  plannedTotal: number;
  source?: "manual" | "iras";
  semester?: string;
  section?: number | null;
  room?: string;
  classTime?: string;
  grade?: string;
};

export const ATTENDANCE_THRESHOLD = 0.6;

export function attendancePercent(record: AttendanceRecord): number | null {
  if (record.held <= 0) return null;
  return (record.attended / record.held) * 100;
}

export function overallAttendancePercent(records: AttendanceRecord[]): number | null {
  const held = records.reduce((sum, r) => sum + r.held, 0);
  const attended = records.reduce((sum, r) => sum + r.attended, 0);
  if (held <= 0) return null;
  return (attended / held) * 100;
}

/** Maximum classes allowed to miss across the whole planned course. */
export function maxAbsencesAllowed(plannedTotal: number): number {
  const total = Math.max(0, Math.floor(plannedTotal));
  return total - Math.ceil(total * ATTENDANCE_THRESHOLD);
}

export function absencesUsed(record: AttendanceRecord): number {
  return Math.max(0, record.held - record.attended);
}

export function canStillMiss(record: AttendanceRecord): number {
  return maxAbsencesAllowed(record.plannedTotal) - absencesUsed(record);
}

export function attendedNeededToRecover(record: AttendanceRecord): number {
  if (record.held <= 0) return 0;
  const percent = record.attended / record.held;
  if (percent >= ATTENDANCE_THRESHOLD) return 0;
  const needed =
    (ATTENDANCE_THRESHOLD * record.held - record.attended) /
    (1 - ATTENDANCE_THRESHOLD);
  return Math.max(0, Math.ceil(needed));
}

export type AttendanceStatus = "safe" | "watch" | "risk" | "empty";

export function attendanceStatus(percent: number | null): AttendanceStatus {
  if (percent === null) return "empty";
  if (percent < 60) return "risk";
  if (percent < 75) return "watch";
  return "safe";
}
