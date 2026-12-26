import { describe, expect, it } from "vitest";
import {
  FEEDBACK_LIMITS,
  feedbackStats,
  filterFeedback,
  removeFeedbackEntry,
  updateFeedbackStatus,
  validateFeedback,
  type FeedbackEntry,
} from "./feedback";

const entry = (overrides: Partial<FeedbackEntry> = {}): FeedbackEntry => ({
  id: "f1",
  createdAt: "2026-12-27T10:00:00.000Z",
  name: "Demo Student",
  role: "Student",
  category: "General feedback",
  rating: 4,
  page: "Whole app",
  message: "This app is really helpful for planning my semester.",
  status: "new",
  ...overrides,
});

describe("validateFeedback", () => {
  it("accepts a valid submission and trims text", () => {
    const result = validateFeedback({
      name: "  Demo Student  ",
      role: "Student",
      category: "Feature idea",
      rating: 5,
      page: "Routine",
      message: "  Please add a calendar export button.  ",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual({
        name: "Demo Student",
        role: "Student",
        category: "Feature idea",
        rating: 5,
        page: "Routine",
        message: "Please add a calendar export button.",
      });
    }
  });

  it("allows an empty name, no rating, and an unknown page", () => {
    const result = validateFeedback({
      name: "   ",
      role: "Student",
      category: "General feedback",
      rating: null,
      page: "Unknown page",
      message: "The routine grid looks clean and is easy to read.",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.name).toBe("");
      expect(result.value.rating).toBeNull();
      expect(result.value.page).toBe("Other");
    }
  });

  it("rejects a short message", () => {
    const result = validateFeedback({
      role: "Student",
      category: "Bug report",
      message: "too short",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.message).toContain(
        String(FEEDBACK_LIMITS.messageMin),
      );
    }
  });

  it("rejects a message over the limit", () => {
    const result = validateFeedback({
      role: "Student",
      category: "General feedback",
      message: "a".repeat(FEEDBACK_LIMITS.messageMax + 1),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.message).toContain(
        String(FEEDBACK_LIMITS.messageMax),
      );
    }
  });

  it("rejects unknown category, role, rating, and long name", () => {
    const result = validateFeedback({
      name: "n".repeat(FEEDBACK_LIMITS.nameMax + 1),
      role: "Robot",
      category: "Not a category",
      rating: 6,
      message: "A message that is long enough to pass length checks.",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.name).toBeDefined();
      expect(result.errors.role).toBeDefined();
      expect(result.errors.category).toBeDefined();
      expect(result.errors.rating).toBeDefined();
    }
  });

  it("rejects a fractional rating", () => {
    const result = validateFeedback({
      role: "Student",
      category: "General feedback",
      rating: 3.5,
      message: "A message that is long enough to pass length checks.",
    });
    expect(result.ok).toBe(false);
  });
});

describe("filterFeedback", () => {
  const entries = [
    entry({ id: "old", createdAt: "2026-12-01T10:00:00.000Z", status: "done" }),
    entry({
      id: "middle",
      createdAt: "2026-12-15T10:00:00.000Z",
      category: "Bug report",
      message: "Routine grid overflows on a small phone screen.",
      status: "new",
    }),
    entry({
      id: "newest",
      createdAt: "2026-12-27T10:00:00.000Z",
      name: "",
      category: "Feature idea",
      message: "Add a dark mode toggle on the home page.",
      status: "planned",
    }),
  ];

  it("sorts newest first without mutating the input", () => {
    const result = filterFeedback(entries);
    expect(result.map((item) => item.id)).toEqual(["newest", "middle", "old"]);
    expect(entries[0]?.id).toBe("old");
  });

  it("filters by status and category", () => {
    expect(filterFeedback(entries, { status: "new" }).map((e) => e.id)).toEqual([
      "middle",
    ]);
    expect(
      filterFeedback(entries, { category: "Feature idea" }).map((e) => e.id),
    ).toEqual(["newest"]);
    expect(
      filterFeedback(entries, { status: "new", category: "Feature idea" }),
    ).toEqual([]);
  });

  it("searches name, message, category, page and role", () => {
    expect(filterFeedback(entries, { query: "overflow" }).map((e) => e.id)).toEqual([
      "middle",
    ]);
    expect(filterFeedback(entries, { query: "demo student" })).toHaveLength(2);
    expect(filterFeedback(entries, { query: "FEATURE IDEA" }).map((e) => e.id)).toEqual([
      "newest",
    ]);
    expect(filterFeedback(entries, { query: "whole app" })).toHaveLength(3);
  });
});

describe("feedbackStats", () => {
  it("counts statuses and averages ratings, ignoring missing ratings", () => {
    const stats = feedbackStats([
      entry({ id: "1", status: "new", rating: 5 }),
      entry({ id: "2", status: "new", rating: 3 }),
      entry({ id: "3", status: "done", rating: null }),
      entry({ id: "4", status: "planned", rating: 4 }),
    ]);
    expect(stats.total).toBe(4);
    expect(stats.byStatus).toEqual({
      new: 2,
      reviewed: 0,
      planned: 1,
      done: 1,
      archived: 0,
    });
    expect(stats.ratedCount).toBe(3);
    expect(stats.averageRating).toBeCloseTo(4, 5);
  });

  it("handles an empty list", () => {
    const stats = feedbackStats([]);
    expect(stats.total).toBe(0);
    expect(stats.averageRating).toBeNull();
    expect(stats.ratedCount).toBe(0);
  });
});

describe("updateFeedbackStatus and removeFeedbackEntry", () => {
  const entries = [entry({ id: "1" }), entry({ id: "2", status: "done" })];

  it("updates only the matching entry", () => {
    const next = updateFeedbackStatus(entries, "1", "planned");
    expect(next.find((e) => e.id === "1")?.status).toBe("planned");
    expect(next.find((e) => e.id === "2")?.status).toBe("done");
    expect(entries[0]?.status).toBe("new");
  });

  it("removes only the matching entry", () => {
    const next = removeFeedbackEntry(entries, "1");
    expect(next.map((e) => e.id)).toEqual(["2"]);
    expect(entries).toHaveLength(2);
  });
});
