import { requireSupabase } from "@/lib/supabase/client";
import type { AdvisorInput, CourseInput, DepartmentInput, FacultyInput } from "@/lib/validation/community";
import type { CourseRow, Department, FacultyRow } from "./reviews";

export type AdvisorRow = {
  id: string;
  full_name: string;
  department_id: string | null;
  designation: string | null;
  email: string | null;
  office_location: string | null;
  office_hours: string | null;
  contact_url: string | null;
  source_note: string | null;
  status: "draft" | "published" | "archived";
  created_at: string;
  updated_at: string;
};

function nullIfBlank(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export async function listAdvisors(
  offset = 0,
  limit = 50,
  publicOnly = true,
) {
  let query = requireSupabase()
    .from("advisors")
    .select("*", { count: "exact" });
  if (publicOnly) query = query.eq("status", "published");
  const { data, error, count } = await query
    .order("full_name", { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as AdvisorRow[], total: count ?? 0 };
}

export async function createAdvisor(input: AdvisorInput): Promise<void> {
  const { error } = await requireSupabase().from("advisors").insert({
    full_name: input.fullName,
    department_id: nullIfBlank(input.departmentId),
    designation: nullIfBlank(input.designation),
    email: nullIfBlank(input.email),
    office_location: nullIfBlank(input.officeLocation),
    office_hours: nullIfBlank(input.officeHours),
    contact_url: nullIfBlank(input.contactUrl),
    source_note: nullIfBlank(input.sourceNote),
    status: input.status,
  });
  if (error) throw error;
}

export async function updateAdvisor(
  id: string,
  input: AdvisorInput,
): Promise<void> {
  const { error } = await requireSupabase()
    .from("advisors")
    .update({
      full_name: input.fullName,
      department_id: nullIfBlank(input.departmentId),
      designation: nullIfBlank(input.designation),
      email: nullIfBlank(input.email),
      office_location: nullIfBlank(input.officeLocation),
      office_hours: nullIfBlank(input.officeHours),
      contact_url: nullIfBlank(input.contactUrl),
      source_note: nullIfBlank(input.sourceNote),
      status: input.status,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteAdvisor(id: string): Promise<void> {
  const { error } = await requireSupabase()
    .from("advisors")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export async function createDepartment(input: DepartmentInput): Promise<void> {
  const { error } = await requireSupabase()
    .from("departments")
    .insert({ name: input.name, is_active: input.isActive });
  if (error) throw error;
}

export async function updateDepartment(
  id: string,
  input: DepartmentInput,
): Promise<void> {
  const { error } = await requireSupabase()
    .from("departments")
    .update({ name: input.name, is_active: input.isActive })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteDepartment(id: string): Promise<void> {
  const { error } = await requireSupabase()
    .from("departments")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export async function createFaculty(input: FacultyInput): Promise<string> {
  const { data, error } = await requireSupabase()
    .from("faculty")
    .insert({
      full_name: input.fullName,
      department_id: nullIfBlank(input.departmentId),
      designation: nullIfBlank(input.designation),
      profile_url: nullIfBlank(input.profileUrl),
      status: input.status,
    })
    .select("id")
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function updateFaculty(
  id: string,
  input: FacultyInput,
): Promise<void> {
  const { error } = await requireSupabase()
    .from("faculty")
    .update({
      full_name: input.fullName,
      department_id: nullIfBlank(input.departmentId),
      designation: nullIfBlank(input.designation),
      profile_url: nullIfBlank(input.profileUrl),
      status: input.status,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteFaculty(id: string): Promise<void> {
  const { error } = await requireSupabase()
    .from("faculty")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export async function setFacultyCourses(
  facultyId: string,
  courseIds: string[],
): Promise<void> {
  const supabase = requireSupabase();
  const { error: deleteError } = await supabase
    .from("faculty_courses")
    .delete()
    .eq("faculty_id", facultyId);
  if (deleteError) throw deleteError;
  if (courseIds.length === 0) return;
  const rows = Array.from(new Set(courseIds)).map((courseId) => ({
    faculty_id: facultyId,
    course_id: courseId,
  }));
  const { error } = await supabase.from("faculty_courses").insert(rows);
  if (error) throw error;
}

export async function createCourse(input: CourseInput): Promise<void> {
  const { error } = await requireSupabase().from("courses").insert({
    course_code: input.courseCode,
    course_title: input.courseTitle,
    department_id: nullIfBlank(input.departmentId),
    is_active: input.isActive,
  });
  if (error) throw error;
}

export async function updateCourse(
  id: string,
  input: CourseInput,
): Promise<void> {
  const { error } = await requireSupabase()
    .from("courses")
    .update({
      course_code: input.courseCode,
      course_title: input.courseTitle,
      department_id: nullIfBlank(input.departmentId),
      is_active: input.isActive,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteCourse(id: string): Promise<void> {
  const { error } = await requireSupabase()
    .from("courses")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export type { CourseRow, Department, FacultyRow };
