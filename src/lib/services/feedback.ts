import { requireSupabase } from "@/lib/supabase/client";

export type CommunityFeedback = {
  id: string;
  category: string;
  subject: string;
  message: string;
  page: string | null;
  role: string | null;
  rating: number | null;
  status: "new" | "assigned" | "in_progress" | "resolved" | "closed";
  created_at: string;
  updated_at: string;
  author_display_name: string;
  automod_flags?: string[];
};

export async function submitCommunityFeedback(input: {
  category: string;
  subject: string;
  message: string;
  page: string;
  role: string;
  rating: number | null;
}): Promise<string> {
  const { data, error } = await requireSupabase().rpc("submit_feedback", {
    p_category: input.category,
    p_subject: input.subject,
    p_message: input.message,
    p_page: input.page,
    p_role: input.role,
    p_rating: input.rating,
  });
  if (error) throw error;
  return data as string;
}

export async function listFeedbackQueue(offset = 0, limit = 25) {
  const { data, error, count } = await requireSupabase()
    .from("moderator_feedback_queue")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as CommunityFeedback[], total: count ?? 0 };
}

export async function countFeedbackByStatus(
  statuses: Array<CommunityFeedback["status"]>,
): Promise<number> {
  const { count, error } = await requireSupabase()
    .from("moderator_feedback_queue")
    .select("id", { count: "exact", head: true })
    .in("status", statuses);
  if (error) throw error;
  return count ?? 0;
}

export async function updateFeedbackStatus(
  feedbackId: string,
  status: CommunityFeedback["status"],
): Promise<void> {
  const { error } = await requireSupabase().rpc("update_feedback_status", {
    p_feedback_id: feedbackId,
    p_status: status,
  });
  if (error) throw error;
}
