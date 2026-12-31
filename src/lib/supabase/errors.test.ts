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
      friendlyError({
        message: "You have submitted too many ideas today. Please try again later.",
      }),
    ).toBe("You have submitted too many ideas today. Please try again later.");
    expect(
      friendlyError({
        message: "You have submitted too much feedback today. Please try again later.",
      }),
    ).toBe("You have submitted too much feedback today. Please try again later.");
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
