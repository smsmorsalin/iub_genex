"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Clock,
  GraduationCap,
  ListChecks,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ComingSoon } from "@/components/coming-soon";
import { formatDateTime } from "@/lib/datetime";
import {
  parseIrasBridgeBundle,
  summarizeIrasBundle,
  type IrasBridgeBundle,
  type IrasCatalogCourse,
  type IrasCatalogueRow,
  type IrasCourseGroupCredit,
  type IrasPrerequisite,
} from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

function display(value: string): string {
  return value.trim() || "—";
}

function displayNumber(value: number | null): string {
  return value === null ? "—" : String(value);
}

export default function AdvisorPage() {
  const [storedBundle, , ready] = useStoredState<IrasBridgeBundle | null>(
    STORAGE_KEYS.irasBundle,
    null,
  );
  const [importedAt] = useStoredState<string | null>(
    STORAGE_KEYS.irasImportedAt,
    null,
  );

  const bundle = useMemo(() => {
    if (!ready || !storedBundle) return null;
    const result = parseIrasBridgeBundle(storedBundle);
    return result.ok ? result.bundle : null;
  }, [ready, storedBundle]);

  const summary = useMemo(
    () => (bundle ? summarizeIrasBundle(bundle) : null),
    [bundle],
  );
  const catalogue = useMemo(() => bundle?.catalogue ?? [], [bundle]);
  const groupCredits = useMemo(
    () => bundle?.courseGroupCredits ?? [],
    [bundle],
  );
  const prerequisites = useMemo(() => bundle?.prerequisites ?? [], [bundle]);
  const catalogCourses = useMemo(() => bundle?.catalogCourses ?? [], [bundle]);

  const adviceGroups = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of catalogue) {
      if (!row.advisorName) continue;
      map.set(row.advisorName, (map.get(row.advisorName) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [catalogue]);

  const hasSnapshotData =
    catalogue.length > 0 ||
    groupCredits.length > 0 ||
    prerequisites.length > 0 ||
    catalogCourses.length > 0;

  return (
    <div>
      <PageHeader
        eyebrow="Campus"
        title="Advisor"
        description="Advisor names, degree requirements, earned credits by group, prerequisites, and the program course catalog from your own saved IRAS snapshot. Contact details are added only from official IUB sources — never guessed."
        actions={
          bundle && hasSnapshotData ? (
            <span className="badge badge-brand">
              <ShieldCheck className="h-3 w-3" /> IRAS snapshot
            </span>
          ) : undefined
        }
      />

      {bundle && summary && hasSnapshotData ? (
        <div className="space-y-5">
          <div className="card-soft flex items-start gap-3 border-[color-mix(in_srgb,var(--warning)_26%,transparent)] p-4">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="text-[11px] leading-5 text-ink-2">
                <span className="font-semibold text-ink">
                  Unofficial planning snapshot.
                </span>{" "}
                Captured {formatDateTime(bundle.capturedAt)} from your own
                account. IRAS rows can be outdated; this page does not invent
                emails, offices, designations, or degree rules. Confirm advisor
                assignments and requirements with official IUB sources or your
                advisor.
              </p>
              <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                <Clock className="h-3.5 w-3.5" />
                Last IRAS import:{" "}
                <span className="font-semibold text-ink-2">
                  {formatDateTime(importedAt ?? bundle.capturedAt)}
                </span>
                {!importedAt && " (estimated from capture time)"}
              </p>
            </div>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <section className="card animate-in p-5 sm:p-6">
              <p className="eyebrow">From your catalogue</p>
              <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
                Advisor name{adviceGroups.length === 1 ? "" : "s"} listed
              </h2>
              {adviceGroups.length > 0 ? (
                <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {adviceGroups.map(([advisor, rows]) => (
                    <li
                      key={advisor}
                      className="card-soft flex items-start gap-3 px-3.5 py-3"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                        <UserRound className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {advisor}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-4 text-muted">
                          Listed on {rows} catalogue row
                          {rows === 1 ? "" : "s"}. Contact details not in the
                          snapshot.
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-muted">
                  The snapshot&apos;s catalogue rows did not include an advisor
                  name.
                </p>
              )}
            </section>

            <section className="card animate-in overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <div>
                  <p className="eyebrow">Credit totals</p>
                  <h2 className="mt-0.5 text-sm font-semibold tracking-tight text-ink">
                    Credits by course group
                  </h2>
                </div>
                {summary.totalCreditEarned !== null && (
                  <span className="badge badge-success">
                    {summary.totalCreditEarned} total earned
                  </span>
                )}
              </div>
              {groupCredits.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-left text-xs">
                    <thead className="bg-surface-2/60 text-[10px] uppercase tracking-wide text-muted">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Course group</th>
                        <th className="px-3 py-2.5 text-right font-semibold">
                          Group earned
                        </th>
                        <th className="px-3 py-2.5 text-right font-semibold">
                          Waived
                        </th>
                        <th className="px-4 py-2.5 text-right font-semibold">
                          Total earned
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {groupCredits.map(
                        (row: IrasCourseGroupCredit, index) => (
                          <tr key={`${row.courseGroupId}-${index}`}>
                            <td className="px-4 py-3 font-medium text-ink">
                              {display(row.courseGroupName)}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums text-ink-2">
                              {displayNumber(row.groupCreditEarned)}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums text-ink-2">
                              {displayNumber(row.waivedCredit)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-ink-2">
                              {displayNumber(row.totalCreditEarned)}
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="px-5 py-4 text-xs leading-5 text-muted">
                  No credit-by-group rows in this snapshot. Re-sync from the
                  extension after updating it to capture earned credits.
                </p>
              )}
              <p className="border-t border-line px-5 py-3 text-[11px] leading-5 text-muted">
                Totals are copied from your IRAS credit-group response as-is.
                Official CGPA is not stored; compute CGPA on the CGPA page from
                fetched grades and credits.
              </p>
            </section>
          </div>

          {prerequisites.length > 0 && (
            <section className="card animate-in overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                    <ListChecks className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <p className="eyebrow">Course rules</p>
                    <h2 className="text-sm font-semibold tracking-tight text-ink">
                      Prerequisites ({prerequisites.length})
                    </h2>
                  </div>
                </div>
              </div>
              <div className="max-h-96 overflow-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="sticky top-0 bg-surface-2 text-[10px] uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Course</th>
                      <th className="px-3 py-2.5 font-semibold">
                        Requires
                      </th>
                      <th className="px-3 py-2.5 font-semibold">
                        Prerequisite name
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Grade
                      </th>
                      <th className="px-4 py-2.5 text-right font-semibold">
                        Grade point
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {prerequisites.map((row: IrasPrerequisite, index) => (
                      <tr key={`${row.courseId}-${row.preReqCourseId}-${index}`}>
                        <td className="px-4 py-2.5 font-mono font-semibold text-brand">
                          {row.courseId}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-ink-2">
                          {row.preReqCourseId}
                        </td>
                        <td className="px-3 py-2.5 text-ink-2">
                          {display(row.courseName)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium text-ink">
                          {display(row.grade)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-ink-2">
                          {row.gradePoint === null
                            ? "—"
                            : row.gradePoint.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-line px-5 py-3 text-[11px] leading-5 text-muted">
                Rows are shown as sent by IRAS for your own account. Prerequisite
                rules and grade requirements can change — confirm with your
                advisor before planning registration.
              </p>
            </section>
          )}

          {catalogue.length > 0 && (
            <section className="card animate-in overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                    <GraduationCap className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <p className="eyebrow">Degree requirements</p>
                    <h2 className="text-sm font-semibold tracking-tight text-ink">
                      Catalogue rows ({catalogue.length})
                    </h2>
                  </div>
                </div>
                <span className="badge">
                  {summary.groups.length} group
                  {summary.groups.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="bg-surface-2/60 text-[10px] uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Group</th>
                      <th className="px-3 py-2.5 font-semibold">Type</th>
                      <th className="px-3 py-2.5 font-semibold">Advisor</th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Attempted
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Earned
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        GPA cr
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Done
                      </th>
                      <th className="px-4 py-2.5 text-right font-semibold">
                        Min–max
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {catalogue.map((row: IrasCatalogueRow, index) => (
                      <tr key={`${row.groupName}-${row.courseType}-${index}`}>
                        <td className="px-4 py-3 font-medium text-ink">
                          {display(row.groupName)}
                        </td>
                        <td className="px-3 py-3 text-ink-2">
                          {display(row.courseType)}
                        </td>
                        <td className="px-3 py-3 text-ink-2">
                          {display(row.advisorName)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-ink-2">
                          {display(row.creditsAttempted)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-ink-2">
                          {display(row.creditsEarned)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-ink-2">
                          {display(row.creditsForGpa)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-ink-2">
                          {display(row.doneCredit)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink-2">
                          {display(row.minRequirement)}–
                          {display(row.maxRequirement)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3.5">
                <p className="text-[11px] leading-5 text-muted">
                  Credit totals and requirement ranges are copied from the IRAS
                  catalogue response as-is. Degree rules can change; verify
                  with your advisor.
                </p>
                <Link
                  href="/import"
                  className="btn btn-secondary px-3 py-2 text-xs"
                >
                  IRAS import <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>
          )}

          {catalogCourses.length > 0 && (
            <section className="card animate-in overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                    <BookOpen className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <p className="eyebrow">Program catalog</p>
                    <h2 className="text-sm font-semibold tracking-tight text-ink">
                      Catalog courses ({catalogCourses.length})
                    </h2>
                  </div>
                </div>
                <span className="badge">
                  Titles, credits, and groups used to enrich grades
                </span>
              </div>
              <div className="max-h-80 overflow-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="sticky top-0 bg-surface-2 text-[10px] uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Code</th>
                      <th className="px-3 py-2.5 font-semibold">Course title</th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Credits
                      </th>
                      <th className="px-4 py-2.5 font-semibold">Group</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {catalogCourses.map(
                      (course: IrasCatalogCourse, index) => (
                        <tr key={`${course.courseId}-${index}`}>
                          <td className="px-4 py-2.5 font-mono font-semibold text-brand">
                            {course.courseId}
                          </td>
                          <td className="px-3 py-2.5 text-ink-2">
                            {display(course.courseName)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-ink-2">
                            {course.credits > 0 ? course.credits : "—"}
                          </td>
                          <td className="px-4 py-2.5 text-ink-2">
                            {display(course.groupName)}
                          </td>
                        </tr>
                      ),
                    )}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-line px-5 py-3 text-[11px] leading-5 text-muted">
                Catalog rows come from the Foundation and Major catalog
                responses for your own account. A missing credit or title is
                left blank rather than guessed.
              </p>
            </section>
          )}
        </div>
      ) : (
        <>
          <ComingSoon
            icon={<UserRound className="h-8 w-8" />}
            title="Advisor directory is planned"
            description="Official directory details (designation, department, email, office) will be added only from official iub.ac.bd pages, with a clear source and verification date. Once you save an IRAS snapshot, advisor names, degree requirements, earned credits by group, prerequisites, and the program course catalog appear here from your own snapshot."
            bullets={[
              "Name, designation, department, email, and office from official IUB pages.",
              "Every entry shows its source link and a last-checked date.",
              "When a detail is missing, show 'not found' instead of guessing.",
              "Admin updates with a review log; students can suggest corrections.",
            ]}
          />
          <div className="mt-5 flex justify-center">
            <Link href="/import" className="btn btn-secondary">
              Open IRAS import <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
