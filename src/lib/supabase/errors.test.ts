import { describe, expect, it } from "vitest";
import { friendlyError } from "./errors";

describe("friendlyError", () => {
  it("passes through whitelisted database validation messages", () => {
    expect(friendlyError(new Error("Invalid idea status"))).toBe(
      "Invalid idea status",
    );
    expect(friendlyError({ message: "Not authorized" })).toBe("Not authorized");
    expect(
      friendlyError({ message: "Only verified @iub.edu.bd accounts are allowed" }),
    ).toBe("Only verified @iub.edu.bd accounts are allowed");
    expect(
      friendlyError({ message: "Invalid email address" }),
    ).toBe("Invalid email address");
    expect(
      friendlyError({ message: "You cannot remove your own admin access" }),
    ).toBe("You cannot remove your own admin access");
    expect(
      friendlyError({
        message: "Moderators must use a verified @iub.edu.bd account",
      }),
    ).toBe("Moderators must use a verified @iub.edu.bd account");
    expect(
      friendlyError({
        message:
          "No verified IUB account matches that email. Ask them to sign in once first.",
      }),
    ).toBe(
      "No verified IUB account matches that email. Ask them to sign in once first.",
    );
    expect(
      friendlyError({
        message: "You have submitted too many ideas today. Please try again later.",
      }),
    ).toBe("You have submitted too many ideas today. Please try again later.");
    expect(
      friendlyError({
        message: "You have submitted too much feedback today. Please try again later.",
      }),
    ).toBe("You have submitted too much feedback today. Please try again later.");
    for (const message of [
      "Moderators must use a non-IUB email address.",
      "Target user is not a pending moderator invite",
      "Moderator invite not found",
      "Admins and moderators cannot submit community content",
      "Admins and moderators cannot delete community content",
      "Invalid audience",
      "Invalid broadcast title",
      "Invalid broadcast message",
      "Broadcast not found",
    ]) {
      expect(friendlyError({ message })).toBe(message);
    }
  });

  it("maps auth, permission, duplicate, and network errors", () => {
    expect(friendlyError({ code: "PGRST301", message: "JWT expired" })).toContain(
      "session has expired",
    );
    expect(friendlyError({ code: "42501", message: "permission denied" })).toBe(
      "You do not have permission to do that.",
    );
    expect(friendlyError({ code: "23505", message: "duplicate key value" })).toBe(
      "That action was already recorded.",
    );
    expect(friendlyError(new TypeError("Failed to fetch"))).toContain(
      "Could not reach the community service",
    );
  });

  it("hides raw SQL, schema details, and unknown errors", () => {
    expect(
      friendlyError(
        new Error(
          'relation "private.review_identity" does not exist; select * from auth.users',
        ),
      ),
    ).toBe("Something went wrong. Please try again.");
    expect(friendlyError(new Error("Community backend is not configured"))).toBe(
      "Backend server is down.",
    );
    expect(friendlyError(null)).toBe("Something went wrong. Please try again.");
  });
});
