"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock, ShieldCheck, UserRound, Users } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { formatDateTime } from "@/lib/datetime";
import {
  parseIrasBridgeBundle,
  type IrasBridgeBundle,
  type IrasOfferedSection,
} from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

type FacultyGroup = {
  name: string;
  courses: Array<{
    courseId: string;
    courseName: string;
    section: number;
    semester: string;
  }>;
};

export function FacultyDirectory() {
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

  const facultyGroups = useMemo<FacultyGroup[]>(() => {
    if (!bundle) return [];
    const map = new Map<string, FacultyGroup>();
    for (const section of bundle.offeredSections as IrasOfferedSection[]) {
      const name = section.faculty.trim();
      if (!name) continue;
      const group = map.get(name) ?? { name, courses: [] };
      group.courses.push({
        courseId: section.courseId,
        courseName: section.courseName,
        section: section.section,
        semester: section.semester,
      });
      map.set(name, group);
    }
    return Array.from(map.values())
      .map((group) => ({
        ...group,
        courses: group.courses.sort((a, b) =>
          `${a.courseId}|${a.section}`.localeCompare(
            `${b.courseId}|${b.section}`,
          ),
        ),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [bundle]);

  return (
    <div className="space-y-5">
      {bundle && facultyGroups.length > 0 && (
        <>
          <div className="card-soft flex items-start gap-3 border-[color-mix(in_srgb,var(--warning)_26%,transparent)] p-4">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="text-[11px] leading-5 text-ink-2">
                <span className="font-semibold text-ink">
                  Unofficial planning snapshot.
                </span>{" "}
                Names and course sections below are copied from the offered
                courses in your own saved IRAS snapshot. This page does not
                invent designations, departments, emails, offices, or reviews.
                Verify current assignments with official IUB sources or your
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

          <section className="card animate-in p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                  <Users className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <p className="eyebrow">From your offered sections</p>
                  <h2 className="text-base font-semibold tracking-tight text-ink">
                    Faculty names listed ({facultyGroups.length})
                  </h2>
                </div>
              </div>
              <Link
                href="/import"
                className="btn btn-secondary px-3 py-2 text-xs"
              >
                Review snapshot <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {facultyGroups.map((group) => (
                <li key={group.name} className="card-soft px-4 py-3.5">
                  <div className="flex items-start gap-2.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                      <UserRound className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">
                        {group.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        Listed for {group.courses.length} section
                        {group.courses.length === 1 ? "" : "s"} in your offered
                        snapshot. Contact details not in the snapshot.
                      </p>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1.5 border-t border-line pt-2.5">
                    {group.courses.map((course, index) => (
                      <li
                        key={`${course.courseId}-${course.section}-${index}`}
                        className="flex items-start justify-between gap-2 text-[11px]"
                      >
                        <span className="min-w-0">
                          <span className="font-mono font-semibold text-brand">
                            {course.courseId}
                          </span>
                          <span className="text-muted">
                            {" "}
                            · Sec {course.section || "—"}
                            {course.courseName ? ` · ${course.courseName}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-muted">
                          {course.semester || "Semester unknown"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[11px] leading-5 text-muted">
              Faculty names appear only when IRAS includes them in an offered
              section. A missing name is left out rather than guessed.
            </p>
          </section>
        </>
      )}

      <ComingSoon
        icon={<Users className="h-8 w-8" />}
        title="Faculty reviews and discussion are planned"
        description="Structured, anonymous-at-display reviews stay deferred until moderation, reporting, correction, and bad-word cleanup workflows are ready. Faculty names from your own IRAS snapshot can appear above, but no student reviews are collected yet."
        bullets={[
          "One review per student, per course, per faculty; anonymous to others but linked to an account for moderation.",
          "Structured ratings: clarity, fairness, workload, grading ease, and helpfulness.",
          "Tags appear only after at least 5 reviews, always with the review count.",
          "Report button, moderator queue, and a way for faculty to reply or request correction.",
          "Bad words are blocked in user-written fields; a moderation bot handles cleanup and review before anything is published (planned, not active yet).",
          "'Has taken this course' is self-declared unless verified by an authorized import.",
        ]}
      />

      {!bundle && (
        <div className="flex justify-center">
          <Link href="/import" className="btn btn-secondary">
            Open IRAS import <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </div>
  );
}
