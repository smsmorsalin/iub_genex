"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Mail, MapPin, Search, UserRound } from "lucide-react";
import { captureError } from "@/lib/monitoring";
import { friendlyError } from "@/lib/supabase/errors";
import {
  listAdvisors,
  type AdvisorRow,
} from "@/lib/services/advisors";
import { listDepartments, type Department } from "@/lib/services/reviews";
import { ReportButton } from "./report-button";
import {
  EmptyNote,
  ErrorNote,
  LoadMoreButton,
  LoadingRow,
} from "./community-ui";

const PAGE_SIZE = 12;

export function AdvisorCommunity() {
  const [advisors, setAdvisors] = useState<AdvisorRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState("");

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listAdvisors(offset, PAGE_SIZE, true);
      setAdvisors((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setTotal(result.total);
      if (offset === 0) {
        const deptResult = await listDepartments(0, 200);
        setDepartments(deptResult.items);
      }
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load(0);
    });
    return () => {
      active = false;
    };
  }, [load]);

  const departmentMap = useMemo(
    () => new Map(departments.map((dept) => [dept.id, dept.name])),
    [departments],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return advisors;
    return advisors.filter((advisor) => {
      const dept = advisor.department_id
        ? departmentMap.get(advisor.department_id) ?? ""
        : "";
      return (
        advisor.full_name.toLowerCase().includes(query) ||
        (advisor.designation ?? "").toLowerCase().includes(query) ||
        dept.toLowerCase().includes(query) ||
        (advisor.office_location ?? "").toLowerCase().includes(query)
      );
    });
  }, [advisors, search, departmentMap]);

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
            <UserRound className="h-[18px] w-[18px]" />
          </span>
          <div>
            <p className="eyebrow">Community directory</p>
            <h2 className="text-base font-semibold tracking-tight text-ink">
              Advisor directory
            </h2>
          </div>
        </div>
        <span className="badge">{total} listed</span>
      </div>
      <p className="mt-2 text-[11px] leading-5 text-muted">
        Contact details are added only from official IUB sources, with a source
        note where provided. Missing details are left blank instead of guessed.
        If something is outdated, use the report button so a moderator can
        correct it.
      </p>

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
        <input
          className="input h-9 pl-9 text-xs"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Filter loaded advisors by name, department, or office"
          aria-label="Filter advisors"
        />
      </div>

      {error && (
        <div className="mt-3">
          <ErrorNote message={error} onRetry={() => void load(0)} />
        </div>
      )}

      {loading && advisors.length === 0 ? (
        <LoadingRow label="Loading advisors..." />
      ) : filtered.length === 0 ? (
        <div className="mt-3">
          <EmptyNote>
            {advisors.length === 0
              ? "No published advisor entries yet. Moderators add these only from official IUB sources."
              : "No loaded advisors match that filter."}
          </EmptyNote>
        </div>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {filtered.map((advisor) => (
            <li key={advisor.id} className="card-soft p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    {advisor.full_name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {[advisor.designation, advisor.department_id
                      ? departmentMap.get(advisor.department_id)
                      : null]
                      .filter(Boolean)
                      .join(" · ") || "Details not recorded"}
                  </p>
                </div>
                <ReportButton targetType="advisor" targetId={advisor.id} />
              </div>
              <dl className="mt-3 space-y-1.5 text-[11px]">
                {advisor.email && (
                  <div className="flex items-start gap-1.5 text-ink-2">
                    <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                    <dd className="min-w-0 break-all">{advisor.email}</dd>
                  </div>
                )}
                {(advisor.office_location || advisor.office_hours) && (
                  <div className="flex items-start gap-1.5 text-ink-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                    <dd className="min-w-0">
                      {[
                        advisor.office_location,
                        advisor.office_hours
                          ? `Hours: ${advisor.office_hours}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </dd>
                  </div>
                )}
              </dl>
              {(advisor.contact_url || advisor.source_note) && (
                <p className="mt-3 border-t border-line pt-2.5 text-[10px] leading-4 text-muted">
                  {advisor.contact_url && (
                    <>
                      <a
                        href={advisor.contact_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-brand underline underline-offset-2"
                      >
                        Official source
                      </a>
                      {advisor.source_note ? " · " : ""}
                    </>
                  )}
                  {advisor.source_note}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4">
        <LoadMoreButton
          loaded={advisors.length}
          total={total}
          loading={loading}
          onMore={() => void load(advisors.length)}
        />
      </div>
    </section>
  );
}
