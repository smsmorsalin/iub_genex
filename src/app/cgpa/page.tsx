"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  Clock,
  GraduationCap,
  Plus,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { formatDateTime } from "@/lib/datetime";
import {
  GRADE_POINTS,
  GRADE_VALUES,
  calculateCgpa,
  computeCgpaFromRecords,
  computeGpaCredits,
  computeMissingCreditsCount,
  isLetterGrade,
  getLatestAttempts,
  normalizeCourseCode,
  type CgpaRow,
  type CourseRecord,
  type GradeValue,
} from "@/lib/grades";
import {
  buildIrasCurrentCourseCandidates,
  buildIrasGradeCandidates,
  parseIrasBridgeBundle,
  type IrasBridgeBundle,
} from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

type CalculatorRow = Omit<CgpaRow, "grade"> & { grade: GradeValue | "" };

function effectiveCredits(rows: CgpaRow[], prevCredits: number) {
  let credits = prevCredits;
  for (const row of rows) {
    if (!isLetterGrade(row.grade)) continue;
    if (!Number.isFinite(row.credits) || row.credits <= 0) continue;
    if (row.oldGrade && isLetterGrade(row.oldGrade)) continue;
    credits += row.credits;
  }
  return credits;
}

export default function CgpaPage() {
  const [rows, setRows, rowsReady] = useStoredState<CalculatorRow[]>(
    STORAGE_KEYS.calc,
    [],
  );
  const [storedCourses] = useStoredState<CourseRecord[]>(
    STORAGE_KEYS.grades,
    [],
  );
  const [storedBundle, , bundleReady] = useStoredState<IrasBridgeBundle | null>(
    STORAGE_KEYS.irasBundle,
    null,
  );
  const [importedAt] = useStoredState<string | null>(
    STORAGE_KEYS.irasImportedAt,
    null,
  );

  const [prevCgpa, setPrevCgpa] = useState("");
  const [prevCredits, setPrevCredits] = useState("");
  const [loadedFromGrades, setLoadedFromGrades] = useState(false);
  const [currentCoursesNotice, setCurrentCoursesNotice] = useState("");

  const safeRows = Array.isArray(rows) ? rows : [];
  const courses = useMemo(
    () => (Array.isArray(storedCourses) ? storedCourses : []),
    [storedCourses],
  );
  const latestAttempts = useMemo(
    () =>
      new Map(
        getLatestAttempts(courses).map((attempt) => [
          normalizeCourseCode(attempt.code),
          attempt,
        ]),
      ),
    [courses],
  );
  const currentCourseSnapshot = useMemo(() => {
    if (!bundleReady || !storedBundle) return { candidates: [], semester: "" };
    const parsed = parseIrasBridgeBundle(storedBundle);
    return parsed.ok
      ? buildIrasCurrentCourseCandidates(parsed.bundle)
      : { candidates: [], semester: "" };
  }, [bundleReady, storedBundle]);

  useEffect(() => {
    if (!rowsReady || !Array.isArray(rows)) return;
    const isOldDemo =
      rows.length === 2 &&
      rows[0]?.id === "calc-1" &&
      rows[0]?.label === "Course 1" &&
      rows[0]?.credits === 3 &&
      rows[0]?.grade === "A" &&
      rows[0]?.oldGrade === "" &&
      rows[1]?.id === "calc-2" &&
      rows[1]?.label === "Course 2" &&
      rows[1]?.credits === 3 &&
      rows[1]?.grade === "B" &&
      rows[1]?.oldGrade === "";
    if (isOldDemo) {
      // Remove only the exact seed rows from older app versions.
      setRows([]);
    }
  }, [rows, rowsReady, setRows]);

  const prevCgpaNum = Math.min(4, Math.max(0, Number(prevCgpa) || 0));
  const prevCreditsNum = Math.max(0, Number(prevCredits) || 0);
  const calculationRows: CgpaRow[] = safeRows
    .filter(
      (row): row is CalculatorRow & { grade: GradeValue } =>
        isLetterGrade(row.grade) || row.grade === "W" || row.grade === "I",
    )
    .map((row) => {
      const previousGrade = previousCourseGrade(row.label ?? "");
      return {
        ...row,
        grade: row.grade as GradeValue,
        oldGrade:
          previousGrade &&
          previousGrade !== "A" &&
          row.oldGrade === previousGrade
            ? row.oldGrade
            : "",
      };
    });
  const result = calculateCgpa(calculationRows, {
    cgpa: prevCgpaNum,
    credits: prevCreditsNum,
  });
  const totalCredits = effectiveCredits(calculationRows, prevCreditsNum);
  const delta = prevCreditsNum > 0 ? result - prevCgpaNum : null;

  const myCgpa = computeCgpaFromRecords(courses);
  const myCredits = computeGpaCredits(courses);
  const myMissingCredits = computeMissingCreditsCount(courses);

  function previousCourseAttempt(courseCode: string) {
    return latestAttempts.get(normalizeCourseCode(courseCode));
  }

  function previousCourseGrade(courseCode: string): GradeValue | null {
    const attempt = previousCourseAttempt(courseCode);
    return attempt?.graded && isLetterGrade(attempt.record.grade)
      ? attempt.record.grade
      : null;
  }

  const irasSnapshot = useMemo(() => {
    if (!bundleReady || !storedBundle) return null;
    const parsed = parseIrasBridgeBundle(storedBundle);
    if (!parsed.ok) return null;
    const built = buildIrasGradeCandidates(parsed.bundle);
    const previewRecords: CourseRecord[] = built.candidates.map(
      (candidate, index) => ({
        id: `iras-cgpa-preview-${index}`,
        code: candidate.courseId,
        title: candidate.title,
        credits: candidate.credits,
        grade: candidate.grade,
        group: candidate.group,
        semester: candidate.semester,
        source: "iras",
      }),
    );
    return {
      graded: built.candidates.length,
      missingCredits: built.missingCredits,
      missingTitles: built.missingTitles,
      pending: built.pending,
      cgpa: computeCgpaFromRecords(previewRecords),
      credits: computeGpaCredits(previewRecords),
      gradedMissingCredits: computeMissingCreditsCount(previewRecords),
      capturedAt: parsed.bundle.capturedAt,
      importedAt,
    };
  }, [bundleReady, importedAt, storedBundle]);

  function updateRow(id: string, patch: Partial<CalculatorRow>) {
    setRows((current) =>
      (Array.isArray(current) ? current : []).map((row) =>
        row.id === id ? { ...row, ...patch } : row,
      ),
    );
  }

  function updateCourseId(rowId: string, courseCode: string) {
    const attempt = previousCourseAttempt(courseCode);
    const previousGrade =
      attempt?.graded && isLetterGrade(attempt.record.grade)
        ? attempt.record.grade
        : null;

    if (previousGrade && previousGrade !== "A" && attempt) {
      const credits = Number(attempt.record.credits);
      updateRow(rowId, {
        label: courseCode,
        credits: Number.isFinite(credits) && credits > 0 ? credits : 3,
        grade: previousGrade,
        oldGrade: previousGrade,
      });
      return;
    }

    updateRow(rowId, {
      label: courseCode,
      credits: 3,
      grade: "",
      oldGrade: "",
    });
    if (previousGrade === "A") {
      window.alert(
        `${courseCode.trim().toUpperCase()} already has an A grade in your saved transcript. Retaking a course with an A is not allowed in this calculator.`,
      );
    }
  }

  function addRow() {
    const id = `calc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setRows((current) => [
      ...(Array.isArray(current) ? current : []),
      { id, label: "", credits: 3, grade: "", oldGrade: "" },
    ]);
  }

  function loadCurrentCourses() {
    if (!bundleReady || !storedBundle) {
      setCurrentCoursesNotice(
        "No IRAS registrations are saved yet. Sync with IRAS in the IUB Genex extension, then load your courses here.",
      );
      return;
    }

    const existing = new Set(
      safeRows
        .map((row) => normalizeCourseCode(row.label ?? ""))
        .filter(Boolean),
    );
    const additions: CalculatorRow[] = [];
    let alreadyCounted = 0;
    let alreadyListed = 0;

    for (const candidate of currentCourseSnapshot.candidates) {
      const code = candidate.courseId.trim();
      const key = normalizeCourseCode(code);
      if (!key) continue;

      const currentSemesterRecord = courses.some(
        (course) =>
          normalizeCourseCode(course.code) === key &&
          course.semester.trim().toLowerCase() ===
            candidate.semester.trim().toLowerCase() &&
          isLetterGrade(course.grade),
      );
      if (currentSemesterRecord) {
        alreadyCounted += 1;
        continue;
      }
      if (existing.has(key)) {
        alreadyListed += 1;
        continue;
      }
      existing.add(key);

      const attempt = previousCourseAttempt(code);
      const savedGrade =
        attempt?.graded && isLetterGrade(attempt.record.grade)
          ? attempt.record.grade
          : null;
      const canRetake = savedGrade !== null && savedGrade !== "A";
      const priorCredits = Number(attempt?.record.credits);
      const candidateCredits = Number(candidate.credits);
      const credits =
        Number.isFinite(candidateCredits) && candidateCredits > 0
          ? candidateCredits
          : Number.isFinite(priorCredits) && priorCredits > 0
            ? priorCredits
            : 3;

      additions.push({
        id: `calc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label: code,
        credits,
        grade: candidate.grade || (canRetake ? savedGrade : ""),
        oldGrade: canRetake ? savedGrade : "",
      });
    }

    if (additions.length > 0 || alreadyCounted > 0 || alreadyListed > 0) {
      setRows((current) => [
        ...(Array.isArray(current) ? current : []),
        ...additions,
      ]);
      const details = [
        additions.length
          ? `Loaded ${additions.length} course${additions.length === 1 ? "" : "s"}${currentCourseSnapshot.semester ? ` from ${currentCourseSnapshot.semester}` : ""}`
          : "No additional courses needed loading",
        alreadyCounted
          ? `${alreadyCounted} already-graded course${alreadyCounted === 1 ? " is" : "s are"} included in your saved CGPA`
          : "",
        alreadyListed
          ? `${alreadyListed} course${alreadyListed === 1 ? " is" : "s are"} already listed below`
          : "",
      ].filter(Boolean);
      setCurrentCoursesNotice(`${details.join("; ")}. Enter a course ID below to model a retake.`);
    } else {
      setCurrentCoursesNotice(
        currentCourseSnapshot.candidates.length
          ? "All current courses are already listed."
          : "No current courses were found in your latest IRAS sync.",
      );
    }
  }

  function removeRow(id: string) {
    setRows((current) =>
      (Array.isArray(current) ? current : []).filter(
        (row) => row.id !== id,
      ),
    );
  }

  function useMyGrades() {
    setPrevCgpa(myCgpa.toFixed(4));
    setPrevCredits(String(myCredits));
    setRows([]);
    setLoadedFromGrades(true);
  }

  return (
    <div>
      <PageHeader
        eyebrow="Academic tools"
        title="CGPA calculator"
        description="Transparent, deterministic math. Add new courses or a retake and see the exact result immediately. Unofficial — verify the grade scale against the current IUB Green Book."
        actions={
          <>
            <button
              type="button"
              onClick={useMyGrades}
              className="btn btn-primary"
            >
              <GraduationCap className="h-4 w-4" /> Use my grades as previous
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* Calculator inputs */}
        <div className="space-y-5">
          <section className="card animate-in p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                <GraduationCap className="h-4.5 w-4.5" />
              </span>
              <div>
                <h2 className="text-base font-semibold tracking-tight text-ink">
                  Previous record
                </h2>
                <p className="text-xs text-muted">
                  Leave blank if you are starting fresh.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-2">
                  Previous CGPA
                </span>
                <input
                  className="input"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="4"
                  step="0.01"
                  placeholder="e.g. 3.00"
                  value={prevCgpa}
                  onChange={(event) => {
                    setPrevCgpa(event.target.value);
                    setLoadedFromGrades(false);
                  }}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-2">
                  Credits counted in previous CGPA
                </span>
                <input
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  placeholder="e.g. 30"
                  value={prevCredits}
                  onChange={(event) => {
                    setPrevCredits(event.target.value);
                    setLoadedFromGrades(false);
                  }}
                />
              </label>
            </div>

            {loadedFromGrades && (
              <p className="mt-3 rounded-xl border border-line bg-brand-soft px-3 py-2 text-xs leading-5 text-ink-2">
                Loaded your saved grades as the previous record. Add new courses
                below to test a what-if; your saved transcript is not changed.
              </p>
            )}
          </section>

          <section className="card animate-in p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-ink">
                  New or current courses
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Choose a grade for each course. Retakes are available only
                  when your saved transcript has a below-A grade for that ID.
                </p>
                <p className="mt-2 rounded-lg border border-brand/30 bg-brand-soft px-3 py-2 text-xs font-medium leading-5 text-brand">
                  Courses already in your transcript are included in the saved
                  CGPA; enter their ID below to model a retake.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn btn-secondary min-h-8 px-3 py-1.5 text-xs"
                  onClick={loadCurrentCourses}
                  title="Load registered courses from your latest latest IRAS sync; click for details if none are available"
                >
                  Load current courses
                </button>
                <span className="badge badge-brand">
                  {safeRows.length} row{safeRows.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>

            {currentCoursesNotice && (
              <p
                className="mt-3 rounded-lg border border-brand/30 bg-brand-soft px-3 py-2 text-xs font-medium leading-5 text-brand"
                role="status"
              >
                {currentCoursesNotice}
              </p>
            )}

            <div className="mt-4 hidden gap-2 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted sm:grid sm:grid-cols-[minmax(0,1.4fr)_84px_104px_124px_36px]">
              <span>Course</span>
              <span>Credits</span>
              <span>Grade</span>
              <span>Retake of</span>
              <span className="sr-only">Remove</span>
            </div>

            <div className="mt-2 space-y-2.5">
              {safeRows.length === 0 && (
                <div className="card-soft grid place-items-center p-8 text-center text-sm text-muted">
                  <div>
                    <Calculator className="mx-auto mb-2 h-6 w-6 opacity-60" />
                    No new courses yet. Add a course below.
                  </div>
                </div>
              )}

              {safeRows.map((row) => {
                const attempt = previousCourseAttempt(row.label ?? "");
                const currentRegisteredGrade = currentCourseSnapshot.candidates.find(
                  (candidate) =>
                    normalizeCourseCode(candidate.courseId) ===
                    normalizeCourseCode(row.label ?? ""),
                )?.grade;
                const savedGrade =
                  attempt?.graded && isLetterGrade(attempt.record.grade)
                    ? attempt.record.grade
                    : null;
                const hasSavedA = savedGrade === "A";
                return (
                <div
                  key={row.id}
                  className="grid gap-2 rounded-xl border border-line bg-surface-2 p-3 sm:grid-cols-[minmax(0,1.4fr)_84px_104px_124px_36px] sm:items-start sm:bg-transparent sm:p-1"
                >
                  <input
                    className="input"
                    aria-label="Course ID"
                    placeholder="Course ID (e.g. CSE100)"
                    value={row.label ?? ""}
                    onChange={(event) =>
                      updateCourseId(row.id, event.target.value)
                    }
                  />
                  <input
                    className="input"
                    aria-label="Course credits"
                    type="number"
                    inputMode="decimal"
                    min="0.5"
                    max="12"
                    step="0.5"
                    value={Number.isFinite(row.credits) ? row.credits : ""}
                    onChange={(event) =>
                      updateRow(row.id, {
                        credits: Number(event.target.value),
                      })
                    }
                  />
                  <select
                    className="input"
                    aria-label="Course grade"
                    disabled={hasSavedA}
                    value={row.grade}
                    onChange={(event) =>
                      updateRow(row.id, {
                        grade: event.target.value as GradeValue | "",
                      })
                    }
                  >
                    <option value="">Select grade</option>
                    {GRADE_VALUES.map((grade) => (
                      <option key={grade} value={grade}>
                        {grade}
                      </option>
                    ))}
                  </select>
                  <div
                    className="input flex min-h-10 items-center justify-center text-center text-xs text-ink-2"
                    aria-label="Retake of old grade"
                    title={
                      savedGrade && savedGrade !== "A"
                        ? `Replacing saved grade ${savedGrade}`
                        : hasSavedA
                          ? "Retakes are unavailable because the saved grade is A"
                          : "No saved grade for this course ID"
                    }
                  >
                    {hasSavedA ? (
                      "Not allowed"
                    ) : savedGrade ? (
                      `Retake ${savedGrade}`
                    ) : (
                      "New course"
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    aria-label="Remove row"
                    className="btn btn-ghost h-9 w-9 justify-self-end p-0 text-muted hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  {row.label && (
                    <p
                      className={`col-span-full px-1 text-[10px] leading-4 ${
                        savedGrade && savedGrade !== "A"
                          ? "text-success"
                          : hasSavedA
                            ? "text-warning"
                            : "text-muted"
                      }`}
                    >
                      {savedGrade && savedGrade !== "A" && attempt
                        ? `Retakable course · ${attempt.record.title ? `${attempt.record.title} · ` : ""}saved ${savedGrade} · ${attempt.record.credits} credits loaded.`
                        : hasSavedA
                          ? "Saved grade A · retake unavailable."
                          : currentRegisteredGrade
                            ? `Current semester grade ${currentRegisteredGrade} loaded from IRAS.`
                          : "New course · choose a grade and credits; retake unavailable."}
                    </p>
                  )}
                </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={addRow}
              disabled={!rowsReady}
              className="btn btn-secondary mt-4 w-full border-dashed"
            >
              <Plus className="h-4 w-4" /> Add course
            </button>
          </section>
        </div>

        {/* Result */}
        <div className="space-y-5 lg:sticky lg:top-6">
          <section className="card animate-in overflow-hidden">
            <div className="bg-[linear-gradient(135deg,#4f46e5,#7c3aed_55%,#a855f7)] p-6 text-white">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white/85">
                  <TrendingUp className="h-3 w-3" /> Estimated CGPA
                </span>
                <span className="text-[11px] font-medium text-white/70">
                  {totalCredits} credits
                </span>
              </div>
              <p className="mt-4 text-5xl font-semibold tracking-tight">
                {totalCredits > 0 ? result.toFixed(2) : "—"}
              </p>
              {totalCredits > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-white/75">
                    Exact: {result.toFixed(4)}
                  </span>
                  {delta !== null && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      delta >= 0
                        ? "bg-emerald-300/20 text-emerald-100"
                        : "bg-rose-300/20 text-rose-100"
                    }`}
                  >
                    {delta >= 0 ? (
                      <ArrowUpRight className="h-3 w-3" />
                    ) : (
                      <ArrowDownRight className="h-3 w-3" />
                    )}
                    {delta >= 0 ? "+" : ""}
                    {delta.toFixed(2)} vs previous
                  </span>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3 p-5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">Previous CGPA</span>
                <span className="font-semibold text-ink">
                  {prevCreditsNum > 0 ? prevCgpaNum.toFixed(2) : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">Effective credits</span>
                <span className="font-semibold text-ink">{totalCredits}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted">Grade points counted</span>
                <span className="font-semibold text-ink">
                  {(result * totalCredits).toFixed(1)}
                </span>
              </div>
              <p className="rounded-xl border border-line bg-surface-2 p-3 text-[11px] leading-5 text-muted">
                A rounded previous CGPA can shift the result slightly. Full
                course history is more exact. Retake math replaces the old
                grade points only when the old attempt is already included in
                the previous record.
              </p>
            </div>
          </section>

          <section className="card animate-in p-5">
            <p className="eyebrow">My grades</p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-muted">Saved transcript</p>
                <p className="mt-0.5 text-2xl font-semibold tracking-tight text-ink">
                  {myCredits > 0 && myMissingCredits === 0
                    ? myCgpa.toFixed(2)
                    : "—"}
                </p>
              </div>
              <span
                className={
                  myMissingCredits > 0 ? "badge badge-warning" : "badge badge-success"
                }
              >
                {myMissingCredits > 0
                  ? `${myMissingCredits} missing credits`
                  : `${myCredits} graded credits`}
              </span>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-muted">
              {myMissingCredits > 0
                ? "Incomplete: add the missing credits on My Grades before trusting this CGPA."
                : "Computed from your saved grade records, including IRAS snapshot rows from the latest sync. W, I, and zero-credit gaps are not counted."}
            </p>
          </section>

          <section className="card animate-in p-5">
            <p className="eyebrow">IRAS snapshot</p>
            <h2 className="mt-0.5 text-sm font-semibold text-ink">
              Computed locally from fetched grades
            </h2>
            {irasSnapshot ? (
              <>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-2xl font-semibold tracking-tight text-ink">
                      {irasSnapshot.graded > 0 &&
                      irasSnapshot.credits > 0 &&
                      irasSnapshot.gradedMissingCredits === 0
                        ? irasSnapshot.cgpa.toFixed(2)
                        : "—"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {irasSnapshot.graded} graded row
                      {irasSnapshot.graded === 1 ? "" : "s"} ·{" "}
                      {irasSnapshot.credits} graded credits
                    </p>
                  </div>
                  <Link
                    href="/grades"
                    className="btn btn-secondary px-3 py-2 text-xs"
                  >
                    Open grades <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                  <Clock className="h-3.5 w-3.5" />
                  Last IRAS sync:{" "}
                  <span className="font-semibold text-ink-2">
                    {formatDateTime(
                      irasSnapshot.importedAt ?? irasSnapshot.capturedAt,
                    )}
                  </span>
                </p>
                {(irasSnapshot.missingCredits > 0 ||
                  irasSnapshot.missingTitles > 0 ||
                  irasSnapshot.pending > 0) && (
                  <p className="mt-2 text-[11px] leading-5 text-ink-2">
                    {irasSnapshot.missingCredits > 0 &&
                      `${irasSnapshot.missingCredits} row${irasSnapshot.missingCredits === 1 ? "" : "s"} need credits. `}
                    {irasSnapshot.missingTitles > 0 &&
                      `${irasSnapshot.missingTitles} row${irasSnapshot.missingTitles === 1 ? "" : "s"} need a title. `}
                    {irasSnapshot.pending > 0 &&
                      `${irasSnapshot.pending} course${irasSnapshot.pending === 1 ? "" : "s"} still in progress. `}
                    Complete gaps on My Grades; nothing is guessed here.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-2 text-[11px] leading-5 text-muted">
                No IRAS snapshot saved yet. Sync with IRAS in the extension to fill your transcript
                from fetched grades and credits; CGPA is always computed by
                this app, never copied from IRAS.
              </p>
            )}
            <p className="mt-3 text-[11px] leading-5 text-muted">
              Official IRAS CGPA is never stored. Unofficial planning estimate —
              confirm with IUB.
            </p>
          </section>

          <section className="card animate-in p-5">
            <h2 className="text-sm font-semibold text-ink">Grade scale</h2>
            <p className="mt-1 text-[11px] text-muted">
              Verify against the current IUB Green Book.
            </p>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {Object.entries(GRADE_POINTS).map(([grade, point]) => (
                <div
                  key={grade}
                  className="rounded-xl border border-line bg-surface-2 px-2 py-1.5 text-center"
                >
                  <p className="text-xs font-semibold text-ink">{grade}</p>
                  <p className="text-[10px] text-muted">{point.toFixed(1)}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
