"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { ProgressRing } from "@/components/progress-ring";
import { GradeBadge } from "@/components/grade-badge";
import {
  DEFAULT_ATTENDANCE,
  DEFAULT_COURSES,
} from "@/lib/sample-data";
import {
  computeCgpaFromRecords,
  computeEarnedCredits,
  computeGpaCredits,
  computeMissingCreditsCount,
  computeUniqueCourses,
  computeWithdrawals,
  getLatestAttempts,
  gradePointOf,
  type CourseRecord,
} from "@/lib/grades";
import {
  overallAttendancePercent,
  type AttendanceRecord,
} from "@/lib/attendance";
import { buildAdvice, formatGain } from "@/lib/advice";
import { formatDateTime } from "@/lib/datetime";
import {
  parseIrasBridgeBundle,
  summarizeIrasBundle,
  type IrasBridgeBundle,
} from "@/lib/iras";
import {
  applyIrasBridgeBundle,
  requestIrasBridgeBundle,
} from "@/lib/iras-extension";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

type Step = {
  key: string;
  title: string;
  detail: string;
  badge: string;
  badgeClass: string;
  icon: LucideIcon;
  iconClass: string;
};

const QUICK_LINKS = [
  {
    href: "/routine",
    title: "Course Planning",
    description: "Pick courses, get clash-free grids and backup sections.",
    icon: CalendarDays,
  },
  {
    href: "/cgpa",
    title: "Run a CGPA what-if",
    description: "Test new grades or a retake in seconds.",
    icon: Calculator,
  },
  {
    href: "/grades",
    title: "Review my grades",
    description: "Grouped transcript with retake and W handling.",
    icon: GraduationCap,
  },
  {
    href: "/attendance",
    title: "Check attendance",
    description: "Self-recorded percentages and how many classes you can miss.",
    icon: ClipboardCheck,
  },
];

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  iconClass,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint: string;
  iconClass: string;
}) {
  return (
    <div className="card animate-in p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
            {value}
          </p>
        </div>
        <span
          className={`grid h-9 w-9 place-items-center rounded-xl ${iconClass}`}
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className="mt-2 text-[11px] text-muted">{hint}</p>
    </div>
  );
}

export default function HomePage() {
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
  const [storedBundle] = useStoredState<IrasBridgeBundle | null>(
    STORAGE_KEYS.irasBundle,
    null,
  );
  const irasBundle = useMemo(() => {
    if (!storedBundle) return null;
    const parsed = parseIrasBridgeBundle(storedBundle);
    return parsed.ok ? parsed.bundle : null;
  }, [storedBundle]);
  const irasSummary = useMemo(
    () => (irasBundle ? summarizeIrasBundle(irasBundle) : null),
    [irasBundle],
  );
  const irasProfile = irasBundle?.profile ?? null;
  const lastImportAt = importedAt ?? irasBundle?.capturedAt ?? null;
  const [irasSyncing, setIrasSyncing] = useState(false);
  const [irasSyncNotice, setIrasSyncNotice] = useState<{
    text: string;
    tone: "success" | "warning" | "danger" | "muted";
  } | null>(null);

  async function handleManualIrasSync() {
    if (irasSyncing) return;
    setIrasSyncing(true);
    setIrasSyncNotice({
      tone: "muted",
      text: "Checking the Bridge extension for your latest IRAS snapshot...",
    });
    try {
      const response = await requestIrasBridgeBundle();
      if (response.status !== "ok") {
        setIrasSyncNotice({
          tone: response.status === "unavailable" ? "warning" : "muted",
          text: response.message,
        });
        return;
      }

      const applied = applyIrasBridgeBundle(
        response.bundle,
        irasBundle?.capturedAt ?? null,
      );
      switch (applied.status) {
        case "saved":
          setIrasSyncNotice({
            tone: "success",
            text:
              applied.warnings.length > 0
                ? "Latest IRAS data synced from the extension. Some optional fields were unavailable; the available snapshot is saved."
                : "Latest IRAS data synced from the extension and saved on this device.",
          });
          break;
        case "up-to-date":
          setIrasSyncNotice({
            tone: "muted",
            text: "Your latest IRAS snapshot is already saved on this device.",
          });
          break;
        case "older":
          setIrasSyncNotice({
            tone: "warning",
            text: "The extension has an older snapshot than the one saved here. Nothing was replaced.",
          });
          break;
        case "empty":
        case "invalid":
        case "storage-error":
          setIrasSyncNotice({
            tone: applied.status === "empty" ? "muted" : "danger",
            text: applied.message,
          });
          break;
      }
    } catch {
      setIrasSyncNotice({
        tone: "danger",
        text: "Could not read the extension response. Refresh this page and try again.",
      });
    } finally {
      setIrasSyncing(false);
    }
  }

  const courses = Array.isArray(storedCourses) ? storedCourses : DEFAULT_COURSES;
  const attendance = Array.isArray(storedAttendance)
    ? storedAttendance
    : DEFAULT_ATTENDANCE;
  const hasGrades = courses.length > 0;
  const hasAttendance = attendance.length > 0;

  const cgpa = computeCgpaFromRecords(courses);
  const earned = computeEarnedCredits(courses);
  const gpaCredits = computeGpaCredits(courses);
  const missingCredits = computeMissingCreditsCount(courses);
  const cgpaComplete = hasGrades && gpaCredits > 0 && missingCredits === 0;
  const uniqueCourses = computeUniqueCourses(courses);
  const withdrawals = computeWithdrawals(courses);
  const attendancePct = overallAttendancePercent(attendance);
  const advice = buildAdvice(courses, attendance);

  const steps: Step[] = [];
  for (const item of advice.mandatory.slice(0, 1)) {
    steps.push({
      key: item.id,
      title: `Retake ${item.courseCode}`,
      detail: `Latest grade is ${item.grade}. ${item.reason}`,
      badge: "Mandatory",
      badgeClass: "badge-danger",
      icon: TriangleAlert,
      iconClass: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-danger",
    });
  }
  for (const item of advice.improvements.slice(0, 1)) {
    steps.push({
      key: item.id,
      title: `Improvement retake: ${item.courseCode}`,
      detail: `Latest grade ${item.grade}. Maximum estimated CGPA gain is ${formatGain(
        item.gain,
      )} if you earn an A.`,
      badge: formatGain(item.gain),
      badgeClass: "badge-brand",
      icon: Sparkles,
      iconClass: "bg-brand-soft text-brand",
    });
  }
  for (const item of advice.attendance.slice(0, 1)) {
    steps.push({
      key: item.id,
      title: `Attendance alert: ${item.courseCode}`,
      detail: item.reason,
      badge: `${item.percent?.toFixed(0)}%`,
      badgeClass: "badge-warning",
      icon: ClipboardCheck,
      iconClass:
        "bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-warning",
    });
  }

  const gradedAttempts = getLatestAttempts(courses)
    .filter((attempt) => attempt.graded)
    .map((attempt) => ({
      ...attempt,
      gp: gradePointOf(attempt.record.grade) ?? 0,
    }))
    .sort((a, b) => a.gp - b.gp);

  const retakeCourses = getLatestAttempts(courses).filter(
    (attempt) => attempt.attempts > 1,
  ).length;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="animate-in relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,#4f46e5_0%,#6d28d9_52%,#a21caf_100%)] p-6 text-white shadow-[0_30px_70px_-30px_rgba(79,70,229,0.65)] sm:p-9">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-fuchsia-300/20 blur-2xl" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(255,255,255,0.16),transparent_35%)]" />

        <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.35fr)_auto] lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-white/90 backdrop-blur">
                Your academic workspace
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium text-white/80 backdrop-blur">
                <ShieldCheck className="h-3 w-3" /> Local-first
              </span>
            </div>
            <h1 className="mt-4 max-w-xl text-3xl font-semibold leading-[1.1] tracking-tight sm:text-[2.75rem]">
              Plan smarter.
              <br />
              Stress less.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/80 sm:text-[15px]">
              One clean workspace for course planning, CGPA, grades, and attendance.
              Everything runs on deterministic rules and stays in this browser.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleManualIrasSync()}
                disabled={irasSyncing}
                className="btn border border-white/25 bg-white/10 text-white backdrop-blur hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-70"
              >
                <RefreshCw
                  className={`h-4 w-4 ${irasSyncing ? "animate-spin" : ""}`}
                />
                {irasSyncing ? "Syncing IRAS data..." : "Sync IRAS data"}
              </button>
              <Link
                href="/routine"
                className="btn bg-white text-[#4338ca] shadow-lg hover:bg-white/90"
              >
                <CalendarDays className="h-4 w-4" />
                Course Planning
              </Link>
              <Link
                href="/cgpa"
                className="btn border border-white/25 bg-white/10 text-white backdrop-blur hover:bg-white/15"
              >
                <Calculator className="h-4 w-4" />
                Open CGPA calculator
              </Link>
            </div>
            {irasSyncNotice && (
              <p
                role="status"
                className={[
                  "mt-3 max-w-xl rounded-xl border px-3 py-2 text-[11px] leading-5 backdrop-blur",
                  irasSyncNotice.tone === "success"
                    ? "border-emerald-200/40 bg-emerald-300/15 text-white"
                    : irasSyncNotice.tone === "warning"
                      ? "border-amber-200/40 bg-amber-300/15 text-amber-50"
                      : irasSyncNotice.tone === "danger"
                        ? "border-red-200/40 bg-red-300/15 text-red-50"
                        : "border-white/20 bg-white/10 text-white/90",
                ].join(" ")}
              >
                {irasSyncNotice.text}
              </p>
            )}
            {(lastImportAt || irasProfile) && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {lastImportAt && (
                  <p className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1 text-[11px] text-white/85 backdrop-blur">
                    <Clock className="h-3.5 w-3.5" />
                    Last IRAS sync:{" "}
                    <span className="font-semibold text-white">
                      {formatDateTime(lastImportAt)}
                    </span>
                  </p>
                )}
                {irasProfile &&
                  (irasProfile.studentName || irasProfile.studentId) && (
                    <p className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1 text-[11px] text-white/85 backdrop-blur">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Fetched IRAS profile:{" "}
                      <span className="font-semibold text-white">
                        {irasProfile.studentName || "Name not provided"}
                      </span>
                      {irasProfile.studentId && (
                        <>
                          · ID{" "}
                          <span className="font-mono font-semibold text-white">
                            {irasProfile.studentId}
                          </span>
                        </>
                      )}
                    </p>
                  )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-center">
            <div className="rounded-full border border-white/15 bg-white/[0.07] p-2 backdrop-blur-sm">
              <ProgressRing
                value={cgpaComplete ? cgpa : 0}
                label={cgpaComplete ? cgpa.toFixed(2) : "—"}
                sublabel={
                  cgpaComplete
                    ? "Saved CGPA · 4.00 scale"
                    : missingCredits > 0
                      ? `Incomplete · ${missingCredits} missing cr`
                      : "Add grades to calculate"
                }
              />
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          icon={GraduationCap}
          label="CGPA"
          value={cgpaComplete ? cgpa.toFixed(2) : "—"}
          hint={
            cgpaComplete
              ? `${gpaCredits} credits counted · retake rules applied`
              : missingCredits > 0
                ? `Incomplete · ${missingCredits} graded course${missingCredits === 1 ? "" : "s"} missing credits`
                : "Add grade records to calculate"
          }
          iconClass="bg-brand-soft text-brand"
        />
        <StatCard
          icon={BookOpen}
          label="Credits earned"
          value={hasGrades ? String(earned) : "—"}
          hint={
            hasGrades
              ? `${uniqueCourses} graded courses completed`
              : "No grade records saved"
          }
          iconClass="bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-success"
        />
        <StatCard
          icon={ClipboardCheck}
          label="Attendance"
          value={attendancePct === null ? "—" : `${attendancePct.toFixed(1)}%`}
          hint="Self-recorded, unofficial"
          iconClass="bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-warning"
        />
        <StatCard
          icon={RefreshCw}
          label="Withdrawals"
          value={hasGrades ? String(withdrawals) : "—"}
          hint={
            hasGrades
              ? "Withdrawals without a later attempt"
              : "No grade records saved"
          }
          iconClass="bg-surface-3 text-ink-2"
        />
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* Advice preview */}
          <section className="card animate-in p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Rules engine</p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
                  Next best steps
                </h2>
              </div>
              <Link
                href="/advice"
                className="btn btn-ghost px-2.5 py-1.5 text-xs"
              >
                Open advice <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {steps.length === 0 ? (
              <div className="card-soft flex items-center gap-3 p-4 text-sm text-ink-2">
                <CheckCircle2 className="h-5 w-5 text-success" />
                {hasGrades || hasAttendance
                  ? "Nothing urgent in your saved records. Keep tracking your grades and attendance."
                  : "Add your grades and attendance to see personalized planning suggestions."}
              </div>
            ) : (
              <ul className="space-y-2.5">
                {steps.map((step) => {
                  const Icon = step.icon;
                  return (
                    <li
                      key={step.key}
                      className="card-soft flex items-start gap-3 p-3.5"
                    >
                      <span
                        className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${step.iconClass}`}
                      >
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-ink">
                            {step.title}
                          </p>
                          <span className={`badge ${step.badgeClass}`}>
                            {step.badge}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-5 text-muted">
                          {step.detail}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-4 text-[11px] leading-5 text-muted">
              Suggestions are deterministic estimates from the project&apos;s
              planning notes. Confirm academic decisions with your advisor.
            </p>
          </section>

          {/* Grade snapshot */}
          <section className="card animate-in p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Transcript snapshot</p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
                  Where the points come from
                </h2>
              </div>
              <Link
                href="/grades"
                className="btn btn-ghost px-2.5 py-1.5 text-xs"
              >
                All grades <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="space-y-3">
              {gradedAttempts.map((attempt) => (
                <div
                  key={attempt.code}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[180px_minmax(0,1fr)_44px]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink">
                      {attempt.record.code}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {attempt.record.title}
                    </p>
                  </div>
                  <div className="order-last col-span-2 h-2 overflow-hidden rounded-full bg-surface-3 sm:order-none sm:col-span-1">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand to-brand-2"
                      style={{ width: `${(attempt.gp / 4) * 100}%` }}
                    />
                  </div>
                  <div className="flex justify-end sm:justify-center">
                    <GradeBadge grade={attempt.record.grade} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[11px] text-muted">
              Latest graded attempt per course. W and I are not counted. Lower
              grades are shown first.
            </p>
          </section>
        </div>

        <div className="space-y-5">
          {/* Quick actions */}
          <section className="card animate-in p-5">
            <p className="eyebrow">Jump back in</p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
              Quick actions
            </h2>
            <div className="mt-4 space-y-2">
              {QUICK_LINKS.map(({ href, title, description, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="group flex items-start gap-3 rounded-2xl border border-transparent p-3 transition hover:border-line hover:bg-surface-2"
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {title}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" />
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-muted">
                      {description}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>

          {/* Snapshot */}
          <section className="card animate-in p-5">
            <p className="eyebrow">Semester snapshot</p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
              Your records
            </h2>
            <dl className="mt-4 space-y-2.5 text-sm">
              {[
                ["Graded credits", String(gpaCredits)],
                ["Earned credits", String(earned)],
                ["Courses completed", String(uniqueCourses)],
                ["Withdrawals recorded", String(withdrawals)],
                ["Retaken courses", String(retakeCourses)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex items-center justify-between border-b border-line pb-2.5 last:border-0 last:pb-0"
                >
                  <dt className="text-muted">{label}</dt>
                  <dd className="font-semibold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="card-soft mt-4 flex items-start gap-2.5 p-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
              <p className="text-[11px] leading-4 text-muted">
                {hasGrades || hasAttendance
                  ? "Your records are saved locally in this browser."
                  : "No academic records are saved yet. Add them on the Grades or Attendance page, or sync from IRAS."}
              </p>
            </div>
          </section>

          <section className="card animate-in p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="eyebrow">IRAS sync</p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
                  Latest snapshot
                </h2>
              </div>
              <Link
                href="/import"
                className="btn btn-secondary px-3 py-2 text-xs"
              >
                {irasSummary ? "Manage" : "Connect"}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            {irasSummary ? (
              <>
                {irasProfile &&
                  (irasProfile.studentName || irasProfile.studentId) && (
                    <div className="card-soft mt-4 px-3.5 py-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                        Fetched IRAS profile
                      </p>
                      <p className="mt-1 text-sm font-semibold text-ink">
                        {irasProfile.studentName || "Name not provided"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        Student ID:{" "}
                        <span className="font-mono font-semibold text-ink-2">
                          {irasProfile.studentId || "Not provided"}
                        </span>
                      </p>
                    </div>
                  )}
                <dl className="mt-4 space-y-2.5 text-sm">
                  {[
                    ["Offered sections", String(irasSummary.offeredSections)],
                    ["Registered courses", String(irasSummary.registeredCourses)],
                    [
                      "Graded rows",
                      String(irasSummary.gradedRegisteredCourses),
                    ],
                    [
                      "IRAS total earned credits",
                      irasSummary.totalCreditEarned !== null
                        ? String(irasSummary.totalCreditEarned)
                        : "—",
                    ],
                    ["Prerequisites", String(irasSummary.prerequisiteRows)],
                    ["Catalog courses", String(irasSummary.catalogCourses)],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between border-b border-line pb-2.5 last:border-0 last:pb-0"
                    >
                      <dt className="text-muted">{label}</dt>
                      <dd className="font-semibold text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-3 text-[11px] leading-5 text-muted">
                  Sanitized snapshot saved on this device. Graded rows feed My
                  Grades and the local CGPA calculation; attendance counts are
                  loaded on the Attendance page; requirements and credits are
                  on the Advisor page.
                </p>
              </>
            ) : (
              <p className="mt-3 text-[11px] leading-5 text-muted">
                No IRAS snapshot saved yet. Connect the Bridge extension on
                this PC to bring in offered courses, grades, attendance counts,
                catalogue requirements, earned credits, prerequisites, and the
                program course catalog.
              </p>
            )}
          </section>
        </div>
      </div>

    </div>
  );
}
