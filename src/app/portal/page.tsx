"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  Inbox,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Shield,
  Star,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { cn } from "@/lib/cn";
import {
  DEFAULT_ATTENDANCE,
  DEFAULT_CALC_ROWS,
  DEFAULT_COURSES,
} from "@/lib/sample-data";
import {
  computeCgpaFromRecords,
  computeGpaCredits,
  type CgpaRow,
  type CourseRecord,
} from "@/lib/grades";
import {
  overallAttendancePercent,
  type AttendanceRecord,
} from "@/lib/attendance";
import {
  CATEGORY_BADGE,
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  STATUS_BADGE,
  STATUS_LABELS,
  feedbackStats,
  filterFeedback,
  removeFeedbackEntry,
  updateFeedbackStatus,
  type FeedbackCategory,
  type FeedbackEntry,
  type FeedbackStatus,
} from "@/lib/feedback";
import {
  STORAGE_KEYS,
  clearAllAppData,
  readStorage,
  useStoredState,
} from "@/lib/storage";

function formatDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function PortalPage() {
  const [storedFeedback, setFeedback] = useStoredState<FeedbackEntry[]>(
    STORAGE_KEYS.feedback,
    [],
  );
  const [storedGrades, setGrades] = useStoredState<CourseRecord[]>(
    STORAGE_KEYS.grades,
    DEFAULT_COURSES,
  );
  const [storedAttendance, setAttendance] = useStoredState<AttendanceRecord[]>(
    STORAGE_KEYS.attendance,
    DEFAULT_ATTENDANCE,
  );
  const [storedCalc, setCalc] = useStoredState<CgpaRow[]>(
    STORAGE_KEYS.calc,
    DEFAULT_CALC_ROWS,
  );

  const feedback = useMemo(
    () => (Array.isArray(storedFeedback) ? storedFeedback : []),
    [storedFeedback],
  );
  const grades = Array.isArray(storedGrades) ? storedGrades : DEFAULT_COURSES;
  const attendance = Array.isArray(storedAttendance)
    ? storedAttendance
    : DEFAULT_ATTENDANCE;
  const calcRows = Array.isArray(storedCalc) ? storedCalc : DEFAULT_CALC_ROWS;

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<FeedbackStatus | "all">(
    "all",
  );
  const [categoryFilter, setCategoryFilter] = useState<
    FeedbackCategory | "all"
  >("all");
  const [notice, setNotice] = useState("");

  const stats = useMemo(() => feedbackStats(feedback), [feedback]);
  const visibleFeedback = useMemo(
    () =>
      filterFeedback(feedback, {
        query,
        status: statusFilter,
        category: categoryFilter,
      }),
    [feedback, query, statusFilter, categoryFilter],
  );

  const cgpa = computeCgpaFromRecords(grades);
  const countedCredits = computeGpaCredits(grades);
  const attendancePercent = overallAttendancePercent(attendance);

  function changeStatus(id: string, status: FeedbackStatus) {
    setFeedback((current) =>
      updateFeedbackStatus(
        Array.isArray(current) ? current : [],
        id,
        status,
      ),
    );
  }

  function deleteEntry(id: string) {
    if (!window.confirm("Delete this feedback entry from this device?")) return;
    setFeedback((current) =>
      removeFeedbackEntry(Array.isArray(current) ? current : [], id),
    );
  }

  function exportAll() {
    const payload = {
      exportedAt: new Date().toISOString(),
      note: "IUB Genex owner portal export (local data, unofficial prototype)",
      feedback,
      grades,
      attendance,
      cgpaCalculator: calcRows,
      irasImport: readStorage(STORAGE_KEYS.irasBundle, null),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "iub-genex-portal-export.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function restoreDemo() {
    setGrades(DEFAULT_COURSES);
    setAttendance(DEFAULT_ATTENDANCE);
    setCalc(DEFAULT_CALC_ROWS);
    setNotice(
      "Demo workspace restored: grades, attendance, and CGPA calculator rows are back to the fictional demo data. Feedback was kept.",
    );
  }

  function clearEverything() {
    if (
      !window.confirm(
      "Clear ALL local data on this device — grades, attendance, calculator rows, feedback, and saved IRAS import? This cannot be undone.",
      )
    ) {
      return;
    }
    clearAllAppData();
    window.location.reload();
  }

  const statusOptions: Array<{ value: FeedbackStatus | "all"; label: string }> =
    [
      { value: "all", label: "All statuses" },
      ...FEEDBACK_STATUSES.map((status) => ({
        value: status,
        label: STATUS_LABELS[status],
      })),
    ];

  return (
    <div>
      <PageHeader
        eyebrow="Owner tools"
        title="Owner portal"
        description="A single place to review feedback, watch the workspace, and maintain local data while IUB Genex is local-first."
        actions={
          <>
            <button
              type="button"
              onClick={exportAll}
              className="btn btn-secondary"
            >
              <Download className="h-4 w-4" /> Export all JSON
            </button>
            <Link href="/feedback" className="btn btn-primary">
              <MessageSquarePlus className="h-4 w-4" /> Feedback form
            </Link>
          </>
        }
      />

      <div className="card-soft mb-5 flex items-start gap-3 border-[color-mix(in_srgb,var(--warning)_26%,transparent)] p-4">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        <p className="text-[11px] leading-5 text-ink-2">
          <span className="font-semibold text-ink">
            Local prototype portal — no login yet.
          </span>{" "}
          Everything here lives in this browser, so this page is not private.
          Owner authentication, cross-device feedback sync, moderation tools,
          and rate limits arrive with the backend (tracked in the future
          roadmap).
        </p>
      </div>

      {/* Stats */}
      <section className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted">Total feedback</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
                {stats.total}
              </p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
              <Inbox className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            {stats.byStatus.new} new · {stats.byStatus.planned} planned ·{" "}
            {stats.byStatus.done} done
          </p>
        </div>
        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted">Average rating</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
                {stats.averageRating === null
                  ? "—"
                  : `${stats.averageRating.toFixed(1)}/5`}
              </p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-warning">
              <Star className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            {stats.ratedCount} of {stats.total} rated
          </p>
        </div>
        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted">Grade records</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
                {grades.length}
              </p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-success">
              <CheckCircle2 className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            {cgpa.toFixed(2)} CGPA over {countedCredits} credits
          </p>
        </div>
        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted">
                Attendance records
              </p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
                {attendance.length}
              </p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
              <Shield className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            {attendancePercent === null
              ? "No classes recorded"
              : `${attendancePercent.toFixed(1)}% self-recorded`}
          </p>
        </div>
      </section>

      {/* Feedback inbox */}
      <section className="card animate-in mb-5 overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-5">
          <div>
            <p className="eyebrow">Manage</p>
            <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-ink">
              Feedback inbox
            </h2>
            <p className="mt-1 text-xs text-muted">
              Review, triage, and export feedback from participants.
            </p>
          </div>
          <span className="badge badge-brand">
            {visibleFeedback.length} of {feedback.length} shown
          </span>
        </div>

        <div className="grid gap-2.5 border-b border-line bg-surface-2/50 p-4 sm:grid-cols-[minmax(0,1fr)_160px_180px]">
          <label className="relative block">
            <span className="sr-only">Search feedback</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              className="input pl-9"
              placeholder="Search message, name, page…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="sr-only">Filter by status</span>
            <select
              className="input"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as FeedbackStatus | "all")
              }
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="sr-only">Filter by type</span>
            <select
              className="input"
              value={categoryFilter}
              onChange={(event) =>
                setCategoryFilter(
                  event.target.value as FeedbackCategory | "all",
                )
              }
            >
              <option value="all">All types</option>
              {FEEDBACK_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
        </div>

        {feedback.length === 0 ? (
          <div className="grid place-items-center p-10 text-center">
            <div>
              <Inbox className="mx-auto mb-3 h-8 w-8 text-muted" />
              <h3 className="text-base font-semibold text-ink">
                No feedback yet
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted">
                When someone submits the feedback form on this device, it lands
                here with status <span className="font-semibold">New</span>.
              </p>
              <Link href="/feedback" className="btn btn-primary mt-4 text-xs">
                Open feedback form <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : visibleFeedback.length === 0 ? (
          <div className="grid place-items-center p-10 text-center">
            <div>
              <Search className="mx-auto mb-3 h-7 w-7 text-muted" />
              <h3 className="text-sm font-semibold text-ink">
                No feedback matches these filters
              </h3>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setStatusFilter("all");
                  setCategoryFilter("all");
                }}
                className="btn btn-secondary mt-3 text-xs"
              >
                Clear filters
              </button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {visibleFeedback.map((entry) => (
              <li key={entry.id} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "badge",
                        CATEGORY_BADGE[entry.category],
                      )}
                    >
                      {entry.category}
                    </span>
                    <span
                      className={cn("badge", STATUS_BADGE[entry.status])}
                    >
                      {STATUS_LABELS[entry.status]}
                    </span>
                    {entry.rating !== null && (
                      <span
                        className="inline-flex items-center gap-0.5 text-warning"
                        aria-label={`Rated ${entry.rating} out of 5`}
                      >
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={cn(
                              "h-3 w-3",
                              star <= (entry.rating ?? 0) && "fill-current",
                              star > (entry.rating ?? 0) && "opacity-35",
                            )}
                          />
                        ))}
                      </span>
                    )}
                    <span className="text-[11px] text-muted">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label>
                      <span className="sr-only">
                        Update status for feedback from{" "}
                        {entry.name || "anonymous"}
                      </span>
                      <select
                        className="input w-[132px] px-2.5 py-1.5 text-xs"
                        value={entry.status}
                        onChange={(event) =>
                          changeStatus(
                            entry.id,
                            event.target.value as FeedbackStatus,
                          )
                        }
                      >
                        {FEEDBACK_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {STATUS_LABELS[status]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => deleteEntry(entry.id)}
                      aria-label="Delete feedback entry"
                      title="Delete feedback"
                      className="btn btn-ghost h-8 w-8 p-0 text-muted hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-ink">
                  {entry.message}
                </p>

                <p className="mt-2.5 text-[11px] text-muted">
                  {entry.name || "Anonymous"} · {entry.role} · {entry.page}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Maintenance */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        {process.env.NODE_ENV !== "production" && (
          <section className="card animate-in p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                <RefreshCw className="h-[18px] w-[18px]" />
              </span>
              <div>
                <p className="eyebrow">Workspace</p>
                <h2 className="text-base font-semibold tracking-tight text-ink">
                  Restore demo data
                </h2>
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-muted">
              Resets grades, attendance, and CGPA calculator rows to the
              built-in fictional demo records. Your feedback inbox is kept.
            </p>
            <button
              type="button"
              onClick={restoreDemo}
              className="btn btn-secondary mt-4"
            >
              <RefreshCw className="h-4 w-4" /> Restore demo data
            </button>
            {notice && (
              <p
                role="status"
                className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--success)_25%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3 py-2 text-[11px] leading-5 text-ink-2"
              >
                {notice}
              </p>
            )}
          </section>
        )}

        <section className="card animate-in p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-danger">
              <Trash2 className="h-[18px] w-[18px]" />
            </span>
            <div>
              <p className="eyebrow">Danger zone</p>
              <h2 className="text-base font-semibold tracking-tight text-ink">
                Clear all local data
              </h2>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted">
            Removes grades, attendance, calculator rows, and all feedback from
            this browser. Theme preference is kept. This does not affect data
            on other devices.
          </p>
          <button
            type="button"
            onClick={clearEverything}
            className="btn btn-danger mt-4"
          >
            <Trash2 className="h-4 w-4" /> Clear all local data
          </button>
        </section>
      </div>

      {/* System status */}
      <section className="card animate-in mt-5 p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
            <Shield className="h-[18px] w-[18px]" />
          </span>
          <div>
            <p className="eyebrow">System status</p>
            <h2 className="text-base font-semibold tracking-tight text-ink">
              What is running today
            </h2>
          </div>
        </div>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {[
            {
              label: "Deterministic rules engine (CGPA, routine, attendance, advice)",
              status: "Active",
              badge: "badge-success",
            },
            {
              label: "Local browser storage on this device",
              status: "Active",
              badge: "badge-success",
            },
            {
              label: "Feedback form + owner portal",
              status: "Local-only prototype",
              badge: "badge-warning",
            },
            {
              label: "Accounts, backend sync, owner login, moderation bot, rate limits",
              status: "Planned",
              badge: "",
            },
          ].map((item) => (
            <li
              key={item.label}
              className="card-soft flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs leading-5 text-ink-2"
            >
              <span>{item.label}</span>
              <span className={cn("badge shrink-0", item.badge)}>
                {item.status}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[11px] leading-5 text-muted">
          System design items we are intentionally not building yet — rate
          limiting, request guards, queues, caching, monitoring, backups, and
          owner authentication — are tracked in{" "}
          <code className="rounded bg-surface-2 px-1 py-0.5 text-[10px]">
            iub_genex-future.md
          </code>
          .
        </p>
      </section>

      <p className="mt-5 text-[11px] leading-5 text-muted">
        Owner portal · Local-first prototype. Data never leaves this browser
        until the backend phase adds authenticated sync.
      </p>
    </div>
  );
}
