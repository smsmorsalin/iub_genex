"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowUpRight, ShieldCheck, UserRound } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ComingSoon } from "@/components/coming-soon";
import {
  parseIrasBridgeBundle,
  summarizeIrasBundle,
  type IrasBridgeBundle,
  type IrasCatalogueRow,
} from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

function display(value: string): string {
  return value.trim() || "—";
}

function formatCaptured(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "saved snapshot";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function AdvisorPage() {
  const [storedBundle, , ready] = useStoredState<IrasBridgeBundle | null>(
    STORAGE_KEYS.irasBundle,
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

  const adviceGroups = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of catalogue) {
      if (!row.advisorName) continue;
      map.set(row.advisorName, (map.get(row.advisorName) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [catalogue]);

  return (
    <div>
      <PageHeader
        eyebrow="Campus"
        title="Advisor"
        description="Advisor names and degree-requirement rows from your own saved IRAS catalogue snapshot. Contact details are added only from official IUB sources — never guessed."
        actions={
          bundle && catalogue.length > 0 ? (
            <span className="badge badge-brand">
              <ShieldCheck className="h-3 w-3" /> IRAS snapshot
            </span>
          ) : undefined
        }
      />

      {bundle && summary && catalogue.length > 0 ? (
        <div className="space-y-5">
          <div className="card-soft flex items-start gap-3 border-[color-mix(in_srgb,var(--warning)_26%,transparent)] p-4">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <p className="text-[11px] leading-5 text-ink-2">
              <span className="font-semibold text-ink">
                Unofficial planning snapshot.
              </span>{" "}
              Captured {formatCaptured(bundle.capturedAt)} from your own
              account. IRAS rows can be outdated; this page does not invent
              emails, offices, designations, or degree rules. Confirm advisor
              assignments and requirements with official IUB sources or your
              advisor.
            </p>
          </div>

          <section className="card animate-in p-5 sm:p-6">
            <p className="eyebrow">From your catalogue</p>
            <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
              Advisor name{adviceGroups.length === 1 ? "" : "s"} listed
            </h2>
            {adviceGroups.length > 0 ? (
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {adviceGroups.map(([advisor, rows]) => (
                  <li key={advisor} className="card-soft flex items-start gap-3 px-3.5 py-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                      <UserRound className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {advisor}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-4 text-muted">
                        Listed on {rows} catalogue row{rows === 1 ? "" : "s"}.
                        Contact details not in the snapshot.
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
                <p className="eyebrow">Degree requirements</p>
                <h2 className="mt-0.5 text-sm font-semibold tracking-tight text-ink">
                  Catalogue rows ({catalogue.length})
                </h2>
              </div>
              <span className="badge">
                {summary.groups.length} group
                {summary.groups.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="bg-surface-2/60 text-[10px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Group</th>
                    <th className="px-3 py-2.5 font-semibold">Type</th>
                    <th className="px-3 py-2.5 font-semibold">Advisor</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Earned</th>
                    <th className="px-3 py-2.5 text-right font-semibold">GPA cr</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Done</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Min–max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {catalogue.map((row: IrasCatalogueRow, index) => (
                    <tr key={`${row.groupName}-${row.courseType}-${index}`}>
                      <td className="px-4 py-3 font-medium text-ink">
                        {display(row.groupName)}
                      </td>
                      <td className="px-3 py-3 text-ink-2">{display(row.courseType)}</td>
                      <td className="px-3 py-3 text-ink-2">{display(row.advisorName)}</td>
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
                        {display(row.minRequirement)}–{display(row.maxRequirement)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3.5">
              <p className="text-[11px] leading-5 text-muted">
                Credit totals and requirement ranges are copied from the IRAS
                catalogue response as-is. Degree rules can change; verify with
                your advisor.
              </p>
              <Link href="/import" className="btn btn-secondary px-3 py-2 text-xs">
                IRAS import <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>
        </div>
      ) : (
        <>
          <ComingSoon
            icon={<UserRound className="h-8 w-8" />}
            title="Advisor directory is planned"
            description="Official directory details (designation, department, email, office) will be added only from official iub.ac.bd pages, with a clear source and verification date. Once you save an IRAS snapshot with catalogue rows, advisor names appear here from your own snapshot."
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
