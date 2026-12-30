"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { GradeBadge } from "@/components/grade-badge";
import { formatDateTime } from "@/lib/datetime";
import { DEFAULT_ATTENDANCE, DEFAULT_COURSES } from "@/lib/sample-data";
import { buildAdvice, formatGain } from "@/lib/advice";
import type { CourseRecord } from "@/lib/grades";
import type { AttendanceRecord } from "@/lib/attendance";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

const POLICY_NOTES = [
  "Latest grade of a retaken course counts.",
  "Improvement retake: within 4 semesters, at most 2 retakes.",
  "F, or below a required prerequisite grade: retake in the immediate next semester.",
  "A course may be taken up to 4 times including retakes and withdrawals.",
  "Withdrawal: at most 2 per course.",
  "Minimum 60% attendance to sit for the final.",
];

export default function AdvicePage() {
  const [storedCourses] = useStoredState<CourseRecord[]>(
    STORAGE_KEYS.grades,
    DEFAULT_COURSES,
  );
  const [storedAttendance] = useStoredState<AttendanceRecord[]>(
    STORAGE_KEYS.attendance,
    DEFAULT_ATTENDANCE,
  );
  const [importedAt] = useStoredState<string | null>(
    STORAGE_KEYS.irasImportedAt,
    null,
  );
  const [retakeSelections, setRetakeSelections] = useStoredState<
    Record<string, boolean>
  >(STORAGE_KEYS.adviceRetakes, {});

  const courses = Array.isArray(storedCourses) ? storedCourses : DEFAULT_COURSES;
  const attendance = Array.isArray(storedAttendance)
    ? storedAttendance
    : DEFAULT_ATTENDANCE;
  const advice = buildAdvice(courses, attendance, courses.length);
  const selectableRetakes = [...advice.mandatory, ...advice.improvements];
  const includedRetakes = selectableRetakes.filter(
    (item) => retakeSelections[item.id] !== false,
  );
  const selectedGain = includedRetakes.reduce(
    (sum, item) => sum + (item.gain ?? 0),
    0,
  );
  const projectedCgpa = Math.min(
    4,
    advice.projection.currentCgpa + selectedGain,
  );
  const totalSelectedGain = Math.max(
    0,
    projectedCgpa - advice.projection.currentCgpa,
  );

  function setRetakeIncluded(id: string, included: boolean) {
    setRetakeSelections((current) => ({ ...current, [id]: included }));
  }

  const total = advice.mandatory.length + advice.improvements.length + advice.attendance.length;

  return (
    <div>
      <PageHeader
        eyebrow="Rules engine"
        title="Advice"
        description="Deterministic, explainable suggestions based on your saved grades and self-recorded attendance. Every suggestion shows its reason."
        actions={
          <span className="badge badge-warning">
            <Info className="h-3 w-3" /> Confirm with your advisor
          </span>
        }
      />

      <div className="card-soft mb-5 flex items-start gap-3 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <div>
          <p className="text-[11px] leading-5 text-muted">
            These are planning notes, not official IUB advice. Policies change
            — verify against current official IUB sources before making
            academic decisions. No AI model is involved in these calculations.
            Suggestions use your saved grade records (including graded rows
            from your latest IRAS snapshot) and self-recorded attendance.
          </p>
          {importedAt && (
            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
              <Clock className="h-3.5 w-3.5" />
              Last IRAS import:{" "}
              <span className="font-semibold text-ink-2">
                {formatDateTime(importedAt)}
              </span>
            </p>
          )}
        </div>
      </div>

      <section className="card mb-5 p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Best-case retake estimate</p>
            <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
              Potential CGPA improvement
            </h2>
            <p className="mt-1 text-xs text-muted">
              Include or exclude courses below. Each included retake assumes an A.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="badge badge-brand">
              {includedRetakes.length} of {selectableRetakes.length} included
            </span>
            <button
              type="button"
              onClick={() => setRetakeSelections({})}
              className="btn btn-ghost px-2.5 py-1.5 text-[10px]"
              title="Include all eligible retakes in the estimate"
            >
              Reset defaults
            </button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="card-soft min-w-0 px-4 py-3">
            <p className="break-words text-[9px] font-semibold uppercase tracking-wide text-muted sm:text-[10px]">
              Current CGPA
            </p>
            <p className="mt-1 text-base font-bold text-ink sm:text-xl">
              {advice.projection.currentCgpa.toFixed(2)}
            </p>
          </div>
          <div className="card-soft min-w-0 px-4 py-3">
            <p className="break-words text-[9px] font-semibold uppercase tracking-wide text-muted sm:text-[10px]">
              Max CGPA
            </p>
            <p className="mt-1 text-base font-bold text-brand sm:text-xl">
              {projectedCgpa.toFixed(2)}
            </p>
          </div>
          <div className="card-soft min-w-0 px-4 py-3">
            <p className="break-words text-[9px] font-semibold uppercase tracking-wide text-muted sm:text-[10px]">
              Max gain
            </p>
            <p className="mt-1 text-base font-bold text-success sm:text-xl">
              {formatGain(totalSelectedGain)}
            </p>
          </div>
        </div>
      </section>

      {total === 0 ? (
        <div className="card grid place-items-center p-10 text-center">
          <div>
            <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-success" />
            <h2 className="text-base font-semibold text-ink">
              Nothing urgent right now
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted">
              No mandatory retakes, improvement suggestions, or attendance
              alerts from the current data. Keep tracking your semester.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Mandatory */}
          <section className="card animate-in p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-danger">
                  <TriangleAlert className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <p className="eyebrow">Priority 1</p>
                  <h2 className="text-base font-semibold tracking-tight text-ink">
                    Mandatory retakes
                  </h2>
                </div>
              </div>
              <span className="badge">{advice.mandatory.length}</span>
            </div>

            <div className="mt-4 space-y-3">
              {advice.mandatory.length === 0 ? (
                <p className="card-soft p-4 text-xs text-muted">
                  No failed courses found in the latest attempts.
                </p>
              ) : (
                advice.mandatory.map((item) => (
                  <div key={item.id} className="card-soft p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-xs font-bold text-brand">
                        {item.courseCode}
                      </p>
                      <p className="text-sm font-semibold text-ink">
                        {item.courseTitle}
                      </p>
                      {item.grade && <GradeBadge grade={item.grade as "F"} />}
                      <span className="badge badge-danger">
                        Retake next semester
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-muted">
                      {item.reason}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-2">
                        <input
                          type="checkbox"
                          checked={retakeSelections[item.id] !== false}
                          onChange={(event) =>
                            setRetakeIncluded(item.id, event.currentTarget.checked)
                          }
                          className="h-4 w-4 rounded"
                        />
                        Include in projected CGPA
                      </label>
                      <Link
                        href="/cgpa"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline sm:ml-auto"
                      >
                        Plan the retake in the CGPA calculator{" "}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Improvements */}
          <section className="card animate-in p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                  <Sparkles className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <p className="eyebrow">Priority 2</p>
                  <h2 className="text-base font-semibold tracking-tight text-ink">
                    Improvement retakes
                  </h2>
                </div>
              </div>
              <span className="badge">{advice.improvements.length}</span>
            </div>
            <p className="mt-2 text-xs text-muted">
              Courses with the largest possible CGPA increase appear first. Each estimate assumes you retake the course and earn an A; higher credit courses can have a larger effect on your CGPA.
            </p>

            <div className="mt-4 space-y-3">
              {advice.improvements.length === 0 ? (
                <p className="card-soft p-4 text-xs text-muted">
                  No strong improvement retake candidates in the current data.
                </p>
              ) : (
                advice.improvements.map((item) => (
                  <div
                    key={item.id}
                    className="card-soft flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="grid h-16 w-24 shrink-0 place-items-center rounded-xl bg-brand-soft">
                      <div className="text-center">
                        <p className="text-lg font-semibold leading-none text-brand">
                          {formatGain(item.gain)}
                        </p>
                        <p className="mt-1 text-[10px] font-medium text-muted">
                          max gain
                        </p>
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-xs font-bold text-brand">
                          {item.courseCode}
                        </p>
                        <p className="text-sm font-semibold text-ink">
                          {item.courseTitle}
                        </p>
                        {item.grade && (
                          <GradeBadge grade={item.grade as "C+"} />
                        )}
                      </div>
                    </div>
                    <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-xs font-medium text-ink-2">
                      <input
                        type="checkbox"
                        checked={retakeSelections[item.id] !== false}
                        onChange={(event) =>
                          setRetakeIncluded(item.id, event.currentTarget.checked)
                        }
                        className="h-4 w-4 rounded"
                      />
                      Include
                    </label>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Attendance */}
          <section className="card animate-in p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-warning">
                  <ClipboardCheck className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <p className="eyebrow">Priority 3</p>
                  <h2 className="text-base font-semibold tracking-tight text-ink">
                    Attendance alerts
                  </h2>
                </div>
              </div>
              <span className="badge">{advice.attendance.length}</span>
            </div>

            <div className="mt-4 space-y-3">
              {advice.attendance.length === 0 ? (
                <p className="card-soft p-4 text-xs text-muted">
                  No self-recorded course is below the 60% planning threshold.
                </p>
              ) : (
                advice.attendance.map((item) => (
                  <div
                    key={item.id}
                    className="card-soft flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-xs font-bold text-brand">
                          {item.courseCode}
                        </p>
                        <p className="text-sm font-semibold text-ink">
                          {item.courseTitle}
                        </p>
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-muted">
                        {item.reason}
                      </p>
                    </div>
                    <Link
                      href="/attendance"
                      className="btn btn-secondary px-3 py-2 text-xs"
                    >
                      {item.percent?.toFixed(0)}% · Open attendance{" "}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Policy notes */}
      <section className="card animate-in mt-5 p-5 sm:p-6">
        <p className="eyebrow">Source notes</p>
        <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
          Rules used by this engine
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          From the project guide&apos;s summary of Spring 2026 policy notes.
          Recheck each semester with official IUB sources.
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {POLICY_NOTES.map((note) => (
            <li
              key={note}
              className="card-soft flex items-start gap-2.5 px-3.5 py-2.5 text-xs leading-5 text-ink-2"
            >
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
              {note}
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-5 text-[11px] leading-5 text-muted">
        This page is not official IUB advice and does not replace your academic
        advisor or the official Green Book.
      </p>
    </div>
  );
}
