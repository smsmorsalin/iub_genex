import { describe, expect, it } from "vitest";
import {
  MODERATOR_PERMISSIONS,
  canAccessModeratorPortal,
  canUseAuthenticatedApp,
  hasPermission,
  isOwner,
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

  it("allows a verified non-IUB account only when it is an allowlisted owner", () => {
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
});
