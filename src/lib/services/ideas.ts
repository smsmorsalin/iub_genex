import { buildModeratorIdeasFilter } from "@/lib/ideas-search";
import { requireSupabase } from "@/lib/supabase/client";

export type IdeaStatus =
  | "pending"
  | "under_review"
  | "accepted"
  | "in_progress"
  | "implemented"
  | "rejected"
  | "archived";

export type PublicIdea = {
  id: string;
  title: string;
  body: string;
  category: string;
  status: IdeaStatus;
  is_pinned: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  author_display_name: string;
  vote_count: number;
  is_own?: boolean;
  expires_at?: string | null;
};

export type MyIdea = Omit<PublicIdea, "author_display_name" | "is_own"> & {
  author_display_name?: string;
};

export type ModeratorIdea = PublicIdea & {
  reviewed_at: string | null;
  automod_flags?: string[];
};

export type PublicIdeaComment = {
  id: string;
  idea_id: string;
  body: string;
  created_at: string;
  author_display_name: string;
  is_pinned?: boolean;
  is_own?: boolean;
  is_ai_reply?: boolean;
};

export type EditIdeaResult = {
  id: string;
  status: IdeaStatus;
  flagged: boolean;
  published_at: string | null;
};

export type EditCommentResult = {
  id: string;
  status: "pending" | "published" | "hidden";
  flagged: boolean;
};

export type MyIdeaComment = {
  id: string;
  idea_id: string;
  body: string;
  status: "pending" | "published" | "hidden";
  created_at: string;
};

export type ModeratorIdeaComment = {
  id: string;
  idea_id: string;
  body: string;
  status: "pending" | "published" | "hidden";
  created_at: string;
  author_display_name: string;
  automod_flags?: string[];
  is_pinned?: boolean;
  post_category?: string;
};

export const TEMPORARY_POST_CATEGORIES = [
  "project_mates",
  "faculty_review",
  "course_suggestion",
] as const;

export async function listPublicIdeas(offset = 0, limit = 20) {
  const { data, error, count } = await requireSupabase()
    .from("public_ideas")
    .select("*", { count: "exact" })
    .order("is_pinned", { ascending: false })
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as PublicIdea[], total: count ?? 0 };
}

export async function listPublicTemporaryPosts(offset = 0, limit = 50) {
  const { data, error, count } = await requireSupabase()
    .from("public_temporary_posts")
    .select("*", { count: "exact" })
    .order("is_pinned", { ascending: false })
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as PublicIdea[], total: count ?? 0 };
}

export async function listMyIdeas(offset = 0, limit = 20) {
  const { data, error, count } = await requireSupabase()
    .from("my_ideas")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as MyIdea[], total: count ?? 0 };
}

export async function listMyTemporaryPosts(offset = 0, limit = 50) {
  const { data, error, count } = await requireSupabase()
    .from("my_temporary_posts")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as MyIdea[], total: count ?? 0 };
}

export async function listMyIdeaVotes(): Promise<Set<string>> {
  const { data, error } = await requireSupabase()
    .from("my_idea_votes")
    .select("idea_id")
    .limit(1000);
  if (error) throw error;
  return new Set(
    ((data ?? []) as Array<{ idea_id: string }>).map((row) => row.idea_id),
  );
}

export async function listPublicComments(ideaId: string, offset = 0, limit = 50) {
  const { data, error } = await requireSupabase()
    .from("public_idea_comments")
    .select("*")
    .eq("idea_id", ideaId)
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return (data ?? []) as PublicIdeaComment[];
}

export async function listPublicTemporaryPostComments(
  ideaId: string,
  offset = 0,
  limit = 50,
) {
  const { data, error } = await requireSupabase()
    .from("public_temporary_post_comments")
    .select("*")
    .eq("idea_id", ideaId)
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: true })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return (data ?? []) as PublicIdeaComment[];
}

export async function listMyComments(offset = 0, limit = 20) {
  const { data, error, count } = await requireSupabase()
    .from("my_idea_comments")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as MyIdeaComment[], total: count ?? 0 };
}

export async function listMyTemporaryPostComments(offset = 0, limit = 50) {
  const { data, error, count } = await requireSupabase()
    .from("my_temporary_post_comments")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as MyIdeaComment[], total: count ?? 0 };
}

export async function submitIdea(input: {
  title: string;
  body: string;
  category: string;
}): Promise<string> {
  const { data, error } = await requireSupabase().rpc("submit_idea", {
    p_title: input.title,
    p_body: input.body,
    p_category: input.category,
  });
  if (error) throw error;
  return data as string;
}

export async function submitTemporaryPost(input: {
  title: string;
  body: string;
  category: string;
}): Promise<string> {
  const { data, error } = await requireSupabase().rpc(
    "submit_temporary_post",
    {
      p_title: input.title,
      p_body: input.body,
      p_category: input.category,
    },
  );
  if (error) throw error;
  return data as string;
}

export async function portalPostIdea(input: {
  title: string;
  body: string;
  category: string;
}): Promise<string> {
  const { data, error } = await requireSupabase().rpc("portal_post_idea", {
    p_title: input.title,
    p_body: input.body,
    p_category: input.category,
  });
  if (error) throw error;
  return data as string;
}

export async function portalPostIdeaComment(
  ideaId: string,
  body: string,
): Promise<string> {
  const { data, error } = await requireSupabase().rpc(
    "portal_post_idea_comment",
    {
      p_idea_id: ideaId,
      p_body: body,
    },
  );
  if (error) throw error;
  return data as string;
}

export async function toggleIdeaVote(ideaId: string): Promise<boolean> {
  const { data, error } = await requireSupabase().rpc("toggle_idea_vote", {
    p_idea_id: ideaId,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function submitIdeaComment(
  ideaId: string,
  body: string,
): Promise<string> {
  const { data, error } = await requireSupabase().rpc("submit_idea_comment", {
    p_idea_id: ideaId,
    p_body: body,
  });
  if (error) throw error;
  return data as string;
}

export async function submitTemporaryPostComment(
  ideaId: string,
  body: string,
): Promise<string> {
  return submitIdeaComment(ideaId, body);
}

export async function editMyIdea(
  ideaId: string,
  title: string,
  body: string,
): Promise<EditIdeaResult> {
  const { data, error } = await requireSupabase().rpc("edit_my_idea", {
    p_idea_id: ideaId,
    p_title: title,
    p_body: body,
  });
  if (error) throw error;
  return data as EditIdeaResult;
}

export async function editMyIdeaComment(
  commentId: string,
  body: string,
): Promise<EditCommentResult> {
  const { data, error } = await requireSupabase().rpc("edit_my_idea_comment", {
    p_comment_id: commentId,
    p_body: body,
  });
  if (error) throw error;
  return data as EditCommentResult;
}

export async function staffDeleteIdea(
  ideaId: string,
  reason = "",
): Promise<void> {
  const { error } = await requireSupabase().rpc("staff_delete_idea", {
    p_idea_id: ideaId,
    p_reason: reason.trim() || null,
  });
  if (error) throw error;
}

export async function purgeExpiredTemporaryPosts(
  limit = 100,
): Promise<number> {
  const { data, error } = await requireSupabase().rpc(
    "purge_expired_temporary_posts",
    { p_limit: limit },
  );
  if (error) throw error;
  return Number(data ?? 0);
}

export async function listModeratorIdeas(offset = 0, limit = 25) {
  const { data, error, count } = await requireSupabase()
    .from("moderator_ideas")
    .select("*", { count: "exact" })
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as ModeratorIdea[], total: count ?? 0 };
}

export async function moderateIdea(
  ideaId: string,
  newStatus: IdeaStatus,
  reason: string,
): Promise<void> {
  const { error } = await requireSupabase().rpc("moderate_idea", {
    p_idea_id: ideaId,
    p_new_status: newStatus,
    p_reason: reason.trim() || null,
  });
  if (error) throw error;
}

export async function setIdeaPinned(
  ideaId: string,
  pinned: boolean,
): Promise<void> {
  const { error } = await requireSupabase().rpc("set_idea_pinned", {
    p_idea_id: ideaId,
    p_pinned: pinned,
  });
  if (error) throw error;
}

export async function listModeratorComments(offset = 0, limit = 25) {
  const { data, error, count } = await requireSupabase()
    .from("moderator_idea_comments")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return {
    items: (data ?? []) as ModeratorIdeaComment[],
    total: count ?? 0,
  };
}

export async function moderateIdeaComment(
  commentId: string,
  status: "pending" | "published" | "hidden",
): Promise<void> {
  const { error } = await requireSupabase().rpc("moderate_idea_comment", {
    p_comment_id: commentId,
    p_status: status,
  });
  if (error) throw error;
}

export async function deleteMyIdea(ideaId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("delete_my_idea", {
    p_idea_id: ideaId,
  });
  if (error) throw error;
}

export async function deleteMyIdeaComment(commentId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("delete_my_idea_comment", {
    p_comment_id: commentId,
  });
  if (error) throw error;
}

export async function setIdeaCommentPinned(
  commentId: string,
  pinned: boolean,
): Promise<void> {
  const { error } = await requireSupabase().rpc("set_idea_comment_pinned", {
    p_comment_id: commentId,
    p_pinned: pinned,
  });
  if (error) throw error;
}

export async function searchModeratorIdeas(query: string, limit = 25) {
  const filter = buildModeratorIdeasFilter(query);
  // Portal posting targets permanent Ideas only; Temporary Posts are separate.
  let request = requireSupabase()
    .from("moderator_ideas")
    .select("*", { count: "exact" })
    .neq("category", "project_mates")
    .neq("category", "faculty_review")
    .neq("category", "course_suggestion");
  if (filter) {
    request = request.or(filter);
  }
  const { data, error, count } = await request
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return { items: (data ?? []) as ModeratorIdea[], total: count ?? 0 };
}

export async function listModeratorCommentsForIdea(ideaId: string) {
  const { data, error } = await requireSupabase()
    .from("moderator_idea_comments")
    .select("*")
    .eq("idea_id", ideaId)
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as ModeratorIdeaComment[];
}

export async function countModeratorIdeasByStatus(
  statuses: IdeaStatus[],
): Promise<number> {
  const { count, error } = await requireSupabase()
    .from("moderator_ideas")
    .select("id", { count: "exact", head: true })
    .in("status", statuses);
  if (error) throw error;
  return count ?? 0;
}

export async function countModeratorCommentsByStatus(
  statuses: Array<"pending" | "published" | "hidden">,
): Promise<number> {
  const { count, error } = await requireSupabase()
    .from("moderator_idea_comments")
    .select("id", { count: "exact", head: true })
    .in("status", statuses);
  if (error) throw error;
  return count ?? 0;
}

export async function countPendingPortalContent(): Promise<number> {
  const [ideas, comments] = await Promise.all([
    countModeratorIdeasByStatus(["pending", "under_review"]),
    countModeratorCommentsByStatus(["pending"]),
  ]);
  return ideas + comments;
}
