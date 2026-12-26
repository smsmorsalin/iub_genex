export const FEEDBACK_CATEGORIES = [
  "Bug report",
  "Feature idea",
  "Content correction",
  "General feedback",
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_STATUSES = [
  "new",
  "reviewed",
  "planned",
  "done",
  "archived",
] as const;

export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const FEEDBACK_ROLES = ["Student", "Faculty", "Other"] as const;
export type FeedbackRole = (typeof FEEDBACK_ROLES)[number];

export const FEEDBACK_PAGES = [
  "Whole app",
  "Dashboard",
  "CGPA",
  "Grades",
  "Routine",
  "Attendance",
  "Advice",
  "Settings",
  "Other",
] as const;
export type FeedbackPage = (typeof FEEDBACK_PAGES)[number];

export const FEEDBACK_LIMITS = {
  nameMax: 60,
  messageMin: 10,
  messageMax: 1000,
} as const;

export type FeedbackEntry = {
  id: string;
  createdAt: string;
  name: string;
  role: FeedbackRole;
  category: FeedbackCategory;
  rating: number | null;
  page: FeedbackPage;
  message: string;
  status: FeedbackStatus;
};

export const STATUS_LABELS: Record<FeedbackStatus, string> = {
  new: "New",
  reviewed: "Reviewed",
  planned: "Planned",
  done: "Done",
  archived: "Archived",
};

export const CATEGORY_BADGE: Record<FeedbackCategory, string> = {
  "Bug report": "badge-danger",
  "Feature idea": "badge-brand",
  "Content correction": "badge-warning",
  "General feedback": "",
};

export const STATUS_BADGE: Record<FeedbackStatus, string> = {
  new: "badge-warning",
  reviewed: "",
  planned: "badge-brand",
  done: "badge-success",
  archived: "",
};

export type FeedbackInput = {
  name?: string;
  role: string;
  category: string;
  rating?: number | null;
  page?: string;
  message: string;
};

export type FeedbackErrors = Partial<
  Record<"name" | "category" | "role" | "rating" | "page" | "message", string>
>;

export type FeedbackDraft = Omit<FeedbackEntry, "id" | "createdAt" | "status">;

export type FeedbackValidation =
  | { ok: true; value: FeedbackDraft }
  | { ok: false; errors: FeedbackErrors };

export function isFeedbackStatus(value: string): value is FeedbackStatus {
  return (FEEDBACK_STATUSES as readonly string[]).includes(value);
}

export function isFeedbackCategory(value: string): value is FeedbackCategory {
  return (FEEDBACK_CATEGORIES as readonly string[]).includes(value);
}

export function validateFeedback(input: FeedbackInput): FeedbackValidation {
  const errors: FeedbackErrors = {};
  const name = (input.name ?? "").trim();
  const message = (input.message ?? "").trim();

  if (name.length > FEEDBACK_LIMITS.nameMax) {
    errors.name = `Keep the name under ${FEEDBACK_LIMITS.nameMax} characters.`;
  }

  if (!(FEEDBACK_ROLES as readonly string[]).includes(input.role)) {
    errors.role = "Pick who you are.";
  }

  const category = isFeedbackCategory(input.category) ? input.category : null;
  if (!category) {
    errors.category = "Pick a feedback type.";
  }

  const page = (FEEDBACK_PAGES as readonly string[]).includes(input.page ?? "")
    ? (input.page as FeedbackPage)
    : "Other";

  const rating =
    input.rating === null || input.rating === undefined ? null : input.rating;
  if (
    rating !== null &&
    (!Number.isInteger(rating) || rating < 1 || rating > 5)
  ) {
    errors.rating = "Rating must be between 1 and 5.";
  }

  if (message.length < FEEDBACK_LIMITS.messageMin) {
    errors.message = `Write at least ${FEEDBACK_LIMITS.messageMin} characters.`;
  }
  if (message.length > FEEDBACK_LIMITS.messageMax) {
    errors.message = `Keep the message under ${FEEDBACK_LIMITS.messageMax} characters.`;
  }

  if (Object.keys(errors).length > 0 || !category) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      name,
      role: input.role as FeedbackRole,
      category,
      rating,
      page,
      message,
    },
  };
}

export type FeedbackFilter = {
  query?: string;
  status?: FeedbackStatus | "all";
  category?: FeedbackCategory | "all";
};

export function filterFeedback(
  entries: FeedbackEntry[],
  filter: FeedbackFilter = {},
): FeedbackEntry[] {
  const query = (filter.query ?? "").trim().toLowerCase();
  return entries
    .filter((entry) => {
      if (
        filter.status &&
        filter.status !== "all" &&
        entry.status !== filter.status
      ) {
        return false;
      }
      if (
        filter.category &&
        filter.category !== "all" &&
        entry.category !== filter.category
      ) {
        return false;
      }
      if (!query) return true;
      return [entry.name, entry.message, entry.category, entry.page, entry.role]
        .join(" ")
        .toLowerCase()
        .includes(query);
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export type FeedbackStats = {
  total: number;
  byStatus: Record<FeedbackStatus, number>;
  averageRating: number | null;
  ratedCount: number;
};

export function feedbackStats(entries: FeedbackEntry[]): FeedbackStats {
  const byStatus: Record<FeedbackStatus, number> = {
    new: 0,
    reviewed: 0,
    planned: 0,
    done: 0,
    archived: 0,
  };
  let ratingSum = 0;
  let ratedCount = 0;

  for (const entry of entries) {
    if (isFeedbackStatus(entry.status)) byStatus[entry.status] += 1;
    if (
      entry.rating !== null &&
      Number.isFinite(entry.rating) &&
      entry.rating >= 1 &&
      entry.rating <= 5
    ) {
      ratingSum += entry.rating;
      ratedCount += 1;
    }
  }

  return {
    total: entries.length,
    byStatus,
    averageRating: ratedCount > 0 ? ratingSum / ratedCount : null,
    ratedCount,
  };
}

export function updateFeedbackStatus(
  entries: FeedbackEntry[],
  id: string,
  status: FeedbackStatus,
): FeedbackEntry[] {
  return entries.map((entry) =>
    entry.id === id ? { ...entry, status } : entry,
  );
}

export function removeFeedbackEntry(
  entries: FeedbackEntry[],
  id: string,
): FeedbackEntry[] {
  return entries.filter((entry) => entry.id !== id);
}
