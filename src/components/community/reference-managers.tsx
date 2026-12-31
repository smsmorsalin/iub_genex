"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { friendlyError } from "@/lib/supabase/errors";
import {
  createAdvisor,
  createCourse,
  createDepartment,
  createFaculty,
  deleteAdvisor,
  deleteCourse,
  deleteDepartment,
  deleteFaculty,
  listAdvisors,
  setFacultyCourses,
  updateAdvisor,
  updateCourse,
  updateDepartment,
  updateFaculty,
  type AdvisorRow,
} from "@/lib/services/advisors";
import {
  listCourses,
  listDepartments,
  listFaculty,
  listFacultyCourseLinks,
  type CourseRow,
  type Department,
  type FacultyRow,
} from "@/lib/services/reviews";
import {
  advisorSchema,
  courseSchema,
  departmentSchema,
  facultySchema,
  firstIssue,
} from "@/lib/validation/community";
import { captureError } from "@/lib/monitoring";

const PAGE_SIZE = 50;

function ManagerShell({
  title,
  description,
  onAdd,
  onRefresh,
  loading,
  error,
  notice,
  children,
}: {
  title: string;
  description: string;
  onAdd?: () => void;
  onRefresh: () => void;
  loading: boolean;
  error: string | null;
  notice: string | null;
  children: React.ReactNode;
}) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-ink">
            {title}
          </h3>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-muted">
            {description}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onAdd && (
            <button type="button" onClick={onAdd} className="btn btn-primary h-8 px-3 text-xs">
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="btn btn-secondary h-8 px-3 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-xs text-danger">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-3 text-xs text-success">
          {notice}
        </p>
      )}
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

function DepartmentManager() {
  const [items, setItems] = useState<Department[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listDepartments(offset, PAGE_SIZE);
      setItems((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setTotal(result.total);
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

  function resetForm() {
    setEditingId(null);
    setName("");
    setIsActive(true);
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = departmentSchema.safeParse({ name, isActive });
    if (!parsed.success) {
      setFormError(firstIssue(parsed.error));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (editingId) {
        await updateDepartment(editingId, parsed.data);
        setNotice("Department updated.");
      } else {
        await createDepartment(parsed.data);
        setNotice("Department added.");
      }
      resetForm();
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this department? Linked rows keep their existing data with no department.")) return;
    setLoading(true);
    setError(null);
    try {
      await deleteDepartment(id);
      setNotice("Department deleted.");
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ManagerShell
      title="Departments"
      description="Used to group advisors, faculty, and courses. Owner-only management."
      onAdd={resetForm}
      onRefresh={() => void load(0)}
      loading={loading}
      error={error}
      notice={notice}
    >
      <form onSubmit={handleSubmit} className="card-soft grid gap-3 p-3.5 sm:grid-cols-[1fr_auto_auto] sm:items-end">
        <label className="block text-xs">
          <span className="mb-1 block font-medium text-ink-2">Department name</span>
          <input
            className="input h-9 text-xs"
            value={name}
            maxLength={120}
            onChange={(event) => {
              setName(event.target.value);
              setFormError(null);
            }}
            placeholder="Only from official IUB sources"
          />
        </label>
        <label className="flex h-9 items-center gap-2 text-xs text-ink-2">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
          />
          Active
        </label>
        <div className="flex gap-2">
          <button type="submit" disabled={loading} className="btn btn-primary h-9 px-3 text-xs">
            {editingId ? "Save" : "Add"}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm} className="btn btn-ghost h-9 px-3 text-xs">
              Cancel
            </button>
          )}
        </div>
        {formError && (
          <p role="alert" className="text-[11px] text-danger sm:col-span-3">
            {formError}
          </p>
        )}
      </form>
      {items.length === 0 && !loading ? (
        <p className="text-xs text-muted">No departments yet.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="card-soft flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
              <span className="font-medium text-ink">
                {item.name}{" "}
                <span className="font-normal text-muted">
                  {item.is_active ? "" : "(inactive)"}
                </span>
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(item.id);
                    setName(item.name);
                    setIsActive(item.is_active);
                    setFormError(null);
                  }}
                  className="btn btn-ghost h-7 px-2 text-[11px]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  aria-label={`Delete ${item.name}`}
                  className="btn btn-ghost h-7 w-7 p-0 text-muted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length < total && (
        <button
          type="button"
          onClick={() => void load(items.length)}
          disabled={loading}
          className="btn btn-secondary h-8 px-3 text-xs"
        >
          Load more ({items.length}/{total})
        </button>
      )}
    </ManagerShell>
  );
}

type AdvisorForm = {
  fullName: string;
  departmentId: string;
  designation: string;
  email: string;
  officeLocation: string;
  officeHours: string;
  contactUrl: string;
  sourceNote: string;
  status: AdvisorRow["status"];
};

const EMPTY_ADVISOR: AdvisorForm = {
  fullName: "",
  departmentId: "",
  designation: "",
  email: "",
  officeLocation: "",
  officeHours: "",
  contactUrl: "",
  sourceNote: "",
  status: "draft",
};

function AdvisorManager() {
  const [items, setItems] = useState<AdvisorRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AdvisorForm>({ ...EMPTY_ADVISOR });
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const [advisors, depts] = await Promise.all([
        listAdvisors(offset, PAGE_SIZE, false),
        offset === 0 ? listDepartments(0, 200) : Promise.resolve(null),
      ]);
      setItems((current) =>
        offset === 0 ? advisors.items : [...current, ...advisors.items],
      );
      setTotal(advisors.total);
      if (depts) setDepartments(depts.items);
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

  function resetForm() {
    setEditingId(null);
    setForm({ ...EMPTY_ADVISOR });
    setFormError(null);
    setFormOpen(false);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = advisorSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(firstIssue(parsed.error));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (editingId) {
        await updateAdvisor(editingId, parsed.data);
        setNotice("Advisor updated.");
      } else {
        await createAdvisor(parsed.data);
        setNotice("Advisor added.");
      }
      resetForm();
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this advisor entry?")) return;
    setLoading(true);
    setError(null);
    try {
      await deleteAdvisor(id);
      setNotice("Advisor deleted.");
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }

  function startEdit(item: AdvisorRow) {
    setEditingId(item.id);
    setForm({
      fullName: item.full_name,
      departmentId: item.department_id ?? "",
      designation: item.designation ?? "",
      email: item.email ?? "",
      officeLocation: item.office_location ?? "",
      officeHours: item.office_hours ?? "",
      contactUrl: item.contact_url ?? "",
      sourceNote: item.source_note ?? "",
      status: item.status,
    });
    setFormError(null);
    setFormOpen(true);
  }

  return (
    <ManagerShell
      title="Advisor directory"
      description="Enter advisor details only from official IUB sources. Never guess emails, offices, or designations. Missing fields stay blank."
      onAdd={() => {
        setEditingId(null);
        setForm({ ...EMPTY_ADVISOR });
        setFormOpen(true);
      }}
      onRefresh={() => void load(0)}
      loading={loading}
      error={error}
      notice={notice}
    >
      {formOpen && (
        <form onSubmit={handleSubmit} className="card-soft grid gap-3 p-3.5 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Full name</span>
            <input
              className="input h-9 text-xs"
              value={form.fullName}
              maxLength={160}
              onChange={(event) => setForm({ ...form, fullName: event.target.value })}
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Department</span>
            <select
              className="input h-9 text-xs"
              value={form.departmentId}
              onChange={(event) => setForm({ ...form, departmentId: event.target.value })}
            >
              <option value="">No department</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Designation</span>
            <input
              className="input h-9 text-xs"
              value={form.designation}
              maxLength={160}
              onChange={(event) => setForm({ ...form, designation: event.target.value })}
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Email</span>
            <input
              className="input h-9 text-xs"
              type="email"
              value={form.email}
              maxLength={254}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Office location</span>
            <input
              className="input h-9 text-xs"
              value={form.officeLocation}
              maxLength={200}
              onChange={(event) => setForm({ ...form, officeLocation: event.target.value })}
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Office hours</span>
            <input
              className="input h-9 text-xs"
              value={form.officeHours}
              maxLength={300}
              onChange={(event) => setForm({ ...form, officeHours: event.target.value })}
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Official source URL</span>
            <input
              className="input h-9 text-xs"
              value={form.contactUrl}
              maxLength={500}
              placeholder="https://..."
              onChange={(event) => setForm({ ...form, contactUrl: event.target.value })}
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Status</span>
            <select
              className="input h-9 text-xs"
              value={form.status}
              onChange={(event) =>
                setForm({ ...form, status: event.target.value as AdvisorRow["status"] })
              }
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="block text-xs sm:col-span-2">
            <span className="mb-1 block font-medium text-ink-2">Source note / last checked</span>
            <input
              className="input h-9 text-xs"
              value={form.sourceNote}
              maxLength={500}
              placeholder="e.g. iub.ac.bd faculty page, checked 2026-01"
              onChange={(event) => setForm({ ...form, sourceNote: event.target.value })}
            />
          </label>
          {formError && (
            <p role="alert" className="text-[11px] text-danger sm:col-span-2">
              {formError}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={loading} className="btn btn-primary h-8 px-3 text-xs">
              {editingId ? "Save advisor" : "Add advisor"}
            </button>
            <button type="button" onClick={resetForm} className="btn btn-ghost h-8 px-3 text-xs">
              Cancel
            </button>
          </div>
        </form>
      )}
      {items.length === 0 && !loading ? (
        <p className="text-xs text-muted">No advisor entries yet.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="card-soft flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-ink">
                  {item.full_name}{" "}
                  <span className="font-normal text-muted">
                    ({item.status})
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {[item.designation, item.email, item.office_location]
                    .filter(Boolean)
                    .join(" • ") || "No extra details"}
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => startEdit(item)}
                  className="btn btn-ghost h-7 px-2 text-[11px]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  aria-label={`Delete ${item.full_name}`}
                  className="btn btn-ghost h-7 w-7 p-0 text-muted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length < total && (
        <button
          type="button"
          onClick={() => void load(items.length)}
          disabled={loading}
          className="btn btn-secondary h-8 px-3 text-xs"
        >
          Load more ({items.length}/{total})
        </button>
      )}
    </ManagerShell>
  );
}

type FacultyForm = {
  fullName: string;
  departmentId: string;
  designation: string;
  profileUrl: string;
  status: FacultyRow["status"];
};

const EMPTY_FACULTY: FacultyForm = {
  fullName: "",
  departmentId: "",
  designation: "",
  profileUrl: "",
  status: "draft",
};

function FacultyManager() {
  const [items, setItems] = useState<FacultyRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [selectedCourses, setSelectedCourses] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FacultyForm>({ ...EMPTY_FACULTY });
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const [faculty, depts, courseList] = await Promise.all([
        listFaculty(offset, PAGE_SIZE),
        offset === 0 ? listDepartments(0, 200) : Promise.resolve(null),
        offset === 0 ? listCourses(0, 200) : Promise.resolve(null),
      ]);
      setItems((current) =>
        offset === 0 ? faculty.items : [...current, ...faculty.items],
      );
      setTotal(faculty.total);
      if (depts) setDepartments(depts.items);
      if (courseList) setCourses(courseList.items);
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

  function resetForm() {
    setEditingId(null);
    setForm({ ...EMPTY_FACULTY });
    setSelectedCourses([]);
    setFormError(null);
    setFormOpen(false);
  }

  async function startEdit(item: FacultyRow) {
    setEditingId(item.id);
    setForm({
      fullName: item.full_name,
      departmentId: item.department_id ?? "",
      designation: item.designation ?? "",
      profileUrl: item.profile_url ?? "",
      status: item.status,
    });
    setFormError(null);
    setFormOpen(true);
    try {
      const links = await listFacultyCourseLinks([item.id]);
      setSelectedCourses(links.map((link) => link.course_id));
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = facultySchema.safeParse(form);
    if (!parsed.success) {
      setFormError(firstIssue(parsed.error));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (editingId) {
        await updateFaculty(editingId, parsed.data);
        await setFacultyCourses(editingId, selectedCourses);
        setNotice("Faculty member updated.");
      } else {
        const id = await createFaculty(parsed.data);
        if (selectedCourses.length > 0) {
          await setFacultyCourses(id, selectedCourses);
        }
        setNotice("Faculty member added.");
      }
      resetForm();
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    if (
      !window.confirm(
        "Delete this faculty member? Their linked courses will be unlinked. Existing reviews remain unless removed by the database.",
      )
    )
      return;
    setLoading(true);
    setError(null);
    try {
      await deleteFaculty(id);
      setNotice("Faculty member deleted.");
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ManagerShell
      title="Faculty and teaching links"
      description="Faculty names, designations, and course links must come from official IUB sources. Reviews are anonymous; identity is never shown here."
      onAdd={() => {
        setEditingId(null);
        setForm({ ...EMPTY_FACULTY });
        setSelectedCourses([]);
        setFormOpen(true);
      }}
      onRefresh={() => void load(0)}
      loading={loading}
      error={error}
      notice={notice}
    >
      {formOpen && (
        <form onSubmit={handleSubmit} className="card-soft grid gap-3 p-3.5 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Full name</span>
            <input
              className="input h-9 text-xs"
              value={form.fullName}
              maxLength={160}
              onChange={(event) => setForm({ ...form, fullName: event.target.value })}
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Department</span>
            <select
              className="input h-9 text-xs"
              value={form.departmentId}
              onChange={(event) => setForm({ ...form, departmentId: event.target.value })}
            >
              <option value="">No department</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Designation</span>
            <input
              className="input h-9 text-xs"
              value={form.designation}
              maxLength={160}
              onChange={(event) => setForm({ ...form, designation: event.target.value })}
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Status</span>
            <select
              className="input h-9 text-xs"
              value={form.status}
              onChange={(event) =>
                setForm({ ...form, status: event.target.value as FacultyRow["status"] })
              }
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="block text-xs sm:col-span-2">
            <span className="mb-1 block font-medium text-ink-2">Official profile URL</span>
            <input
              className="input h-9 text-xs"
              value={form.profileUrl}
              maxLength={500}
              placeholder="https://..."
              onChange={(event) => setForm({ ...form, profileUrl: event.target.value })}
            />
          </label>
          <fieldset className="text-xs sm:col-span-2">
            <legend className="mb-1.5 font-medium text-ink-2">Courses taught</legend>
            {courses.length === 0 ? (
              <p className="text-[11px] text-muted">
                Add courses first in the Courses manager.
              </p>
            ) : (
              <div className="max-h-40 space-y-1.5 overflow-auto rounded-xl border border-line p-2.5">
                {courses.map((course) => (
                  <label key={course.id} className="flex items-center gap-2 text-[11px] text-ink-2">
                    <input
                      type="checkbox"
                      checked={selectedCourses.includes(course.id)}
                      onChange={(event) => {
                        setSelectedCourses((current) =>
                          event.target.checked
                            ? [...current, course.id]
                            : current.filter((id) => id !== course.id),
                        );
                      }}
                    />
                    <span className="font-mono font-semibold text-brand">
                      {course.course_code}
                    </span>
                    {course.course_title}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          {formError && (
            <p role="alert" className="text-[11px] text-danger sm:col-span-2">
              {formError}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={loading} className="btn btn-primary h-8 px-3 text-xs">
              {editingId ? "Save faculty" : "Add faculty"}
            </button>
            <button type="button" onClick={resetForm} className="btn btn-ghost h-8 px-3 text-xs">
              Cancel
            </button>
          </div>
        </form>
      )}
      {items.length === 0 && !loading ? (
        <p className="text-xs text-muted">No faculty entries yet.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="card-soft flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-ink">
                  {item.full_name}{" "}
                  <span className="font-normal text-muted">({item.status})</span>
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {item.designation || "Designation not recorded"}
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void startEdit(item)}
                  className="btn btn-ghost h-7 px-2 text-[11px]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  aria-label={`Delete ${item.full_name}`}
                  className="btn btn-ghost h-7 w-7 p-0 text-muted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length < total && (
        <button
          type="button"
          onClick={() => void load(items.length)}
          disabled={loading}
          className="btn btn-secondary h-8 px-3 text-xs"
        >
          Load more ({items.length}/{total})
        </button>
      )}
    </ManagerShell>
  );
}

const EMPTY_COURSE = {
  courseCode: "",
  courseTitle: "",
  departmentId: "",
  isActive: true,
};

function CourseManager() {
  const [items, setItems] = useState<CourseRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<typeof EMPTY_COURSE>({ ...EMPTY_COURSE });
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const [courseList, depts] = await Promise.all([
        listCourses(offset, PAGE_SIZE),
        offset === 0 ? listDepartments(0, 200) : Promise.resolve(null),
      ]);
      setItems((current) =>
        offset === 0 ? courseList.items : [...current, ...courseList.items],
      );
      setTotal(courseList.total);
      if (depts) setDepartments(depts.items);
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

  function resetForm() {
    setEditingId(null);
    setForm({ ...EMPTY_COURSE });
    setFormError(null);
    setFormOpen(false);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = courseSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(firstIssue(parsed.error));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (editingId) {
        await updateCourse(editingId, parsed.data);
        setNotice("Course updated.");
      } else {
        await createCourse(parsed.data);
        setNotice("Course added.");
      }
      resetForm();
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this course? Existing reviews linked to it may prevent deletion.")) return;
    setLoading(true);
    setError(null);
    try {
      await deleteCourse(id);
      setNotice("Course deleted.");
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ManagerShell
      title="Courses"
      description="Official course codes and titles only. Course links connect faculty to the courses they teach."
      onAdd={() => {
        setEditingId(null);
        setForm({ ...EMPTY_COURSE });
        setFormOpen(true);
      }}
      onRefresh={() => void load(0)}
      loading={loading}
      error={error}
      notice={notice}
    >
      {formOpen && (
        <form onSubmit={handleSubmit} className="card-soft grid gap-3 p-3.5 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Course code</span>
            <input
              className="input h-9 text-xs font-mono uppercase"
              value={form.courseCode}
              maxLength={30}
              placeholder="e.g. CSE 101"
              onChange={(event) => setForm({ ...form, courseCode: event.target.value })}
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Course title</span>
            <input
              className="input h-9 text-xs"
              value={form.courseTitle}
              maxLength={200}
              onChange={(event) => setForm({ ...form, courseTitle: event.target.value })}
            />
          </label>
          <label className="block text-xs">
            <span className="mb-1 block font-medium text-ink-2">Department</span>
            <select
              className="input h-9 text-xs"
              value={form.departmentId}
              onChange={(event) => setForm({ ...form, departmentId: event.target.value })}
            >
              <option value="">No department</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex h-9 items-center gap-2 self-end text-xs text-ink-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
            />
            Active course
          </label>
          {formError && (
            <p role="alert" className="text-[11px] text-danger sm:col-span-2">
              {formError}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={loading} className="btn btn-primary h-8 px-3 text-xs">
              {editingId ? "Save course" : "Add course"}
            </button>
            <button type="button" onClick={resetForm} className="btn btn-ghost h-8 px-3 text-xs">
              Cancel
            </button>
          </div>
        </form>
      )}
      {items.length === 0 && !loading ? (
        <p className="text-xs text-muted">No courses yet.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="card-soft flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-ink">
                  <span className="font-mono text-brand">{item.course_code}</span>{" "}
                  {item.course_title}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {item.is_active ? "Active" : "Inactive"}
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(item.id);
                    setForm({
                      courseCode: item.course_code,
                      courseTitle: item.course_title,
                      departmentId: item.department_id ?? "",
                      isActive: item.is_active,
                    });
                    setFormError(null);
                    setFormOpen(true);
                  }}
                  className="btn btn-ghost h-7 px-2 text-[11px]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  aria-label={`Delete ${item.course_code}`}
                  className="btn btn-ghost h-7 w-7 p-0 text-muted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length < total && (
        <button
          type="button"
          onClick={() => void load(items.length)}
          disabled={loading}
          className="btn btn-secondary h-8 px-3 text-xs"
        >
          Load more ({items.length}/{total})
        </button>
      )}
    </ManagerShell>
  );
}

export {
  DepartmentManager,
  AdvisorManager,
  FacultyManager,
  CourseManager,
};
