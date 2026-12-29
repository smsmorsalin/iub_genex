"use client";

import { useState, type FormEvent } from "react";
import {
  BookOpen,
  GraduationCap,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { GradeBadge } from "@/components/grade-badge";
import { DEFAULT_COURSES } from "@/lib/sample-data";
import {
  COURSE_GROUPS,
  GRADE_VALUES,
  computeCgpaFromRecords,
  computeEarnedCredits,
  computeUniqueCourses,
  computeWithdrawals,
  getLatestAttempts,
  type CourseGroup,
  type CourseRecord,
  type GradeValue,
} from "@/lib/grades";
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
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState("");

  const records = Array.isArray(storedRecords)
    ? storedRecords
    : DEFAULT_COURSES;
  const cgpa = computeCgpaFromRecords(records);
  const earned = computeEarnedCredits(records);
  const unique = computeUniqueCourses(records);
  const withdrawals = computeWithdrawals(records);
  const attemptCounts = new Map(
    getLatestAttempts(records).map((attempt) => [attempt.code, attempt.attempts]),
  );

  const grouped = COURSE_GROUPS.map((group) => ({
    group,
    items: records.filter((record) => record.group === group),
  })).filter((section) => section.items.length > 0);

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
    const record: CourseRecord = {
      id: `course-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code,
      title,
      credits,
      grade: form.grade,
      group: form.group,
      semester: form.semester.trim() || "Unknown semester",
    };
    setRecords((current) => [...(Array.isArray(current) ? current : []), record]);
    setForm({ ...EMPTY_FORM, semester: form.semester });
    setError("");
    setShowForm(false);
  }

  function removeRecord(id: string) {
    setRecords((current) =>
      (Array.isArray(current) ? current : []).filter(
        (record) => record.id !== id,
      ),
    );
  }

  function resetDemo() {
    setRecords(DEFAULT_COURSES);
    setShowForm(false);
    setError("");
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
              onClick={() => setShowForm((value) => !value)}
              className="btn btn-primary"
            >
              {showForm ? (
                <X className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {showForm ? "Close" : "Add course"}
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
                {cgpa.toFixed(2)}
              </p>
            </div>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
              <GraduationCap className="h-[18px] w-[18px]" />
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            Latest graded attempts only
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

      {/* Add form */}
      {showForm && (
        <form
          onSubmit={submit}
          className="card animate-in mb-5 p-5 sm:p-6"
          aria-label="Add a course record"
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-ink">Add course record</h2>
              <p className="mt-0.5 text-xs text-muted">
                Adding the same course code again treats the newest record as
                the latest attempt.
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
              <Plus className="h-4 w-4" /> Save course
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setShowForm(false);
                setError("");
              }}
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
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_130px_70px_60px_36px] sm:px-5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-mono text-xs font-bold text-brand">
                              {record.code}
                            </p>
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
                          </div>
                          <p className="mt-0.5 truncate text-sm font-medium text-ink">
                            {record.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted sm:hidden">
                            {record.semester} · {record.credits} cr
                          </p>
                        </div>
                        <p className="hidden text-xs text-muted sm:block">
                          {record.semester}
                        </p>
                        <p className="hidden text-xs text-ink-2 sm:block">
                          {record.credits} cr
                        </p>
                        <div className="flex justify-end sm:justify-center">
                          <GradeBadge grade={record.grade} />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeRecord(record.id)}
                          aria-label={`Delete ${record.code} ${record.semester}`}
                          className="btn btn-ghost h-8 w-8 justify-self-end p-0 text-muted hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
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
        Demo records are fictional. This transcript is calculated in your
        browser and does not replace an official IUB transcript or advisor
        check.
      </p>
    </div>
  );
}
