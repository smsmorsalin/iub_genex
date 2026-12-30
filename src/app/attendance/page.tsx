"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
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
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { formatDateTime } from "@/lib/datetime";
import { DEFAULT_ATTENDANCE } from "@/lib/sample-data";
import {
  absencesUsed,
  attendancePercent,
  attendanceStatus,
  attendedNeededToRecover,
  canStillMiss,
  overallAttendancePercent,
  type AttendanceRecord,
} from "@/lib/attendance";
import {
  buildIrasAttendanceCandidates,
  parseIrasBridgeBundle,
  replaceIrasAttendance,
  type IrasBridgeBundle,
} from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

const STATUS_STYLES = {
  safe: {
    label: "On track",
    badge: "badge-success",
    text: "text-success",
    bar: "from-emerald-500 to-teal-400",
  },
  watch: {
    label: "Watch",
    badge: "badge-warning",
    text: "text-warning",
    bar: "from-amber-500 to-yellow-400",
  },
  risk: {
    label: "Below 60%",
    badge: "badge-danger",
    text: "text-danger",
    bar: "from-rose-500 to-orange-400",
  },
  empty: {
    label: "No classes yet",
    badge: "",
    text: "text-muted",
    bar: "from-slate-400 to-slate-300",
  },
} as const;

export default function AttendancePage() {
  const [storedRecords, setRecords, ready] = useStoredState<AttendanceRecord[]>(
    STORAGE_KEYS.attendance,
    DEFAULT_ATTENDANCE,
  );
  const records = Array.isArray(storedRecords)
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
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [planned, setPlanned] = useState("30");
  const [formError, setFormError] = useState("");

  const irasImportable = useMemo(() => {
    if (!bundleReady || !storedBundle) return null;
    const parsed = parseIrasBridgeBundle(storedBundle);
    if (!parsed.ok) return null;
    const result = buildIrasAttendanceCandidates(parsed.bundle);
    return result.candidates.length > 0 ? result : null;
  }, [bundleReady, storedBundle]);

  const overall = overallAttendancePercent(records);
  const overallStatus = attendanceStatus(overall);

  function importFromIras() {
    if (!irasImportable) return;
    const replaced = replaceIrasAttendance(irasImportable.candidates);
    setRecords(replaced);
    const semesterLabel = irasImportable.semester
      ? ` from ${irasImportable.semester}`
      : "";
    setImportNotice(
      `Replaced saved attendance with ${replaced.length} course${replaced.length === 1 ? "" : "s"}${semesterLabel} in your IRAS snapshot. Counts are unofficial IRAS class/attend values; planned totals default to classes held so far — set each planned total yourself. Confirm important decisions with your faculty or advisor.`,
    );
  }

  function updateRecord(id: string, patch: Partial<AttendanceRecord>) {
    setRecords((current) =>
      (Array.isArray(current) ? current : DEFAULT_ATTENDANCE).map((record) =>
        record.id === id ? { ...record, ...patch } : record,
      ),
    );
  }

  function mark(id: string, present: boolean) {
    const record = records.find((item) => item.id === id);
    if (!record) return;
    const nextHeld = Math.min(record.plannedTotal, record.held + 1);
    if (nextHeld === record.held) return;
    updateRecord(id, {
      held: nextHeld,
      attended: present ? Math.min(nextHeld, record.attended + 1) : record.attended,
    });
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
    const total = Number(planned);
    if (!cleanCode || !cleanTitle) {
      setFormError("Course code and title are required.");
      return;
    }
    if (!Number.isFinite(total) || total < 1 || total > 100) {
      setFormError("Planned classes must be between 1 and 100.");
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
        plannedTotal: Math.floor(total),
      },
    ]);
    setCode("");
    setTitle("");
    setPlanned("30");
    setFormError("");
  }

  function resetDemo() {
    setRecords(DEFAULT_ATTENDANCE);
  }

  return (
    <div>
      <PageHeader
        eyebrow="Academic tools"
        title="Attendance"
        description="Self-recorded class counts with a clear 60% planning threshold. This is unofficial and does not replace your IRAS attendance record."
        actions={
          <>
            <span className="badge badge-warning">
              <TriangleAlert className="h-3 w-3" /> Self-recorded, unofficial
            </span>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-secondary no-print"
            >
              <Printer className="h-4 w-4" /> Print report
            </button>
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

      {irasImportable && (
        <section className="card mb-5 flex flex-wrap items-center justify-between gap-3 border-[color-mix(in_srgb,var(--brand)_26%,transparent)] p-4 sm:p-5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">
              IRAS snapshot has{" "}
              {irasImportable.candidates.length} course
              {irasImportable.candidates.length === 1 ? "" : "s"} with class
              counts
              {irasImportable.semester
                ? ` for ${irasImportable.semester}`
                : ""}
            </p>
            <p className="mt-1 text-[11px] leading-5 text-muted">
              Uses the latest registered semester in your saved snapshot that
              has class counts, including graded rows, from your own account.{" "}
              {irasImportable.semester
                ? `Selected semester: ${irasImportable.semester}. `
                : ""}
              Titles are matched from the registered row, program catalog, or
              offered sections when available;{" "}
              {irasImportable.missingTitles > 0
                ? `${irasImportable.missingTitles} missing title${irasImportable.missingTitles === 1 ? " is" : "s are"} flagged. `
                : "any missing title stays flagged. "}
              IRAS does not include planned class totals, so they start at
              classes held so far — set each planned total yourself.{" "}
              {irasImportable.skipped > 0 &&
                `${irasImportable.skipped} row${irasImportable.skipped === 1 ? "" : "s"} without usable counts were skipped. `}
              <Link href="/import" className="font-semibold text-brand underline-offset-2 hover:underline">
                Review snapshot
              </Link>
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
          <button
            type="button"
            onClick={importFromIras}
            disabled={!ready}
            className="btn btn-primary no-print"
          >
            <Download className="h-4 w-4" /> Replace with IRAS attendance
          </button>
        </section>
      )}

      {importNotice && (
        <p
          role="status"
          className="no-print mb-5 rounded-xl border border-[color-mix(in_srgb,var(--success)_25%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3.5 py-3 text-[11px] leading-5 text-ink-2"
        >
          {importNotice}
        </p>
      )}

      {/* Overall */}
      <section className="card mb-5 overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <p className="eyebrow">Overall attendance</p>
            <div className="mt-2 flex flex-wrap items-end gap-3">
              <p
                className={`text-4xl font-semibold tracking-tight ${
                  STATUS_STYLES[overallStatus].text
                }`}
              >
                {overall === null ? "—" : `${overall.toFixed(1)}%`}
              </p>
              <span className={`badge ${STATUS_STYLES[overallStatus].badge}`}>
                {STATUS_STYLES[overallStatus].label}
              </span>
            </div>
            <p className="mt-2 text-xs text-muted">
              {records.reduce((sum, r) => sum + r.attended, 0)} attended of{" "}
              {records.reduce((sum, r) => sum + r.held, 0)} recorded classes
              across {records.length} course{records.length === 1 ? "" : "s"}.
            </p>
            <div className="relative mt-4 h-2.5 max-w-xl overflow-hidden rounded-full bg-surface-3">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${
                  STATUS_STYLES[overallStatus].bar
                }`}
                style={{ width: `${Math.min(100, overall ?? 0)}%` }}
              />
              <span
                className="absolute inset-y-0 w-px bg-ink/40"
                style={{ left: "60%" }}
                aria-hidden
              />
            </div>
            <p className="mt-1.5 text-[10px] text-muted">
              Marker shows the 60% threshold.
            </p>
          </div>

          <div className="card-soft flex items-center gap-3 p-4 md:max-w-[280px]">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            <p className="text-[11px] leading-4 text-muted">
              A 60% threshold is a planning note from the project guide. Confirm
              current rules with IUB before relying on it.
            </p>
          </div>
        </div>
      </section>

      {/* Course cards */}
      <section className="grid gap-4 md:grid-cols-2">
        {records.map((record) => {
          const percent = attendancePercent(record);
          const status = attendanceStatus(percent);
          const styles = STATUS_STYLES[status];
          const remaining = canStillMiss(record);
          const recovery = attendedNeededToRecover(record);
          const used = absencesUsed(record);
          const full = record.held >= record.plannedTotal;
          const absentDisabled = full;
          const presentDisabled = full;

          return (
            <article key={record.id} className="card animate-in p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-[11px] font-bold text-brand">
                    {record.code}
                  </p>
                  <h2 className="mt-0.5 truncate text-sm font-semibold text-ink">
                    {record.title}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  {record.source === "iras" && (
                    <span className="badge px-2 py-0.5 text-[9px]">
                      IRAS snapshot
                    </span>
                  )}
                  <span className={`badge ${styles.badge}`}>{styles.label}</span>
                  <button
                    type="button"
                    onClick={() => removeRecord(record.id)}
                    aria-label={`Delete ${record.code} attendance`}
                    className="btn btn-ghost no-print h-8 w-8 p-0 text-muted hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-end justify-between gap-3">
                <p
                  className={`text-3xl font-semibold tracking-tight ${styles.text}`}
                >
                  {percent === null ? "—" : `${percent.toFixed(1)}%`}
                </p>
                <p className="text-xs text-muted">
                  {record.attended} / {record.held} classes
                </p>
              </div>

              {record.source === "iras" && (
                <p className="mt-1.5 text-[10px] leading-4 text-muted">
                  Counts came from your IRAS snapshot; the planned total below is
                  your own estimate, not an official IUB number.
                </p>
              )}

              <div className="relative mt-2.5 h-2 overflow-hidden rounded-full bg-surface-3">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${styles.bar}`}
                  style={{ width: `${Math.min(100, percent ?? 0)}%` }}
                />
                <span
                  className="absolute inset-y-0 w-px bg-ink/40"
                  style={{ left: "60%" }}
                  aria-hidden
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
                <div className="card-soft px-3 py-2">
                  <p className="text-muted">Absences used</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">
                    {used}
                  </p>
                </div>
                <div className="card-soft px-3 py-2">
                  <p className="text-muted">
                    {remaining >= 0 ? "Can still miss" : "Over the limit by"}
                  </p>
                  <p
                    className={`mt-0.5 text-sm font-semibold ${
                      remaining < 0 ? "text-danger" : "text-ink"
                    }`}
                  >
                    {Math.abs(remaining)} class
                    {Math.abs(remaining) === 1 ? "" : "es"}
                  </p>
                </div>
              </div>

              {status === "risk" && recovery > 0 && (
                <p className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--danger)_22%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3 py-2 text-[11px] leading-5 text-ink-2">
                  Attend the next{" "}
                  <span className="font-semibold text-danger">
                    {recovery} class{recovery === 1 ? "" : "es"}
                  </span>{" "}
                  to get back to 60%.
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-[11px] text-muted">
                  Planned
                  <input
                    type="number"
                    min={Math.max(1, record.held)}
                    max="100"
                    className="input w-[68px] px-2 py-1 text-center text-xs"
                    value={record.plannedTotal}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      if (!Number.isFinite(value)) return;
                      updateRecord(record.id, {
                        plannedTotal: Math.max(
                          record.held,
                          Math.min(100, Math.max(0, Math.floor(value))),
                        ),
                      });
                    }}
                  />
                </label>

                <div className="no-print flex items-center gap-2">
                  <button
                    type="button"
                    disabled={absentDisabled}
                    onClick={() => mark(record.id, false)}
                    className="btn btn-secondary px-3 py-2 text-xs"
                  >
                    <Minus className="h-3.5 w-3.5" /> Absent
                  </button>
                  <button
                    type="button"
                    disabled={presentDisabled}
                    onClick={() => mark(record.id, true)}
                    className="btn btn-primary px-3 py-2 text-xs"
                  >
                    <Check className="h-3.5 w-3.5" /> Present
                  </button>
                </div>
              </div>
              {full && (
                <p className="mt-2 text-[10px] text-muted">
                  All {record.plannedTotal} planned classes are recorded.
                </p>
              )}
            </article>
          );
        })}
      </section>

      {/* Add course */}
      <form
        onSubmit={addCourse}
        className="card no-print mt-5 p-5 sm:p-6"
        aria-label="Add a course to track attendance"
      >
        <h2 className="text-sm font-semibold text-ink">Add course to track</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-[150px_minmax(0,1fr)_120px_auto] sm:items-end">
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
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">
              Planned classes
            </span>
            <input
              className="input"
              type="number"
              min="1"
              max="100"
              value={planned}
              onChange={(event) => setPlanned(event.target.value)}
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

      <p className="mt-5 text-[11px] leading-5 text-muted">
        Attendance is self-recorded or imported from your own IRAS snapshot and
        stored only in this browser. Imported counts are unofficial and may be
        stale or incomplete; they do not replace official IRAS attendance.
        Verify important decisions with your course faculty or advisor.
      </p>
    </div>
  );
}
