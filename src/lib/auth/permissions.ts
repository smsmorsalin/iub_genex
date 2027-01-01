export const MODERATOR_PERMISSIONS = [
  {
    key: "ideas.review",
    label: "Review ideas",
    description: "Read the ideas moderation queue.",
  },
  {
    key: "ideas.moderate",
    label: "Moderate ideas",
    description:
      "Change idea and comment moderation status and post official ideas/comments from the moderator portal.",
  },
  {
    key: "ideas.pin",
    label: "Pin ideas",
    description: "Pin or unpin published ideas on the board.",
  },
  {
    key: "reviews.review",
    label: "Review faculty reviews",
    description: "Read the anonymous faculty review queue.",
  },
  {
    key: "reviews.moderate",
    label: "Moderate faculty reviews",
    description: "Publish, reject, or hide faculty reviews.",
  },
  {
    key: "advisors.edit",
    label: "Edit advisors",
    description: "Manage advisor directory entries.",
  },
  {
    key: "faculty.edit",
    label: "Edit faculty and courses",
    description: "Manage faculty, course, and faculty-course records.",
  },
  {
    key: "feedback.review",
    label: "Review feedback",
    description: "Read and update platform feedback.",
  },
  {
    key: "reports.resolve",
    label: "Resolve reports",
    description: "Read and resolve content reports.",
  },
] as const;

export type ModeratorPermission = (typeof MODERATOR_PERMISSIONS)[number]["key"];

export type AccessInfo = {
  is_iub_user: boolean;
  is_owner: boolean;
  is_moderator: boolean;
  roles: string[];
  permissions: string[];
};

export function hasPermission(
  access: AccessInfo | null | undefined,
  permission: ModeratorPermission,
): boolean {
  if (!access) return false;
  if (access.is_owner) return true;
  return access.permissions.includes(permission);
}

export function isOwner(access: AccessInfo | null | undefined): boolean {
  return Boolean(access?.is_owner);
}

/**
 * Admin, moderator role, or any task-access permission. Staff accounts can
 * read community modules but cannot submit community content.
 */
export function isStaffAccount(access: AccessInfo | null | undefined): boolean {
  if (!access) return false;
  return (
    access.is_owner ||
    access.is_moderator ||
    access.permissions.length > 0
  );
}

/**
 * Ordinary community submissions (ideas, comments, votes, reviews, feedback,
 * reports) are for verified IUB students only. Admin and moderator accounts
 * are view-only on those pages.
 */
export function canSubmitCommunityContent(
  access: AccessInfo | null | undefined,
): boolean {
  if (!access) return false;
  return Boolean(access.is_iub_user) && !isStaffAccount(access);
}

/**
 * Verified IUB students/moderators get ordinary community access. An
 * allowlisted owner or an owner-invited non-IUB moderator may sign in for
 * staff access, and staff can read community modules.
 */
export function canUseAuthenticatedApp(
  access: AccessInfo | null | undefined,
): boolean {
  if (!access) return false;
  return Boolean(
    access.is_iub_user ||
      access.is_owner ||
      access.is_moderator ||
      access.permissions.length > 0,
  );
}

export function canAccessModeratorPortal(
  access: AccessInfo | null | undefined,
): boolean {
  if (!access) return false;
  return (
    access.is_owner ||
    access.permissions.length > 0 ||
    access.is_moderator
  );
}

/**
 * Broadcast sending matches the database RPC: platform owner or any account
 * with at least one task-access permission.
 */
export function canSendBroadcasts(
  access: AccessInfo | null | undefined,
): boolean {
  if (!access) return false;
  return access.is_owner || access.permissions.length > 0;
}
