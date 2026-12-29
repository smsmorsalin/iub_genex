"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  Clock3,
  Layers,
  RotateCcw,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { WeeklyGrid } from "@/components/weekly-grid";
import {
  backupSectionsFor,
  generateRoutines,
  parseTime,
  passesPrefs,
  type RoutinePrefs,
  type Section,
} from "@/lib/routine";
import {
  DEFAULT_SECTIONS,
  DEFAULT_SELECTED_COURSES,
} from "@/lib/routine-data";
import {
  irasBundleToSections,
  parseIrasBridgeBundle,
  type IrasBridgeBundle,
} from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import { cn } from "@/lib/cn";

const DAY_OPTIONS = [
  { code: "A", label: "Sat" },
  { code: "S", label: "Sun" },
  { code: "M", label: "Mon" },
  { code: "T", label: "Tue" },
  { code: "W", label: "Wed" },
  { code: "R", label: "Thu" },
];

const EARLIEST_OPTIONS = [
  { value: "", label: "Any time" },
  { value: "540", label: "Not before 9:00 AM" },
  { value: "600", label: "Not before 10:00 AM" },
  { value: "660", label: "Not before 11:00 AM" },
];

type CourseInfo = {
  courseId: string;
  courseName: string;
  credit: number;
  kind: "Theory" | "Lab";
  sections: Section[];
};

function formatCapturedDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "saved";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

function formatTimeLabel(slot: string) {
  const parsed = parseTime(slot);
  if (!parsed) return "Time TBA";
  const start = `${String(Math.floor(parsed.start / 60)).padStart(2, "0")}:${String(
    parsed.start % 60,
  ).padStart(2, "0")}`;
  const end = `${String(Math.floor(parsed.end / 60)).padStart(2, "0")}:${String(
    parsed.end % 60,
  ).padStart(2, "0")}`;
  return `${slot.split(":")[0]} · ${start}–${end}`;
}

export default function RoutinePage() {
  const [storedBundle, , storedReady] = useStoredState<IrasBridgeBundle | null>(
    STORAGE_KEYS.irasBundle,
    null,
  );
  const [selected, setSelected] =
    useState<string[]>(DEFAULT_SELECTED_COURSES);
  const [earliestStart, setEarliestStart] = useState("");
  const [daysOff, setDaysOff] = useState<string[]>([]);
  const [routineIndex, setRoutineIndex] = useState(0);

  const importedBundle = useMemo(() => {
    if (!storedReady || !storedBundle) return null;
    const result = parseIrasBridgeBundle(storedBundle);
    return result.ok && result.bundle.offeredSections.length > 0
      ? result.bundle
      : null;
  }, [storedReady, storedBundle]);

  const allSections = useMemo(
    () => (importedBundle ? irasBundleToSections(importedBundle) : DEFAULT_SECTIONS),
    [importedBundle],
  );

  const catalog = useMemo(() => {
    const map = new Map<string, CourseInfo>();
    for (const section of allSections) {
      const existing = map.get(section.courseId);
      if (existing) {
        existing.sections.push(section);
      } else {
        map.set(section.courseId, {
          courseId: section.courseId,
          courseName: section.courseName,
          credit: section.credit,
          kind: section.kind,
          sections: [section],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.courseId.localeCompare(b.courseId),
    );
  }, [allSections]);

  const activeSelected = useMemo(
    () =>
      selected.filter((id) =>
        catalog.some((course) => course.courseId === id),
      ),
    [selected, catalog],
  );

  const prefs: RoutinePrefs = useMemo(
    () => ({
      earliestStart: earliestStart ? Number(earliestStart) : null,
      daysOff,
      limit: 8,
    }),
    [earliestStart, daysOff],
  );

  const routines = useMemo(
    () => generateRoutines(allSections, activeSelected, prefs),
    [allSections, activeSelected, prefs],
  );

  const activeIndex = Math.min(
    routineIndex,
    Math.max(0, routines.length - 1),
  );
  const activeRoutine = routines[activeIndex];
  const backups = useMemo(
    () =>
      activeRoutine
        ? backupSectionsFor(activeRoutine, allSections, prefs)
        : [],
    [activeRoutine, allSections, prefs],
  );

  const selectedCredits = useMemo(
    () =>
      catalog
        .filter((course) => activeSelected.includes(course.courseId))
        .reduce((sum, course) => sum + course.credit, 0),
    [catalog, activeSelected],
  );

  const unavailable = useMemo(
    () =>
      catalog.filter(
        (course) =>
          activeSelected.includes(course.courseId) &&
          !course.sections.some(
            (section) => section.seats > 0 && passesPrefs(section, prefs),
          ),
      ),
    [catalog, activeSelected, prefs],
  );

  function toggleCourse(courseId: string) {
    setSelected((current) => {
      const valid = current.filter((id) =>
        catalog.some((course) => course.courseId === id),
      );
      return valid.includes(courseId)
        ? valid.filter((id) => id !== courseId)
        : [...valid, courseId];
    });
    setRoutineIndex(0);
  }

  function toggleDayOff(code: string) {
    setDaysOff((current) =>
      current.includes(code)
        ? current.filter((day) => day !== code)
        : [...current, code],
    );
    setRoutineIndex(0);
  }

  function resetPreferences() {
    setSelected(importedBundle ? [] : DEFAULT_SELECTED_COURSES);
    setEarliestStart("");
    setDaysOff([]);
    setRoutineIndex(0);
  }

  const unknownSections = activeRoutine
    ? activeRoutine.filter((section) => parseTime(section.time) === null)
    : [];

  return (
    <div>
      <PageHeader
        eyebrow="Planner"
        title="Routine builder"
        description={
          importedBundle
            ? "Pick courses and generate clash-free weekly grids from your saved IRAS import. Times use the observed day codes: Sat–Thu, with R = Thursday."
            : DEFAULT_SECTIONS.length > 0
              ? "Pick courses and generate clash-free weekly grids from the demo catalog. Times use the observed day codes: Sat–Thu, with R = Thursday."
              : "Import your current offered sections from IRAS to build a clash-free routine. You can upload a bridge JSON file if you do not have the browser extension."
        }
        actions={
          <>
            <span className="badge badge-brand">
              <Sparkles className="h-3 w-3" />{" "}
              {importedBundle
                ? `IRAS import · ${formatCapturedDate(importedBundle.capturedAt)}`
                : DEFAULT_SECTIONS.length > 0
                  ? "Fictional demo sections"
                  : "No IRAS sections imported"}
            </span>
            <button
              type="button"
              onClick={resetPreferences}
              className="btn btn-secondary"
            >
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          </>
        }
      />

      {!importedBundle && DEFAULT_SECTIONS.length === 0 && (
        <section className="card-soft mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-xs leading-5 text-ink-2">
            No live sections are saved in this browser yet. Import your own
            IRAS snapshot to populate the routine builder.
          </p>
          <Link href="/import" className="btn btn-secondary px-3 py-2 text-xs">
            Open IRAS import
          </Link>
        </section>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[330px_minmax(0,1fr)]">
        {/* Left controls */}
        <div className="space-y-5 lg:sticky lg:top-6">
          <section className="card animate-in p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Step 1</p>
                <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
                  Choose courses
                </h2>
              </div>
              <span className="badge badge-brand">
                {activeSelected.length} · {selectedCredits} cr
              </span>
            </div>

            <div className="mt-3.5 space-y-2">
              {catalog.map((course) => {
                const active = activeSelected.includes(course.courseId);
                const openCount = course.sections.filter(
                  (section) => section.seats > 0 && passesPrefs(section, prefs),
                ).length;
                const totalOpen = course.sections.filter(
                  (section) => section.seats > 0,
                ).length;
                return (
                  <button
                    key={course.courseId}
                    type="button"
                    onClick={() => toggleCourse(course.courseId)}
                    aria-pressed={active}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition",
                      active
                        ? "border-brand bg-brand-soft"
                        : "border-line bg-surface-2 hover:border-line-strong hover:bg-surface-3",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition",
                        active
                          ? "border-brand bg-brand text-white"
                          : "border-line-strong bg-surface text-transparent",
                      )}
                    >
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-brand">
                          {course.courseId}
                        </span>
                        {course.kind === "Lab" && (
                          <span className="badge px-1.5 py-0 text-[9px]">
                            Lab
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-sm font-medium text-ink">
                        {course.courseName}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted">
                        {course.credit} cr · {openCount} of {totalOpen} open
                        section{totalOpen === 1 ? "" : "s"} fit filters
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card animate-in p-5">
            <p className="eyebrow">Step 2</p>
            <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
              Preferences
            </h2>

            <label className="mt-4 block">
              <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-ink-2">
                <Clock3 className="h-3.5 w-3.5" /> Earliest class start
              </span>
              <select
                className="input"
                value={earliestStart}
                onChange={(event) => {
                  setEarliestStart(event.target.value);
                  setRoutineIndex(0);
                }}
              >
                {EARLIEST_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-4">
              <p className="mb-1.5 text-xs font-medium text-ink-2">
                Avoid these days (days off)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {DAY_OPTIONS.map((day) => {
                  const active = daysOff.includes(day.code);
                  return (
                    <button
                      key={day.code}
                      type="button"
                      onClick={() => toggleDayOff(day.code)}
                      aria-pressed={active}
                      className={cn(
                        "rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
                        active
                          ? "border-brand bg-brand-soft text-brand"
                          : "border-line bg-surface-2 text-muted hover:text-ink",
                      )}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[10px] leading-4 text-muted">
                Sections with unknown times are kept and flagged instead of
                silently treated as clash-free.
              </p>
            </div>
          </section>
        </div>

        {/* Right results */}
        <div className="space-y-5">
          {activeSelected.length === 0 && (
            <section className="card grid place-items-center p-12 text-center">
              <div>
                <CalendarDays className="mx-auto mb-3 h-8 w-8 text-muted" />
                <h2 className="text-base font-semibold text-ink">
                  {catalog.length === 0
                    ? "No course sections available"
                    : "Pick at least one course"}
                </h2>
                <p className="mt-1 max-w-sm text-sm text-muted">
                  {catalog.length === 0
                    ? "Import your current offered sections from IRAS first."
                    : "Select courses on the left to generate clash-free routine options instantly."}
                </p>
              </div>
            </section>
          )}

          {activeSelected.length > 0 && unavailable.length > 0 && (
            <div className="card flex items-start gap-3 border-[color-mix(in_srgb,var(--warning)_30%,transparent)] p-4">
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
              <div>
                <p className="text-sm font-semibold text-ink">
                  Some selected courses have no section matching your filters
                </p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  {unavailable.map((course) => course.courseId).join(", ")}.
                  Relax the earliest start time or remove a day off to include
                  them.
                </p>
              </div>
            </div>
          )}

          {activeSelected.length > 0 && routines.length === 0 && (
            <section className="card p-8 text-center">
              <TriangleAlert className="mx-auto mb-3 h-8 w-8 text-warning" />
              <h2 className="text-base font-semibold text-ink">
                No clash-free routine found
              </h2>
              <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted">
                Try unselecting a course, relaxing the earliest start time, or
                allowing another day. A lab can also be dropped to open more
                combinations.
              </p>
            </section>
          )}

          {activeRoutine && (
            <>
              <section className="card animate-in overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-5">
                  <div>
                    <p className="eyebrow">Generated</p>
                    <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-ink">
                      Your routine
                    </h2>
                    <p className="mt-1 text-xs text-muted">
                      {routines.length} clash-free option
                      {routines.length === 1 ? "" : "s"} found ·{" "}
                      {activeRoutine.length} section
                      {activeRoutine.length === 1 ? "" : "s"} ·{" "}
                      {selectedCredits} credits
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="badge badge-success">
                      <Check className="h-3 w-3" /> Clash-free
                    </span>
                    {unknownSections.length > 0 && (
                      <span className="badge badge-warning">
                        <TriangleAlert className="h-3 w-3" /> Time TBA
                      </span>
                    )}
                  </div>
                </div>

                {routines.length > 1 && (
                  <div className="flex flex-wrap gap-1.5 border-b border-line px-5 py-3">
                    {routines.map((_, index) => (
                      <button
                        key={index}
                        type="button"
                        onClick={() => setRoutineIndex(index)}
                        aria-pressed={activeIndex === index}
                        className={cn(
                          "rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition",
                          activeIndex === index
                            ? "border-brand bg-brand-soft text-brand"
                            : "border-line bg-surface-2 text-muted hover:text-ink",
                        )}
                      >
                        Option {index + 1}
                      </button>
                    ))}
                  </div>
                )}

                {unknownSections.length > 0 && (
                  <div className="mx-5 mt-4 flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--warning)_28%,transparent)] bg-[color-mix(in_srgb,var(--warning)_8%,transparent)] px-3 py-2.5">
                    <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                    <p className="text-[11px] leading-5 text-ink-2">
                      Time TBA for{" "}
                      <span className="font-semibold text-ink">
                        {unknownSections
                          .map(
                            (section) =>
                              `${section.courseId} (Sec ${section.section})`,
                          )
                          .join(", ")}
                      </span>
                      . These sections are not drawn on the grid and clash
                      detection is incomplete — verify in IRAS before planning.
                    </p>
                  </div>
                )}

                <div className="p-4 sm:p-5">
                  <WeeklyGrid sections={activeRoutine} />
                </div>

                <div className="border-t border-line p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Chosen sections
                  </h3>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {activeRoutine.map((section) => (
                      <div
                        key={section.id}
                        className="card-soft flex items-start gap-3 p-3"
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-soft font-mono text-[10px] font-bold text-brand">
                          {section.section}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">
                            {section.courseId} · {section.courseName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {formatTimeLabel(section.time)} ·{" "}
                            {section.faculty}
                          </p>
                          <p className="mt-0.5 text-[10px] text-muted">
                            {section.kind} · {section.credit} cr ·{" "}
                            {section.seats} seat
                            {section.seats === 1 ? "" : "s"} left
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              <section className="card animate-in p-5">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-brand" />
                  <h2 className="text-sm font-semibold text-ink">
                    Backup sections
                  </h2>
                </div>
                <p className="mt-1 text-xs text-muted">
                  Other open sections for each chosen course that do not clash
                  with the rest of this routine.
                </p>
                <div className="mt-4 space-y-3">
                  {backups.map((backup) => (
                    <div
                      key={backup.courseId}
                      className="border-b border-line pb-3 last:border-0 last:pb-0"
                    >
                      <p className="text-xs font-semibold text-ink">
                        {backup.courseId}
                        <span className="ml-2 font-normal text-muted">
                          {backup.courseName}
                        </span>
                      </p>
                      {backup.options.length === 0 ? (
                        <p className="mt-1.5 text-[11px] text-muted">
                          No clash-free backup section under current filters.
                        </p>
                      ) : (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {backup.options.map((option) => (
                            <span
                              key={option.id}
                              className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-[11px] text-ink-2"
                            >
                              <span className="font-semibold text-ink">
                                Sec {option.section}
                              </span>
                              <span className="text-muted">
                                {formatTimeLabel(option.time)}
                              </span>
                              <span className="text-muted">
                                · {option.seats} seats
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      <p className="mt-6 text-[11px] leading-5 text-muted">
        {importedBundle
          ? "Sections come from your saved IRAS bridge import and stay in this browser. Nothing is fetched live. Always confirm times, seats, and faculty in IRAS before registering."
          : "Demo catalog only. No IRAS data is fetched or stored. Confirm section times, seats, and faculty in IRAS or with IUB before registering."}
      </p>
    </div>
  );
}
