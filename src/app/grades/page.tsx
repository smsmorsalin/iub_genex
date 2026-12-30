"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  BookOpen,
  Clock,
  Download,
  GraduationCap,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { GradeBadge } from "@/components/grade-badge";
import { formatDateTime } from "@/lib/datetime";
import { DEFAULT_COURSES } from "@/lib/sample-data";
import {
  COURSE_GROUPS,
  GRADE_VALUES,
  computeCgpaFromRecords,
  computeEarnedCredits,
  computeMissingCreditsCount,
  computeUniqueCourses,
  computeWithdrawals,
  getLatestAttempts,
  type CourseGroup,
  type CourseRecord,
  type GradeValue,
} from "@/lib/grades";
import {
  buildIrasGradeCandidates,
  parseIrasBridgeBundle,
  replaceIrasGrades,
  type IrasBridgeBundle,
} from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

type FormState = {
  code: string;
  title: string;
  credits: string;
  grade: GradeValue;
  group: CourseGroup;
  semester: string;
};

const EMPTY_FORM: FormState = {
  code: "",
  title: "",
  credits: "3",
  grade: "A",
  group: "Foundation Courses",
  semester: "Spring 2027",
};

export default function GradesPage() {
  const [storedRecords, setRecords, ready] = useStoredState<CourseRecord[]>(
    STORAGE_KEYS.grades,
    DEFAULT_COURSES,
  );
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [storedBundle, , bundleReady] = useStoredState<IrasBridgeBundle | null>(
    STORAGE_KEYS.irasBundle,
    null,
  );
  const [importedAt] = useStoredState<string | null>(
    STORAGE_KEYS.irasImportedAt,
    null,
  );

  const records = Array.isArray(storedRecords)
    ? storedRecords
    : DEFAULT_COURSES;
  const cgpa = computeCgpaFromRecords(records);
  const earned = computeEarnedCredits(records);
  const unique = computeUniqueCourses(records);
  const withdrawals = computeWithdrawals(records);
  const gradedMissingCredits = computeMissingCreditsCount(records);
  const attemptCounts = new Map(
    getLatestAttempts(records).map((attempt) => [attempt.code, attempt.attempts]),
  );

  const irasInfo = useMemo(() => {
    if (!bundleReady || !storedBundle) return null;
    const parsed = parseIrasBridgeBundle(storedBundle);
    if (!parsed.ok) return null;
    return {
      built: buildIrasGradeCandidates(parsed.bundle),
      capturedAt: parsed.bundle.capturedAt,
      importedAt,
    };
  }, [bundleReady, importedAt, storedBundle]);

  const missingTitleCount = records.filter(
    (record) => !record.title.trim(),
  ).length;
  const missingCreditsCount = records.filter(
    (record) => !(record.credits > 0),
  ).length;

  const grouped = COURSE_GROUPS.map((group) => ({
    group,
    items: records.filter((record) => record.group === group),
  })).filter((section) => section.items.length > 0);

  function openAddForm() {
    if (showForm && editingId === null) {
      setShowForm(false);
      return;
    }
    setEditingId(null);
    setForm({ ...EMPTY_FORM, semester: form.semester || EMPTY_FORM.semester });
    setError("");
    setShowForm(true);
  }

  function openEditForm(record: CourseRecord) {
    setEditingId(record.id);
    setForm({
      code: record.code,
      title: record.title,
      credits: record.credits > 0 ? String(record.credits) : "",
      grade: record.grade,
      group: record.group,
      semester: record.semester,
    });
    setError("");
    setNotice("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setError("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const code = form.code.trim().toUpperCase();
    const title = form.title.trim();
    const credits = Number(form.credits);
    if (!code || !title) {
      setError("Course code and title are required.");
      return;
    }
    if (!Number.isFinite(credits) || credits <= 0 || credits > 12) {
      setError("Credits must be between 0.5 and 12.");
      return;
    }
    if (editingId) {
      setRecords((current) =>
        (Array.isArray(current) ? current : []).map((record) =>
          record.id === editingId
            ? {
                ...record,
                code,
                title,
                credits,
                grade: form.grade,
                group: form.group,
                semester: form.semester.trim() || "Unknown semester",
              }
            : record,
        ),
      );
    } else {
      const record: CourseRecord = {
        id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code,
        title,
        credits,
        grade: form.grade,
        group: form.group,
        semester: form.semester.trim() || "Unknown semester",
        source: "manual",
      };
      setRecords((current) => [
        ...(Array.isArray(current) ? current : []),
        record,
      ]);
    }
    setForm({ ...EMPTY_FORM, semester: form.semester });
    setError("");
    setEditingId(null);
    setShowForm(false);
  }

  function replaceFromIras() {
    if (!irasInfo || irasInfo.built.candidates.length === 0) return;
    const replaced = replaceIrasGrades(irasInfo.built.candidates);
    setRecords(replaced);
    const { built } = irasInfo;
    const notes = [
      `Replaced saved grades with ${replaced.length} row${replaced.length === 1 ? "" : "s"} from your IRAS snapshot.`,
    ];
    if (built.missingCredits > 0) {
      notes.push(
        `${built.missingCredits} row${built.missingCredits === 1 ? "" : "s"} still need credits — edit them below.`,
      );
    }
    if (built.missingTitles > 0) {
      notes.push(
        `${built.missingTitles} row${built.missingTitles === 1 ? "" : "s"} still need a title — edit them below.`,
      );
    }
    if (built.unsupportedGrades > 0) {
      notes.push(
        `${built.unsupportedGrades} row${built.unsupportedGrades === 1 ? "" : "s"} had an unsupported grade (${built.unsupportedGradeValues.join(", ")}) and were skipped.`,
      );
    }
    setNotice(notes.join(" "));
  }

  function removeRecord(id: string) {
    setRecords((current) =>
      (Array.isArray(current) ? current : []).filter(
        (record) => record.id !== id,
      ),
    );
    if (editingId === id) closeForm();
  }

  function resetDemo() {
    setRecords(DEFAULT_COURSES);
    setEditingId(null);
    setShowForm(false);
    setError("");
    setNotice("");
  }

  return (
    <div>
      <PageHeader
        eyebrow="Academics"
        title="My Grades"
        description="A clean transcript grouped by degree requirement. Latest graded attempt counts; W and I are kept for history but ignored in CGPA."
        actions={
          <>
            {process.env.NODE_ENV !== "production" && (
              <button
                type="button"
                onClick={resetDemo}
                disabled={!ready}
                className="btn btn-secondary"
              >
                <RefreshCw className="h-4 w-4" /> Reset demo
              </button>
            )}
            <button
              type="button"
              onClick={openAddForm}
              className="btn btn-primary"
            >
              {showForm && editingId === null ? (
                <X className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {showForm && editingId === null ? "Close" : "Add course"}
            </button>
          </>
        }
      />

      {/* Summary */}
      <section className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted">Current CGPA</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
                {gradedMissingCredits > 0 ? "—" : cgpa.toFixed(2)}
              </p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
              <GraduationCap className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            {gradedMissingCredits > 0
              ? `Incomplete · ${gradedMissingCredits} graded course${gradedMissingCredits === 1 ? "" : "s"} missing credits`
              : "Latest graded attempts only"}
          </p>
        </div>
        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-muted">Credits earned</p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
                {earned}
              </p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-success">
              <BookOpen className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            Excludes failed and withdrawn attempts
          </p>
        </div>
        <div className="card p-4 sm:p-5">
          <p className="text-xs font-medium text-muted">Courses completed</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
            {unique}
          </p>
          <p className="mt-2 text-[11px] text-muted">
            {records.length} total attempt{records.length === 1 ? "" : "s"} shown
          </p>
        </div>
        <div className="card p-4 sm:p-5">
          <p className="text-xs font-medium text-muted">Withdrawals</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
            {withdrawals}
          </p>
          <p className="mt-2 text-[11px] text-muted">
            W attempts are not completed grades
          </p>
        </div>
      </section>

      {irasInfo &&
        (irasInfo.built.candidates.length > 0 ||
          irasInfo.built.pending > 0) && (
          <section className="card mb-5 flex flex-wrap items-center justify-between gap-3 border-[color-mix(in_srgb,var(--brand)_26%,transparent)] p-4 sm:p-5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">
                IRAS snapshot has {irasInfo.built.candidates.length} graded
                course{irasInfo.built.candidates.length === 1 ? "" : "s"}
                {irasInfo.built.pending > 0 &&
                  ` and ${irasInfo.built.pending} still in progress`}
              </p>
              <p className="mt-1 text-[11px] leading-5 text-muted">
                Grades, credits, and titles are matched from your own saved
                snapshot (registered row, program catalog, then offered
                sections). Missing details stay flagged instead of guessed.
                CGPA is computed locally, never copied from IRAS.
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                <Clock className="h-3.5 w-3.5" />
                Last IRAS import:{" "}
                <span className="font-semibold text-ink-2">
                  {formatDateTime(irasInfo.importedAt ?? irasInfo.capturedAt)}
                </span>
              </p>
              {(irasInfo.built.missingCredits > 0 ||
                irasInfo.built.missingTitles > 0 ||
                irasInfo.built.unsupportedGrades > 0) && (
                <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-5 text-ink-2">
                  <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                  <span>
                    {irasInfo.built.missingCredits > 0 &&
                      `${irasInfo.built.missingCredits} need credits. `}
                    {irasInfo.built.missingTitles > 0 &&
                      `${irasInfo.built.missingTitles} need a title. `}
                    {irasInfo.built.unsupportedGrades > 0 &&
                      `${irasInfo.built.unsupportedGrades} have an unsupported grade (${irasInfo.built.unsupportedGradeValues.join(", ")}). `}
                    You can complete them with Edit below.
                  </span>
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {irasInfo.built.candidates.length > 0 && (
                <button
                  type="button"
                  onClick={replaceFromIras}
                  disabled={!ready}
                  className="btn btn-primary"
                >
                  <Download className="h-4 w-4" /> Replace with IRAS grades
                </button>
              )}
              <Link
                href="/import"
                className="btn btn-secondary px-3 py-2 text-xs"
              >
                Review snapshot
              </Link>
            </div>
          </section>
        )}

      {notice && (
        <p
          role="status"
          className="mb-5 rounded-xl border border-[color-mix(in_srgb,var(--success)_25%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3.5 py-3 text-[11px] leading-5 text-ink-2"
        >
          {notice}
        </p>
      )}

      {(missingTitleCount > 0 || missingCreditsCount > 0) && (
        <p className="mb-5 flex items-start gap-2 rounded-xl border border-[color-mix(in_srgb,var(--warning)_25%,transparent)] bg-[color-mix(in_srgb,var(--warning)_8%,transparent)] px-3.5 py-3 text-[11px] leading-5 text-ink-2">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
          <span>
            Some saved rows are incomplete:
            {missingTitleCount > 0 &&
              ` ${missingTitleCount} missing a title`}
            {missingTitleCount > 0 && missingCreditsCount > 0 && " and"}
            {missingCreditsCount > 0 &&
              ` ${missingCreditsCount} missing credits`}
            . They are kept visible but contribute no guessed credits or grade
            points until you fill them in with Edit.
          </span>
        </p>
      )}

      {/* Add/edit form */}
      {showForm && (
        <form
          onSubmit={submit}
          className="card animate-in mb-5 p-5 sm:p-6"
          aria-label={
            editingId ? "Edit a course record" : "Add a course record"
          }
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-ink">
                {editingId ? "Edit course record" : "Add course record"}
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {editingId
                  ? "Update this row to complete missing title, credits, group, or semester details."
                  : "Adding the same course code again treats the newest record as the latest attempt."}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-2">
                Course code
              </span>
              <input
                className="input"
                placeholder="e.g. CSE 220"
                value={form.code}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    code: event.target.value,
                  }))
                }
              />
            </label>
            <label className="block sm:col-span-2 lg:col-span-1">
              <span className="mb-1.5 block text-xs font-medium text-ink-2">
                Course title
              </span>
              <input
                className="input"
                placeholder="e.g. Algorithms"
                value={form.title}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    title: event.target.value,
                  }))
                }
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-2">
                Credits
              </span>
              <input
                className="input"
                type="number"
                min="0.5"
                max="12"
                step="0.5"
                value={form.credits}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    credits: event.target.value,
                  }))
                }
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-2">
                Grade
              </span>
              <select
                className="input"
                value={form.grade}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    grade: event.target.value as GradeValue,
                  }))
                }
              >
                {GRADE_VALUES.map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-2">
                Group
              </span>
              <select
                className="input"
                value={form.group}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    group: event.target.value as CourseGroup,
                  }))
                }
              >
                {COURSE_GROUPS.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-2">
                Semester
              </span>
              <input
                className="input"
                placeholder="e.g. Spring 2027"
                value={form.semester}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    semester: event.target.value,
                  }))
                }
              />
            </label>
          </div>

          {error && (
            <p className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--danger)_25%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3 py-2 text-xs text-danger">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="submit" className="btn btn-primary">
              {editingId ? (
                <Pencil className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {editingId ? "Save changes" : "Save course"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={closeForm}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Grouped transcript */}
      {grouped.length === 0 ? (
        <div className="card grid place-items-center p-10 text-center">
          <div>
            <GraduationCap className="mx-auto mb-3 h-8 w-8 text-muted" />
            <h2 className="text-base font-semibold text-ink">
              No grade records yet
            </h2>
            <p className="mt-1 text-sm text-muted">
              Add a course record to see your transcript and CGPA summary.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(({ group, items }) => {
            const groupCredits = items
              .filter((item) => item.grade !== "W" && item.grade !== "I")
              .reduce((sum, item) => sum + item.credits, 0);
            return (
              <section key={group} className="card animate-in overflow-hidden">
                <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                  <div>
                    <h2 className="text-sm font-semibold tracking-tight text-ink">
                      {group}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {items.length} record{items.length === 1 ? "" : "s"} ·{" "}
                      {groupCredits} graded credits
                    </p>
                  </div>
                  <span className="badge">{items.length}</span>
                </div>

                <ul className="divide-y divide-line">
                  {items.map((record) => {
                    const attempts = attemptCounts.get(record.code) ?? 1;
                    return (
                      <li
                        key={record.id}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_130px_78px_60px_76px] sm:px-5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-mono text-xs font-bold text-brand">
                              {record.code}
                            </p>
                            {record.source === "iras" && (
                              <span className="badge px-1.5 py-0 text-[9px]">
                                IRAS snapshot
                              </span>
                            )}
                            {attempts > 1 && (
                              <span className="badge badge-warning px-1.5 py-0 text-[9px]">
                                Retake
                              </span>
                            )}
                            {record.grade === "W" && (
                              <span className="badge px-1.5 py-0 text-[9px]">
                                Withdrawn
                              </span>
                            )}
                            {!record.title.trim() && (
                              <span className="badge badge-warning px-1.5 py-0 text-[9px]">
                                Needs title
                              </span>
                            )}
                            {!(record.credits > 0) && (
                              <span className="badge badge-warning px-1.5 py-0 text-[9px]">
                                Needs credits
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-0.5 truncate text-sm font-medium ${
                              record.title.trim()
                                ? "text-ink"
                                : "italic text-warning"
                            }`}
                          >
                            {record.title.trim() ||
                              "Untitled course — add a title"}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted sm:hidden">
                            {record.semester} ·{" "}
                            {record.credits > 0
                              ? `${record.credits} cr`
                              : "credits needed"}
                          </p>
                        </div>
                        <p className="hidden text-xs text-muted sm:block">
                          {record.semester}
                        </p>
                        <p className="hidden text-xs text-ink-2 sm:block">
                          {record.credits > 0
                            ? `${record.credits} cr`
                            : "Credits needed"}
                        </p>
                        <div className="flex justify-end sm:justify-center">
                          <GradeBadge grade={record.grade} />
                        </div>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(record)}
                            aria-label={`Edit ${record.code} ${record.semester}`}
                            className="btn btn-ghost h-8 w-8 p-0 text-muted hover:text-brand"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRecord(record.id)}
                            aria-label={`Delete ${record.code} ${record.semester}`}
                            className="btn btn-ghost h-8 w-8 p-0 text-muted hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <p className="mt-5 text-[11px] leading-5 text-muted">
        {process.env.NODE_ENV !== "production" &&
          "Demo records are fictional. "}
        Records marked IRAS snapshot come from your own saved IRAS import; rows
        without titles or credits stay flagged until you complete them. This
        transcript and CGPA are calculated in your browser and do not replace
        an official IUB transcript or advisor check.
      </p>
    </div>
  );
}
