const SAFE_MESSAGES = new Set([
  "Authentication required",
  "Not authorized",
  "Only verified @iub.edu.bd accounts are allowed",
  "Invalid title",
  "Invalid idea description",
  "Invalid category",
  "Invalid idea status",
  "Idea not found",
  "Invalid status transition",
  "Invalid comment",
  "Idea is not open for comments",
  "Invalid comment status",
  "Comment not found",
  "Invalid rating",
  "Invalid semester",
  "Invalid review text",
  "Faculty not found",
  "Course not found",
  "That course is not linked to this faculty member",
  "Invalid review status",
  "Review not found",
  "Invalid subject",
  "Invalid message",
  "Invalid feedback status",
  "Feedback not found",
  "Invalid report target",
  "Invalid report reason",
  "Content not found",
  "Invalid report status",
  "Report not found",
  "User not found",
  "Invalid email address",
  "Admin not found",
  "You cannot remove your own admin access",
  "Moderators must use a verified @iub.edu.bd account",
  "Moderators must use a non-IUB email address.",
  "Target user is not a pending moderator invite",
  "Moderator invite not found",
  "Admins and moderators cannot submit community content",
  "Admins and moderators cannot edit community content",
  "Admins and moderators cannot delete community content",
  "Admins and moderators cannot vote on community content",
  "Post not found",
  "This post can no longer be edited.",
  "This comment can no longer be edited.",
  "Temporary post has expired.",
  "Temporary posts and comments may only include an @iub.edu.bd email as contact info. Do not include other emails, phone numbers, links, or contact handles.",
  "Notification not found",
  "Invalid audience",
  "Invalid broadcast title",
  "Invalid broadcast message",
  "Broadcast not found",
  "No verified IUB account matches that email. Ask them to sign in once first.",
  "Cannot revoke the owner",
  "Invalid permission",
  "Target user is not a moderator",
  "Invalid task type",
  "Assignment not found",
]);

function extractMessage(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    return typeof message === "string" ? message : "";
  }
  return "";
}

function extractCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : "";
  }
  return "";
}

/**
 * Convert Supabase/Postgres errors into safe, generic user-facing messages.
 * Database details and SQL text are never shown to the browser.
 */
export function friendlyError(error: unknown): string {
  const message = extractMessage(error).trim();
  const code = extractCode(error);

  if (message === "Community backend is not configured") {
    return "Backend server is down.";
  }
  if (
    code === "PGRST301" ||
    code === "PGRST302" ||
    code === "401" ||
    /jwt expired|invalid jwt|refresh token/i.test(message)
  ) {
    return "Your session has expired. Please sign in again.";
  }
  if (code === "42501" || /permission denied|row-level security/i.test(message)) {
    return "You do not have permission to do that.";
  }
  if (code === "23505" || /duplicate key|already exists/i.test(message)) {
    return "That action was already recorded.";
  }
  if (SAFE_MESSAGES.has(message)) {
    return message;
  }
  if (/^You have (?:submitted|posted) too (?:many|much) /i.test(message) && message.length < 140) {
    return message;
  }
  if (message === "You already reported this content.") {
    return message;
  }
  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return "Could not reach the community service. Check your connection and try again.";
  }
  return "Something went wrong. Please try again.";
}
