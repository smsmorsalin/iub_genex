import { requireSupabase } from "@/lib/supabase/client";

export type Department = {
  id: string;
  name: string;
  is_active: boolean;
};

export type FacultyRow = {
  id: string;
  full_name: string;
  department_id: string | null;
  designation: string | null;
  profile_url: string | null;
  status: "draft" | "published" | "archived";
};

export type CourseRow = {
  id: string;
  course_code: string;
  course_title: string;
  department_id: string | null;
  is_active: boolean;
};

export type PublicFacultyReview = {
  id: string;
  faculty_id: string;
  course_id: string;
  faculty_name: string;
  course_code: string;
  course_title: string;
  semester: string;
  rating: number;
  review_text: string;
  created_at: string;
};

export type MyFacultyReview = PublicFacultyReview & {
  status: "pending" | "published" | "rejected" | "hidden";
  updated_at: string;
};

export type ModeratorFacultyReview = MyFacultyReview & {
  automod_flags?: string[];
};

export async function listDepartments(offset = 0, limit = 100) {
  const { data, error, count } = await requireSupabase()
    .from("departments")
    .select("*", { count: "exact" })
    .order("name", { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as Department[], total: count ?? 0 };
}

export async function listFaculty(offset = 0, limit = 50) {
  const { data, error, count } = await requireSupabase()
    .from("faculty")
    .select("id, full_name, department_id, designation, profile_url, status", {
      count: "exact",
    })
    .order("full_name", { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as FacultyRow[], total: count ?? 0 };
}

export async function listPublishedFaculty(offset = 0, limit = 50) {
  const { data, error, count } = await requireSupabase()
    .from("faculty")
    .select("id, full_name, department_id, designation, profile_url, status", {
      count: "exact",
    })
    .eq("status", "published")
    .order("full_name", { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as FacultyRow[], total: count ?? 0 };
}

export async function listCourses(offset = 0, limit = 100) {
  const { data, error, count } = await requireSupabase()
    .from("courses")
    .select("id, course_code, course_title, department_id, is_active", {
      count: "exact",
    })
    .order("course_code", { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as CourseRow[], total: count ?? 0 };
}

export async function listFacultyCourseLinks(facultyIds: string[]) {
  if (facultyIds.length === 0) return [];
  const { data, error } = await requireSupabase()
    .from("faculty_courses")
    .select("faculty_id, course_id")
    .in("faculty_id", facultyIds)
    .limit(2000);
  if (error) throw error;
  return (data ?? []) as Array<{ faculty_id: string; course_id: string }>;
}

export async function listPublicReviews(input: {
  facultyId?: string;
  courseId?: string;
  offset?: number;
  limit?: number;
}) {
  const offset = input.offset ?? 0;
  const limit = input.limit ?? 10;
  let query = requireSupabase()
    .from("public_faculty_reviews")
    .select("*", { count: "exact" });
  if (input.facultyId) query = query.eq("faculty_id", input.facultyId);
  if (input.courseId) query = query.eq("course_id", input.courseId);
  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return {
    items: (data ?? []) as PublicFacultyReview[],
    total: count ?? 0,
  };
}

export async function listMyReviews(offset = 0, limit = 20) {
  const { data, error, count } = await requireSupabase()
    .from("my_faculty_reviews")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as MyFacultyReview[], total: count ?? 0 };
}

export async function submitFacultyReview(input: {
  facultyId: string;
  courseId: string;
  semester: string;
  rating: number;
  reviewText: string;
}): Promise<string> {
  const { data, error } = await requireSupabase().rpc(
    "submit_faculty_review",
    {
      p_faculty_id: input.facultyId,
      p_course_id: input.courseId,
      p_semester: input.semester,
      p_rating: input.rating,
      p_review_text: input.reviewText,
    },
  );
  if (error) throw error;
  return data as string;
}

export async function listModeratorReviewQueue(offset = 0, limit = 25) {
  const { data, error, count } = await requireSupabase()
    .from("moderator_review_queue")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return {
    items: (data ?? []) as ModeratorFacultyReview[],
    total: count ?? 0,
  };
}

export async function countPendingReviews(): Promise<number> {
  const { count, error } = await requireSupabase()
    .from("moderator_review_queue")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error) throw error;
  return count ?? 0;
}

export async function moderateReview(
  reviewId: string,
  newStatus: "pending" | "published" | "rejected" | "hidden",
  reason: string,
): Promise<void> {
  const { error } = await requireSupabase().rpc("moderate_review", {
    p_review_id: reviewId,
    p_new_status: newStatus,
    p_reason: reason.trim() || null,
  });
  if (error) throw error;
}
