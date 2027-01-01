import { describe, expect, it } from "vitest";
import {
  MODERATOR_PERMISSIONS,
  canAccessModeratorPortal,
  canSendBroadcasts,
  canSubmitCommunityContent,
  canUseAuthenticatedApp,
  hasPermission,
  isOwner,
  isStaffAccount,
  type AccessInfo,
} from "./permissions";

function access(overrides: Partial<AccessInfo> = {}): AccessInfo {
  return {
    is_iub_user: true,
    is_owner: false,
    is_moderator: false,
    roles: ["student"],
    permissions: [],
    ...overrides,
  };
}

describe("permission helpers", () => {
  it("lists only the database allowlisted moderator permissions", () => {
    expect(MODERATOR_PERMISSIONS.map((item) => item.key)).toEqual([
      "ideas.review",
      "ideas.moderate",
      "ideas.pin",
      "reviews.review",
      "reviews.moderate",
      "advisors.edit",
      "faculty.edit",
      "feedback.review",
      "reports.resolve",
    ]);
    expect(
      MODERATOR_PERMISSIONS.some((item) =>
        ["users.manage", "roles.manage", "moderators.manage", "system.logs.read", "admin.manage"].includes(
          item.key,
        ),
      ),
    ).toBe(false);
  });

  it("grants nothing from the moderator role alone", () => {
    const roleOnly = access({ is_moderator: true, roles: ["student", "moderator"] });
    for (const permission of MODERATOR_PERMISSIONS) {
      expect(hasPermission(roleOnly, permission.key)).toBe(false);
    }
    expect(canAccessModeratorPortal(roleOnly)).toBe(true);
  });

  it("requires the explicit permission for each moderator action", () => {
    const moderator = access({
      is_moderator: true,
      roles: ["moderator"],
      permissions: ["ideas.review", "reviews.moderate"],
    });
    expect(hasPermission(moderator, "ideas.review")).toBe(true);
    expect(hasPermission(moderator, "reviews.moderate")).toBe(true);
    expect(hasPermission(moderator, "ideas.moderate")).toBe(false);
    expect(hasPermission(moderator, "feedback.review")).toBe(false);
    expect(hasPermission(moderator, "reports.resolve")).toBe(false);
  });

  it("gives the owner implicit access but never marks others as owner", () => {
    const owner = access({
      is_owner: true,
      is_moderator: true,
      roles: ["student", "moderator"],
    });
    for (const permission of MODERATOR_PERMISSIONS) {
      expect(hasPermission(owner, permission.key)).toBe(true);
    }
    expect(isOwner(owner)).toBe(true);
    expect(isOwner(access())).toBe(false);
    expect(isOwner(null)).toBe(false);
    expect(hasPermission(null, "ideas.review")).toBe(false);
    expect(canAccessModeratorPortal(null)).toBe(false);
    expect(canAccessModeratorPortal(access())).toBe(false);
  });

  it("allows non-IUB accounts only when they are allowlisted owners or invited moderators", () => {
    const nonIubOwner = access({
      is_iub_user: false,
      is_owner: true,
      roles: [],
    });
    expect(canUseAuthenticatedApp(nonIubOwner)).toBe(true);
    expect(isOwner(nonIubOwner)).toBe(true);
    expect(canAccessModeratorPortal(nonIubOwner)).toBe(true);
    for (const permission of MODERATOR_PERMISSIONS) {
      expect(hasPermission(nonIubOwner, permission.key)).toBe(true);
    }

    const nonIubModerator = access({
      is_iub_user: false,
      is_moderator: true,
      roles: ["moderator"],
      permissions: ["ideas.moderate", "reports.resolve"],
    });
    expect(canUseAuthenticatedApp(nonIubModerator)).toBe(true);
    expect(canAccessModeratorPortal(nonIubModerator)).toBe(true);
    expect(hasPermission(nonIubModerator, "ideas.moderate")).toBe(true);
    expect(hasPermission(nonIubModerator, "feedback.review")).toBe(false);

    const nonIubWithPermissionOnly = access({
      is_iub_user: false,
      is_moderator: false,
      roles: [],
      permissions: ["feedback.review"],
    });
    expect(canUseAuthenticatedApp(nonIubWithPermissionOnly)).toBe(true);
    expect(isStaffAccount(nonIubWithPermissionOnly)).toBe(true);

    const nonIubRegular = access({
      is_iub_user: false,
      is_owner: false,
      roles: [],
    });
    expect(canUseAuthenticatedApp(nonIubRegular)).toBe(false);
    expect(isOwner(nonIubRegular)).toBe(false);
    expect(canUseAuthenticatedApp(access())).toBe(true);
    expect(canUseAuthenticatedApp(null)).toBe(false);
  });

  it("treats owners, moderator roles, and task permissions as staff", () => {
    expect(isStaffAccount(access())).toBe(false);
    expect(isStaffAccount(null)).toBe(false);
    expect(isStaffAccount(access({ is_owner: true }))).toBe(true);
    expect(isStaffAccount(access({ is_moderator: true }))).toBe(true);
    expect(
      isStaffAccount(access({ permissions: ["ideas.review"] })),
    ).toBe(true);
  });

  it("blocks staff accounts from ordinary community submissions", () => {
    expect(canSubmitCommunityContent(access())).toBe(true);
    expect(canSubmitCommunityContent(access({ is_owner: true }))).toBe(false);
    expect(canSubmitCommunityContent(access({ is_moderator: true }))).toBe(false);
    expect(
      canSubmitCommunityContent(access({ permissions: ["ideas.moderate"] })),
    ).toBe(false);
    expect(canSubmitCommunityContent(access({ is_iub_user: false }))).toBe(false);
    expect(canSubmitCommunityContent(null)).toBe(false);
  });

  it("allows broadcasts only for the owner or permissions holders", () => {
    expect(canSendBroadcasts(access())).toBe(false);
    expect(canSendBroadcasts(null)).toBe(false);
    expect(
      canSendBroadcasts(access({ is_moderator: true, roles: ["moderator"] })),
    ).toBe(false);
    expect(
      canSendBroadcasts(access({ permissions: ["feedback.review"] })),
    ).toBe(true);
    expect(canSendBroadcasts(access({ is_owner: true }))).toBe(true);
  });
});
