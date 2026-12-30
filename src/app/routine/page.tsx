"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  Clock3,
  Download,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  TriangleAlert,
  Trash2,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { WeeklyGrid } from "@/components/weekly-grid";
import {
  backupSectionsFor,
  clashes,
  generateRoutines,
  parseTime,
  passesPrefs,
  type RoutinePrefs,
  type Section,
} from "@/lib/routine";
import {
  DEFAULT_SECTIONS,
} from "@/lib/routine-data";
import {
  buildCoursePlanCsv,
  renderCoursePlanJpeg,
} from "@/lib/course-plan";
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
  { value: "580", label: "Not before 9:40 AM" },
  { value: "680", label: "Not before 11:20 AM" },
  { value: "780", label: "Not before 1:00 PM" },
];

type CourseInfo = {
  courseId: string;
  courseName: string;
  credit: number;
  kind: "Theory" | "Lab";
  sections: Section[];
};

type SavedRoutinePlan = {
  id: string;
  name: string;
  selected: string[];
  sectionChoices: Record<string, string>;
  earliestStart: string;
  daysOff: string[];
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
  const [savedPlans, setSavedPlans, plansReady] = useStoredState<SavedRoutinePlan[]>(
    STORAGE_KEYS.routinePlans,
    [],
  );
  const [sectionChoices, setSectionChoices, sectionChoicesReady] = useStoredState<
    Record<string, string>
  >(STORAGE_KEYS.routineSectionChoices, {});
  const [selected, setSelected, selectedReady] = useStoredState<string[]>(
    STORAGE_KEYS.routineSelectedCourses,
    [],
  );
  const [activePlanId, setActivePlanId] = useState("");
  const plansInitialized = useRef(false);
  const [earliestStart, setEarliestStart] = useState("");
  const [daysOff, setDaysOff] = useState<string[]>([]);
  const [courseSearch, setCourseSearch] = useState("");

  const activePlan = savedPlans.find((plan) => plan.id === activePlanId);

  useEffect(() => {
    if (
      plansInitialized.current ||
      !plansReady ||
      !selectedReady ||
      !sectionChoicesReady
    ) {
      return;
    }
    plansInitialized.current = true;
    const currentPlans = Array.isArray(savedPlans) ? savedPlans : [];
    let hasInitializedPlans = false;
    try {
      hasInitializedPlans =
        window.localStorage.getItem(STORAGE_KEYS.routinePlansInitialized) ===
        "true";
      window.localStorage.setItem(STORAGE_KEYS.routinePlansInitialized, "true");
    } catch {
      // Keep planning available when browser storage is blocked.
    }
    const plan =
      currentPlans[0] ??
      (!hasInitializedPlans
        ? {
            id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: "Plan 1",
            selected: Array.isArray(selected) ? selected : [],
            sectionChoices: sectionChoices ?? {},
            earliestStart: "",
            daysOff: [],
          }
        : undefined);
    if (currentPlans.length === 0 && plan) setSavedPlans([plan]);
    if (!plan) return;
    setActivePlanId(plan.id);
    setSelected(plan.selected);
    setSectionChoices(plan.sectionChoices);
    setEarliestStart(plan.earliestStart);
    setDaysOff(plan.daysOff);
  }, [
    plansReady,
    savedPlans,
    sectionChoices,
    sectionChoicesReady,
    selected,
    selectedReady,
    setSavedPlans,
    setSectionChoices,
    setSelected,
  ]);

  useEffect(() => {
    if (!plansInitialized.current || !activePlanId) return;
    setSavedPlans((current) =>
      current.map((plan) =>
        plan.id === activePlanId
          ? { ...plan, selected, sectionChoices, earliestStart, daysOff }
          : plan,
      ),
    );
  }, [
    activePlanId,
    daysOff,
    earliestStart,
    sectionChoices,
    selected,
    setSavedPlans,
  ]);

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
      limit: 1,
      sectionChoices,
    }),
    [earliestStart, daysOff, sectionChoices],
  );

  const routines = useMemo(
    () => generateRoutines(allSections, activeSelected, prefs),
    [allSections, activeSelected, prefs],
  );

  const activeRoutine = routines[0];
  const activePlanName = activePlan?.name ?? "";
  const visibleCatalog = useMemo(() => {
    const query = courseSearch.trim().toLowerCase();
    if (!query) return catalog;
    return catalog.filter(
      (course) =>
        course.courseId.toLowerCase().includes(query) ||
        course.courseName.toLowerCase().includes(query) ||
        course.sections.some((section) =>
          [
            section.section,
            section.time,
            section.faculty,
            section.seats,
          ].some((value) => String(value).toLowerCase().includes(query)),
        ),
    );
  }, [catalog, courseSearch]);
  const backups = activeRoutine
    ? backupSectionsFor(activeRoutine, allSections, prefs)
    : [];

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
            (section) =>
              section.seats > 0 &&
              passesPrefs(section, prefs) &&
              (!sectionChoices[course.courseId] ||
                sectionChoices[course.courseId] === section.id),
          ),
      ),
    [catalog, activeSelected, prefs, sectionChoices],
  );

  function removeCourseFromPlan(courseId: string) {
    setSelected((current) => current.filter((id) => id !== courseId));
    setSectionChoices((current) => {
      const next = { ...current };
      delete next[courseId];
      return next;
    });
  }

  function toggleSectionChoice(courseId: string, sectionId: string) {
    const currentChoice = sectionChoices[courseId];
    const courseIsSelected = activeSelected.includes(courseId);
    const currentChoiceIsAvailable = allSections.some(
      (section) => section.courseId === courseId && section.id === currentChoice,
    );
    if (courseIsSelected && currentChoice === sectionId) {
      setSelected((current) => current.filter((id) => id !== courseId));
      setSectionChoices((current) => {
        const next = { ...current };
        delete next[courseId];
        return next;
      });
    } else if (!courseIsSelected || !currentChoiceIsAvailable) {
      const requestedSection = allSections.find(
        (section) => section.courseId === courseId && section.id === sectionId,
      );
      const conflictingSection = requestedSection
        ? activeSelected
            .filter((id) => id !== courseId)
            .map((id) =>
              allSections.find(
                (section) => section.id === sectionChoices[id],
              ) ?? routines[0]?.find((section) => section.courseId === id),
            )
            .find(
              (section): section is Section =>
                section !== undefined && clashes(requestedSection, section),
            )
        : undefined;

      if (requestedSection && conflictingSection) {
        window.alert(
          `Course clash: ${requestedSection.courseId} Section ${requestedSection.section} (${formatTimeLabel(requestedSection.time)}) overlaps with ${conflictingSection.courseId} Section ${conflictingSection.section} (${formatTimeLabel(conflictingSection.time)}). This section was not added.`,
        );
        return;
      }

      setSelected((current) =>
        current.includes(courseId) ? current : [...current, courseId],
      );
      setSectionChoices((current) => ({
        ...current,
        [courseId]: sectionId,
      }));
    }
  }

  function toggleDayOff(code: string) {
    setDaysOff((current) =>
      current.includes(code)
        ? current.filter((day) => day !== code)
        : [...current, code],
    );
  }

  function resetPreferences() {
    setSelected([]);
    setEarliestStart("");
    setDaysOff([]);
    setSectionChoices({});
    setCourseSearch("");
  }

  function createPlan() {
    let index = 1;
    while (savedPlans.some((plan) => plan.name === `Plan ${index}`)) index += 1;
    const plan: SavedRoutinePlan = {
      id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: `Plan ${index}`,
      selected: [],
      sectionChoices: {},
      earliestStart: "",
      daysOff: [],
    };
    setSavedPlans((current) => [...current, plan]);
    setActivePlanId(plan.id);
    setSelected([]);
    setSectionChoices({});
    setEarliestStart("");
    setDaysOff([]);
  }

  function selectPlan(plan: SavedRoutinePlan) {
    setActivePlanId(plan.id);
    setSelected(plan.selected);
    setSectionChoices(plan.sectionChoices);
    setEarliestStart(plan.earliestStart);
    setDaysOff(plan.daysOff);
  }

  function deletePlan(planId: string) {
    const remaining = savedPlans.filter((plan) => plan.id !== planId);
    setSavedPlans(remaining);
    if (planId !== activePlanId) return;
    const next = remaining[0];
    if (next) {
      selectPlan(next);
    } else {
      setActivePlanId("");
      setSelected([]);
      setSectionChoices({});
      setEarliestStart("");
      setDaysOff([]);
    }
  }

  function renameActivePlan(name: string) {
    if (!activePlanId) return;
    setSavedPlans((current) =>
      current.map((plan) =>
        plan.id === activePlanId ? { ...plan, name } : plan,
      ),
    );
  }

  async function downloadActivePlan(format: "csv" | "jpeg") {
    if (!activeRoutine) return;
    const name = activePlanName || "Course plan";
    const createdAt = new Date().toLocaleString();
    let blob: Blob;
    let ext: string;

    if (format === "csv") {
      const contents = buildCoursePlanCsv(name, activeRoutine, createdAt);
      blob = new Blob([contents], { type: "text/csv;charset=utf-8" });
      ext = "csv";
    } else {
      try {
        blob = await renderCoursePlanJpeg(name, activeRoutine, createdAt);
      } catch {
        window.alert("Could not export the course plan image. Try Download CSV instead.");
        return;
      }
      ext = "jpg";
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName =
      name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") ||
      "course-plan";
    link.href = url;
    link.download = `iub-genex-${safeName}.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const unknownSections = activeRoutine
    ? activeRoutine.filter((section) => parseTime(section.time) === null)
    : [];

  return (
    <div>
      <PageHeader
        eyebrow="Planner"
        title="Course Planning"
        description={
          importedBundle
            ? "Choose courses from your saved IRAS offers and compare clash-free weekly plans. Times use the observed day codes: Sat–Thu, with R = Thursday."
            : DEFAULT_SECTIONS.length > 0
              ? "Choose courses from the demo catalog and compare clash-free weekly plans. Times use the observed day codes: Sat–Thu, with R = Thursday."
              : "Import your current offered sections from IRAS to build and download a course plan."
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
            IRAS snapshot to populate Course Planning.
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
            <p className="mt-2 text-[10px] leading-4 text-muted">
              Open a course and select one section to add it to your plan.
              Click the selected section again to remove it.
            </p>

            <label className="relative mt-4 block">
              <span className="sr-only">Search offered courses</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={courseSearch}
                onChange={(event) => setCourseSearch(event.target.value)}
                placeholder="Search course, section, time, or faculty"
                className="input pl-9"
              />
            </label>

            <div className="mt-3.5 space-y-2">
              {visibleCatalog.map((course) => {
                const active = activeSelected.includes(course.courseId);
                const openCount = course.sections.filter(
                  (section) => section.seats > 0 && passesPrefs(section, prefs),
                ).length;
                const totalOpen = course.sections.filter(
                  (section) => section.seats > 0,
                ).length;
                const preferredSectionId = sectionChoices[course.courseId];
                const preferredSection = course.sections.find(
                  (section) => section.id === preferredSectionId,
                );
                return (
                  <div
                    key={course.courseId}
                    className={cn(
                      "overflow-hidden rounded-2xl border bg-surface-2",
                      active ? "border-brand" : "border-line",
                    )}
                  >
                    <div
                      className={cn(
                        "flex items-center gap-3 p-3",
                        active && "bg-brand-soft",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-brand">
                            {course.courseId}
                          </span>
                          {course.kind === "Lab" && (
                            <span className="badge px-1.5 py-0 text-[9px]">
                              Lab
                            </span>
                          )}
                        </span>
                        <span className="ml-1 inline truncate text-sm font-medium text-ink">
                          ({course.courseName})
                        </span>
                        <span className="hidden text-[11px] text-muted">
                          {course.credit} cr · {openCount} of {totalOpen} open
                          section{totalOpen === 1 ? "" : "s"} fit filters
                        </span>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-xs font-semibold text-ink-2">
                          {course.credit} cr
                        </span>
                        {active && preferredSectionId && (
                          <span className="badge badge-brand">
                            {preferredSection
                              ? `Section ${preferredSection.section}`
                              : "Section unavailable"}
                          </span>
                        )}
                      </div>
                    </div>
                    <details className="border-t border-line">
                      <summary className="cursor-pointer px-3 py-2 text-[11px] font-medium text-brand">
                        {active && preferredSectionId
                          ? preferredSection
                            ? `Selected: Section ${preferredSection.section} · click to remove`
                            : "Saved section unavailable · choose another open section"
                          : `View ${course.sections.length} offered section${
                              course.sections.length === 1 ? "" : "s"
                            }`}
                      </summary>
                      <div className="space-y-2 px-3 pb-3">
                        {course.sections.map((section) => {
                          const chosen = preferredSectionId === section.id;
                          const lockedToAnother =
                            active &&
                            Boolean(preferredSection) &&
                            !chosen;
                          const filtered =
                            section.seats > 0 &&
                            !passesPrefs(section, prefs);

                          return (
                            <div
                              key={section.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-2.5"
                            >
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold text-ink">
                                  Section {section.section} ·{" "}
                                  {formatTimeLabel(section.time)}
                                </p>
                                <p className="mt-0.5 truncate text-[10px] text-muted">
                                  {section.faculty || "Faculty not listed"} ·{" "}
                                  {section.credit} credits · {section.kind}
                                </p>
                              </div>
                              <span
                                className={
                                  section.seats > 0
                                    ? "badge badge-success"
                                    : "badge badge-warning"
                                }
                              >
                                {section.seats > 0
                                  ? `${section.seats} seats available`
                                  : "Full"}
                              </span>
                              <button
                                type="button"
                                disabled={
                                  !chosen &&
                                  (section.seats <= 0 ||
                                    filtered ||
                                    lockedToAnother)
                                }
                                onClick={() =>
                                  toggleSectionChoice(
                                    course.courseId,
                                    section.id,
                                  )
                                }
                                aria-pressed={chosen}
                                className={
                                  chosen
                                    ? "btn btn-primary px-2.5 py-1.5 text-[10px]"
                                    : "btn btn-secondary px-2.5 py-1.5 text-[10px]"
                                }
                              >
                                {chosen
                                  ? "Selected · click to remove"
                                  : lockedToAnother
                                    ? `Deselect Section ${preferredSection?.section} first`
                                    : section.seats <= 0
                                      ? "Full"
                                      : filtered
                                        ? "Filtered by preferences"
                                        : "Select section"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  </div>
                );
              })}
              {visibleCatalog.length === 0 && (
                <p className="rounded-xl border border-dashed border-line-strong p-4 text-center text-xs text-muted">
                  No offered courses match that search.
                </p>
              )}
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
          <section className="card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">Saved plans</h2>
                <p className="mt-0.5 text-[11px] text-muted">
                  Each plan keeps its own courses and preferences.
                </p>
              </div>
              <button
                type="button"
                onClick={createPlan}
                className="btn btn-secondary px-3 py-2 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> New plan
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {savedPlans.map((plan) => (
                <div
                  key={plan.id}
                  className={cn(
                    "inline-flex items-center rounded-lg border transition",
                    plan.id === activePlanId
                      ? "border-brand bg-brand-soft text-brand"
                      : "border-line bg-surface-2 text-ink-2",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => selectPlan(plan)}
                    aria-pressed={plan.id === activePlanId}
                    className="px-3 py-2 text-xs font-semibold"
                  >
                    {plan.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePlan(plan.id)}
                    aria-label={`Delete ${plan.name}`}
                    title={`Delete ${plan.name}`}
                    className="mr-1 grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-surface hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>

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
                    : "This plan is empty. Select courses on the left to build it."}
                </p>
              </div>
            </section>
          )}

          {activeSelected.length > 0 && unavailable.length > 0 && (
            <div className="card flex items-start gap-3 border-[color-mix(in_srgb,var(--warning)_30%,transparent)] p-4">
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
              <div>
                <p className="text-sm font-semibold text-ink">
                  Some selected courses have no section matching your choice or filters
                </p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  {unavailable.map((course) => course.courseId).join(", ")}.
                  Choose another open section or relax the current preferences.
                </p>
              </div>
            </div>
          )}

          {activeSelected.length > 0 && !activeRoutine && (
            <section className="card p-8 text-center">
              <TriangleAlert className="mx-auto mb-3 h-8 w-8 text-warning" />
              <h2 className="text-base font-semibold text-ink">
                No clash-free plan found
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
                      {activePlanName}
                    </h2>
                    <p className="mt-1 text-xs text-muted">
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

                <div className="border-b border-line px-5 py-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="min-w-[200px] flex-1">
                      <span className="mb-1.5 block text-[11px] font-medium text-ink-2">
                        Rename this plan
                      </span>
                      <input
                        type="text"
                        maxLength={40}
                        value={activePlan?.name ?? ""}
                        onChange={(event) => renameActivePlan(event.currentTarget.value)}
                        className="input"
                        aria-label="Rename this course plan"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => downloadActivePlan("csv")}
                        className="btn btn-secondary"
                      >
                        <Download className="h-4 w-4" />
                        Download CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => void downloadActivePlan("jpeg")}
                        className="btn btn-secondary"
                      >
                        <Download className="h-4 w-4" />
                        Download image (JPEG)
                      </button>
                    </div>
                  </div>
                </div>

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
                  <WeeklyGrid
                    sections={activeRoutine}
                    onRemoveSection={(section) =>
                      removeCourseFromPlan(section.courseId)
                    }
                  />
                </div>

                <div className="border-t border-line p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Selected sections
                  </h3>
                  <div className="mt-3 space-y-2">
                    {activeRoutine.map((section) => (
                      <div
                        key={section.id}
                        className="rounded-xl border border-line bg-surface-2/60 p-3 sm:p-4"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-brand">
                              {section.courseId}
                            </span>
                            <span className="rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink-2">
                              Section {section.section}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeCourseFromPlan(section.courseId)}
                            aria-label={`Remove ${section.courseId} from plan`}
                            title={`Remove ${section.courseId}`}
                            className="btn btn-ghost h-8 w-8 shrink-0 p-0 text-muted hover:text-danger"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-3 grid gap-2 sm:grid-cols-3">
                          <div className="rounded-lg bg-surface px-3 py-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                              Days and time
                            </p>
                            <p className="mt-1 text-xs font-medium text-ink-2">
                              {formatTimeLabel(section.time)}
                            </p>
                          </div>
                          <div className="rounded-lg bg-surface px-3 py-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                              Credits
                            </p>
                            <p className="mt-1 text-xs font-medium text-ink-2">
                              {section.credit} credits
                            </p>
                          </div>
                          <div className="min-w-0 rounded-lg bg-surface px-3 py-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                              Faculty
                            </p>
                            <p className="mt-1 truncate text-xs font-medium text-ink-2">
                              {section.faculty || "To be announced"}
                            </p>
                          </div>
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
                  Other open sections for each selected course that do not
                  clash with the rest of this plan.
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
