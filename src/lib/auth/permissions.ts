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
 * Verified IUB students/moderators get ordinary community access. An
 * allowlisted owner may sign in on a non-IUB Google account for admin access
 * without gaining student community permissions (database checks still require
 * is_iub_user() for community actions).
 */
export function canUseAuthenticatedApp(
  access: AccessInfo | null | undefined,
): boolean {
  return Boolean(access && (access.is_iub_user || access.is_owner));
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
