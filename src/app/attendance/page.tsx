"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  BookOpen,
  Check,
  ClipboardCheck,
  Clock,
  Download,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { GradeBadge } from "@/components/grade-badge";
import { formatDateTime } from "@/lib/datetime";
import { DEFAULT_ATTENDANCE } from "@/lib/sample-data";
import {
  attendancePercent,
  overallAttendancePercent,
  type AttendanceRecord,
} from "@/lib/attendance";
import {
  buildIrasAttendanceCandidates,
  listIrasAttendanceSemesters,
  mergeIrasAttendance,
  parseIrasBridgeBundle,
  replaceIrasAttendance,
  type IrasBridgeBundle,
} from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import {
  GRADE_VALUES,
  normalizeCourseCode,
  type GradeValue,
} from "@/lib/grades";
import { OWNER_NAME, OWNER_STUDENT_ID } from "@/lib/site";

const GRADE_SET = new Set<string>(GRADE_VALUES);
const SEASON_ORDER = ["Spring", "Summer", "Autumn", "Fall", "Winter"];

function splitSemester(semester: string): { season: string; year: string } {
  const clean = semester.trim();
  const match = clean.match(
    /^(spring|summer|autumn|fall|winter)\s+((?:19|20)\d{2})$/i,
  );
  if (match) {
    return {
      season: match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase(),
      year: match[2],
    };
  }
  const yearMatch = clean.match(/\b((?:19|20)\d{2})\b/);
  const season = clean.replace(/\b((?:19|20)\d{2})\b/, "").trim() || clean;
  return { season, year: yearMatch ? yearMatch[1] : "" };
}

function seasonRank(season: string): number {
  const index = SEASON_ORDER.indexOf(season);
  return index === -1 ? SEASON_ORDER.length : index;
}

type Tone = "success" | "danger" | "muted";

function attendanceTone(percent: number | null): Tone {
  if (percent === null) return "muted";
  return percent < 60 ? "danger" : "success";
}

const TONE_PILL: Record<Tone, string> = {
  success:
    "border-[color-mix(in_srgb,var(--success)_24%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] text-success",
  danger:
    "border-[color-mix(in_srgb,var(--danger)_24%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-danger",
  muted: "border-line bg-surface-2 text-muted",
};

const TONE_TEXT: Record<Tone, string> = {
  success: "text-success",
  danger: "text-danger",
  muted: "text-muted",
};

const TONE_BAR: Record<Tone, string> = {
  success: "bg-success",
  danger: "bg-danger",
  muted: "bg-muted",
};

function renderGrade(grade: string | undefined) {
  const value = (grade ?? "").trim().toUpperCase();
  if (!value) return "—";
  if (GRADE_SET.has(value)) {
    return <GradeBadge grade={value as GradeValue} />;
  }
  return <span className="badge font-mono">{value}</span>;
}

function cse216SnapshotNote(
  candidates: ReturnType<typeof buildIrasAttendanceCandidates>["candidates"],
) {
  const course = candidates.find(
    (candidate) => normalizeCourseCode(candidate.courseId) === "CSE216",
  );
  if (!course) return "CSE216 was not found in this IRAS semester snapshot.";
  const percent = (course.attended / course.held) * 100;
  return `IRAS CSE216: ${course.attended}/${course.held} (${percent.toFixed(2)}%).`;
}

export default function AttendancePage() {
  const [storedRecords, setRecords, ready] = useStoredState<AttendanceRecord[]>(
    STORAGE_KEYS.attendance,
    DEFAULT_ATTENDANCE,
  );
  const savedRecords = Array.isArray(storedRecords)
    ? storedRecords
    : DEFAULT_ATTENDANCE;

  const [storedBundle, , bundleReady] = useStoredState<IrasBridgeBundle | null>(
    STORAGE_KEYS.irasBundle,
    null,
  );
  const [importedAt] = useStoredState<string | null>(
    STORAGE_KEYS.irasImportedAt,
    null,
  );
  const [importNotice, setImportNotice] = useState("");
  const [selectedSemester, setSelectedSemester] = useState("");
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [formError, setFormError] = useState("");

  const irasBundle = useMemo(() => {
    if (!bundleReady || !storedBundle) return null;
    const parsed = parseIrasBridgeBundle(storedBundle);
    return parsed.ok ? parsed.bundle : null;
  }, [bundleReady, storedBundle]);

  const semesterOptions = useMemo(
    () => (irasBundle ? listIrasAttendanceSemesters(irasBundle) : []),
    [irasBundle],
  );

  const loadedSemester = useMemo(() => {
    if (savedRecords.length === 0) return "";
    const semesters = new Set<string>();
    for (const record of savedRecords) {
      const value = record.semester?.trim();
      if (value) semesters.add(value);
    }
    if (semesters.size === 1) return Array.from(semesters)[0];
    if (semesters.size > 1) return "Multiple semesters";
    return semesterOptions[0]?.semester || "Self-recorded";
  }, [savedRecords, semesterOptions]);

  const loadedParts = splitSemester(loadedSemester);

  const activeSelection =
    selectedSemester &&
    semesterOptions.some((option) => option.semester === selectedSemester)
      ? selectedSemester
      : loadedSemester &&
          semesterOptions.some((option) => option.semester === loadedSemester)
        ? loadedSemester
        : (semesterOptions[0]?.semester ?? "");
  const activeParts = splitSemester(activeSelection);

  const records = savedRecords;

  useEffect(() => {
    if (!ready || !bundleReady || !irasBundle || !activeSelection) return;
    const built = buildIrasAttendanceCandidates(irasBundle, activeSelection);
    if (built.candidates.length === 0) return;
    setRecords((current) =>
      mergeIrasAttendance(
        Array.isArray(current) ? current : DEFAULT_ATTENDANCE,
        built.candidates,
      ).records,
    );
  }, [activeSelection, bundleReady, irasBundle, ready, setRecords]);

  const hasStructuredSemesters =
    semesterOptions.length > 0 &&
    semesterOptions.every((option) => splitSemester(option.semester).year);
  const yearOptions = Array.from(
    new Set(
      semesterOptions
        .map((option) => splitSemester(option.semester).year)
        .filter(Boolean),
    ),
  ).sort((a, b) => Number(b) - Number(a));
  const seasonOptions = Array.from(
    new Set(
      semesterOptions
        .filter(
          (option) => splitSemester(option.semester).year === activeParts.year,
        )
        .map((option) => splitSemester(option.semester).season),
    ),
  ).sort((a, b) => seasonRank(a) - seasonRank(b));

  const profile = irasBundle?.profile ?? null;
  const advisor = useMemo(() => {
    if (!irasBundle) return "";
    const names = new Set<string>();
    for (const row of irasBundle.catalogue) {
      if (row.advisorName) names.add(row.advisorName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b)).join(", ");
  }, [irasBundle]);

  const totalAttended = records.reduce((sum, record) => sum + record.attended, 0);
  const totalHeld = records.reduce((sum, record) => sum + record.held, 0);
  const overall = overallAttendancePercent(records);
  const overallTone = attendanceTone(overall);

  function changeYear(year: string) {
    const currentSeason = activeParts.season;
    const inYear = semesterOptions.filter(
      (option) => splitSemester(option.semester).year === year,
    );
    const next =
      inYear.find(
        (option) => splitSemester(option.semester).season === currentSeason,
      ) ?? inYear[0];
    if (next) setSelectedSemester(next.semester);
  }

  function changeSeason(season: string) {
    const next = semesterOptions.find((option) => {
      const parts = splitSemester(option.semester);
      return parts.year === activeParts.year && parts.season === season;
    });
    if (next) setSelectedSemester(next.semester);
  }

  function loadSemester(semester: string) {
    if (!irasBundle || !semester) return;
    const built = buildIrasAttendanceCandidates(irasBundle, semester);
    const replaced = replaceIrasAttendance(built.candidates);
    const label = built.semester || semester;
    setRecords(replaced);
    setSelectedSemester(label);
    setImportNotice(
      `Loaded ${replaced.length} course${replaced.length === 1 ? "" : "s"} from ${label}. ${cse216SnapshotNote(built.candidates)}`,
    );
  }

  function mark(id: string, present: boolean) {
    setRecords((current) =>
      (Array.isArray(current) ? current : DEFAULT_ATTENDANCE).map((record) => {
        if (record.id !== id) return record;
        const nextHeld = record.held + 1;
        return {
          ...record,
          held: nextHeld,
          attended: present ? record.attended + 1 : record.attended,
          plannedTotal: Math.max(record.plannedTotal, nextHeld),
        };
      }),
    );
  }

  function removeRecord(id: string) {
    setRecords((current) =>
      (Array.isArray(current) ? current : DEFAULT_ATTENDANCE).filter(
        (record) => record.id !== id,
      ),
    );
  }

  function addCourse(event: FormEvent) {
    event.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanTitle = title.trim();
    if (!cleanCode || !cleanTitle) {
      setFormError("Course code and title are required.");
      return;
    }
    setRecords((current) => [
      ...(Array.isArray(current) ? current : DEFAULT_ATTENDANCE),
      {
        id: `att-${Date.now()}`,
        code: cleanCode,
        title: cleanTitle,
        held: 0,
        attended: 0,
        plannedTotal: 0,
        semester:
          loadedSemester && loadedSemester !== "Multiple semesters"
            ? loadedSemester
            : "Self-recorded",
        source: "manual" as const,
      },
    ]);
    setCode("");
    setTitle("");
    setFormError("");
  }

  function resetDemo() {
    setRecords(DEFAULT_ATTENDANCE);
    setImportNotice("");
  }

  const showStudentCard = Boolean(profile || advisor || importedAt);
  const importLabel = importedAt
    ? formatDateTime(importedAt)
    : irasBundle?.capturedAt
      ? formatDateTime(irasBundle.capturedAt)
      : "—";

  return (
    <div>
      <PageHeader
        eyebrow="Academic tools"
        title="Attendance"
        description="Your semester-wise registered courses with class counts and percentages in one clear view. Imported counts are an unofficial copy from your own IRAS snapshot."
        actions={
          <>
            <span className="badge badge-warning">
              <TriangleAlert className="h-3 w-3" /> Unofficial snapshot
            </span>
            {process.env.NODE_ENV !== "production" && (
              <button
                type="button"
                onClick={resetDemo}
                disabled={!ready}
                className="btn btn-ghost no-print"
              >
                <RefreshCw className="h-4 w-4" /> Reset demo
              </button>
            )}
          </>
        }
      />

      {showStudentCard && (
        <section className="card mb-5 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-brand-soft text-brand">
              <UserRound className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-semibold text-ink sm:text-base">
              Student Information
            </h2>
          </div>
          <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Name
              </dt>
              <dd className="mt-0.5 break-words font-medium text-ink">
                {profile?.studentName || OWNER_NAME}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Student ID
              </dt>
              <dd className="mt-0.5 break-words font-mono font-semibold text-ink">
                {profile?.studentId || OWNER_STUDENT_ID}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Advisor
              </dt>
              <dd className="mt-0.5 break-words font-medium text-ink">
                {advisor || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">
                Last IRAS import
              </dt>
              <dd className="mt-0.5 flex items-center gap-1.5 text-ink">
                <Clock className="h-3.5 w-3.5 shrink-0 text-muted" />
                <span>{importLabel}</span>
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* Summary */}
      <section className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">
                Overall attendance
              </p>
              <p
                className={`mt-1.5 text-2xl font-semibold tracking-tight ${TONE_TEXT[overallTone]}`}
              >
                {overall === null ? "—" : `${overall.toFixed(1)}%`}
              </p>
            </div>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
              <ClipboardCheck className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            Across {records.length} course{records.length === 1 ? "" : "s"}
          </p>
        </div>

        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">
                Classes attended
              </p>
              <p className="mt-1.5 text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                {totalAttended}{" "}
                <span className="text-base font-medium text-muted">
                  / {totalHeld}
                </span>
              </p>
            </div>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-success">
              <Check className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">Attended / classes held</p>
        </div>

        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">Courses loaded</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
                {records.length}
              </p>
            </div>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
              <BookOpen className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">Registered courses</p>
        </div>

        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted">Semester loaded</p>
              <p className="mt-1.5 break-words text-lg font-semibold tracking-tight text-ink sm:text-xl">
                {loadedSemester || "—"}
              </p>
            </div>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] text-warning">
              <BookOpen className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            {loadedParts.year
              ? `Year ${loadedParts.year}`
              : records.some((record) => record.source === "iras")
                ? "IRAS snapshot"
                : loadedSemester
                  ? "Self-recorded"
                  : "Load from snapshot"}
          </p>
        </div>
      </section>

      {importNotice && (
        <p
          role="status"
          className="no-print mb-5 rounded-xl border border-[color-mix(in_srgb,var(--success)_25%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3.5 py-3 text-[11px] leading-5 text-ink-2"
        >
          {importNotice}
        </p>
      )}

      {/* Semester-wise registered courses */}
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                <BookOpen className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-semibold text-ink sm:text-base">
                Semester-wise Registered Courses
              </h2>
            </div>
            <p className="mt-1.5 text-[11px] leading-5 text-muted">
              {loadedSemester
                ? `Showing ${loadedSemester} · ${records.length} course${records.length === 1 ? "" : "s"}`
                : "No semester loaded yet"}
              {bundleReady &&
                semesterOptions.length > 0 &&
                " · Pick a year and semester, then click Load"}
            </p>
          </div>

          {semesterOptions.length > 0 && activeSelection && (
            <div className="no-print flex flex-wrap items-end gap-2">
              {hasStructuredSemesters ? (
                <>
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Year
                    </span>
                    <select
                      className="input w-[108px] px-3 py-2 text-xs"
                      value={activeParts.year}
                      onChange={(event) => changeYear(event.target.value)}
                    >
                      {yearOptions.map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Semester
                    </span>
                    <select
                      className="input w-[122px] px-3 py-2 text-xs"
                      value={activeParts.season}
                      onChange={(event) => changeSeason(event.target.value)}
                    >
                      {seasonOptions.map((season) => (
                        <option key={season} value={season}>
                          {season}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <label className="block">
                  <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-muted">
                    Semester
                  </span>
                  <select
                    className="input w-[168px] px-3 py-2 text-xs"
                    value={activeSelection}
                    onChange={(event) =>
                      setSelectedSemester(event.target.value)
                    }
                  >
                    {semesterOptions.map((option) => (
                      <option key={option.semester} value={option.semester}>
                        {option.semester}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                onClick={() => loadSemester(activeSelection)}
                disabled={!ready}
                className="btn btn-primary px-4 py-2 text-xs"
                title="Replace displayed counts with the selected semester from your saved IRAS import"
              >
                <RefreshCw className="h-4 w-4" /> Sync from IRAS
              </button>
            </div>
          )}
        </div>

        {activeSelection &&
          loadedSemester &&
          activeSelection !== loadedSemester &&
          !importNotice && (
            <p className="no-print border-b border-line bg-[color-mix(in_srgb,var(--warning)_8%,transparent)] px-4 py-2 text-[11px] text-muted sm:px-6">
              Selected {activeSelection}. Click Load to replace the displayed
              courses.
            </p>
          )}

        {records.length === 0 ? (
          <div className="px-4 py-12 text-center sm:px-6">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand">
              <BookOpen className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-ink">
              No courses loaded yet
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted">
              {semesterOptions.length > 0
                ? "Choose the year and semester above, then click Load to show your attendance."
                : "Import your IRAS snapshot from the extension, then come back here to load your semester courses."}
            </p>
            {semesterOptions.length === 0 && (
              <Link href="/import" className="btn btn-primary mt-4 text-xs">
                <Download className="h-4 w-4" /> Go to IRAS import
              </Link>
            )}
          </div>
        ) : (
          <>
            {/* Mobile list */}
            <ul className="md:hidden">
              {records.map((record) => {
                const percent = attendancePercent(record);
                const tone = attendanceTone(percent);
                return (
                  <li
                    key={record.id}
                    className="border-b border-line p-4 last:border-b-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-bold text-brand">
                          {record.code}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-ink">
                          {record.title || "Untitled course"}
                        </p>
                      </div>
                      <div className="shrink-0">{renderGrade(record.grade)}</div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                      {record.section !== null &&
                        record.section !== undefined && (
                          <span>Sec {record.section}</span>
                        )}
                      {record.room && <span>Room {record.room}</span>}
                      {record.classTime && <span>{record.classTime}</span>}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <span
                        className={`inline-flex items-center rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold ${TONE_PILL[tone]}`}
                      >
                        {record.attended} / {record.held}
                      </span>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-3">
                          <div
                            className={`h-full rounded-full ${TONE_BAR[tone]}`}
                            style={{ width: `${Math.min(100, percent ?? 0)}%` }}
                          />
                        </div>
                        <span
                          className={`min-w-[52px] text-right font-mono text-xs font-semibold ${TONE_TEXT[tone]}`}
                        >
                          {percent === null ? "—" : `${percent.toFixed(2)}%`}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-surface-2 text-[10px] font-semibold uppercase tracking-wider text-muted">
                    <th className="px-4 py-3 pl-6 font-semibold">Code</th>
                    <th className="px-4 py-3 font-semibold">Name</th>
                    <th className="px-4 py-3 text-center font-semibold">Sec</th>
                    <th className="px-4 py-3 font-semibold">Room</th>
                    <th className="px-4 py-3 font-semibold">Time</th>
                    <th className="px-4 py-3 text-center font-semibold">
                      Attendance*
                    </th>
                    <th className="px-4 py-3 text-center font-semibold">%</th>
                    <th className="px-4 py-3 pr-6 text-center font-semibold">
                      Grade
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => {
                    const percent = attendancePercent(record);
                    const tone = attendanceTone(percent);
                    return (
                      <tr
                        key={record.id}
                        className="border-b border-line last:border-b-0 hover:bg-surface-2"
                      >
                        <td className="whitespace-nowrap px-4 py-3.5 pl-6 font-mono text-xs font-bold text-brand">
                          {record.code}
                        </td>
                        <td className="px-4 py-3.5 text-sm font-medium text-ink">
                          {record.title || "Untitled course"}
                        </td>
                        <td className="px-4 py-3.5 text-center text-xs text-ink-2">
                          {record.section ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-xs text-ink-2">
                          {record.room || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[11px] text-ink-2">
                          {record.classTime || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-center">
                          <span
                            className={`inline-flex items-center rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold ${TONE_PILL[tone]}`}
                          >
                            {record.attended} / {record.held}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-center">
                          <span
                            className={`inline-flex min-w-[68px] items-center justify-center rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold ${TONE_PILL[tone]}`}
                          >
                            {percent === null
                              ? "—"
                              : `${percent.toFixed(2)}%`}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 pr-6 text-center">
                          {renderGrade(record.grade)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="no-print flex flex-col gap-3 border-t border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn btn-secondary w-fit text-xs"
          >
            <Printer className="h-4 w-4" /> Attendance Report
          </button>
          <p className="text-[11px] leading-5 text-muted">
            * Counts are an unofficial copy from your own IRAS snapshot. Confirm
            important decisions with your faculty or advisor.
          </p>
        </div>
      </section>

      {/* Optional manual controls, collapsed to keep the main view clean */}
      <details className="card no-print mt-5 p-5 sm:p-6">
        <summary className="cursor-pointer select-none text-sm font-semibold text-ink">
          Edit counts or add a course
        </summary>
        <p className="mt-2 text-[11px] leading-5 text-muted">
          Optional. Counts are stored only in this browser. Loaded IRAS counts
          stay unofficial unless you update them yourself.
        </p>

        {records.length > 0 && (
          <div className="mt-4 space-y-2">
            {records.map((record) => (
              <div
                key={record.id}
                className="card-soft flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="font-mono text-[11px] font-bold text-brand">
                    {record.code}
                  </p>
                  <p className="truncate text-xs text-ink-2">
                    {record.title || "Untitled course"} · {record.attended} /{" "}
                    {record.held}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => mark(record.id, false)}
                    className="btn btn-secondary px-2.5 py-1.5 text-[11px]"
                  >
                    <Minus className="h-3 w-3" /> Absent
                  </button>
                  <button
                    type="button"
                    onClick={() => mark(record.id, true)}
                    className="btn btn-primary px-2.5 py-1.5 text-[11px]"
                  >
                    <Check className="h-3 w-3" /> Present
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRecord(record.id)}
                    aria-label={`Delete ${record.code} attendance`}
                    className="btn btn-ghost h-8 w-8 p-0 text-muted hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={addCourse}
          className="mt-5"
          aria-label="Add a course to track attendance"
        >
          <h2 className="text-sm font-semibold text-ink">
            Add course to track
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-[150px_minmax(0,1fr)_auto] sm:items-end">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-2">
                Course code
              </span>
              <input
                className="input"
                placeholder="e.g. CSE 220"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-2">
                Course title
              </span>
              <input
                className="input"
                placeholder="e.g. Algorithms"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <button type="submit" className="btn btn-primary">
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
          {formError && (
            <p className="mt-2 text-xs text-danger">{formError}</p>
          )}
        </form>
      </details>

      <p className="mt-5 text-[11px] leading-5 text-muted">
        Attendance is self-recorded or imported from your own IRAS snapshot and
        stored only in this browser. Imported counts are unofficial and may be
        stale or incomplete; they do not replace official IRAS attendance.
        Verify important decisions with your course faculty or advisor.
      </p>
    </div>
  );
}
