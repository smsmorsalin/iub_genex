"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Flag,
  Lightbulb,
  MessageSquareText,
  ShieldCheck,
  Star,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import {
  AdvisorManager,
  CourseManager,
  FacultyManager,
} from "@/components/community/reference-managers";
import {
  EmptyNote,
  ErrorNote,
  FEEDBACK_STATUS_LABELS,
  IDEA_STATUS_LABELS,
  LoadMoreButton,
  LoadingRow,
  REPORT_STATUS_LABELS,
  REVIEW_STATUS_LABELS,
  StatusPill,
  formatCommunityDate,
  statusTone,
} from "@/components/community/community-ui";
import { PortalIdeaComposer } from "@/components/community/portal-idea-composer";
import {
  canAccessModeratorPortal,
  hasPermission,
  isOwner,
} from "@/lib/auth/permissions";
import { captureError } from "@/lib/monitoring";
import { friendlyError } from "@/lib/supabase/errors";
import {
  completeModeratorTask,
  listMyAssignments,
  type ModeratorAssignment,
} from "@/lib/services/admin";
import {
  listFeedbackQueue,
  updateFeedbackStatus,
  type CommunityFeedback,
} from "@/lib/services/feedback";
import {
  listModeratorComments,
  listModeratorIdeas,
  moderateIdea,
  moderateIdeaComment,
  setIdeaPinned,
  type IdeaStatus,
  type ModeratorIdea,
  type ModeratorIdeaComment,
} from "@/lib/services/ideas";
import {
  listModeratorReviewQueue,
  moderateReview,
  type ModeratorFacultyReview,
} from "@/lib/services/reviews";
import {
  listReportsQueue,
  resolveReport,
  type CommunityReport,
} from "@/lib/services/reports";

const PAGE_SIZE = 20;

function DeniedCard() {
  return (
    <section className="card mx-auto max-w-xl p-6 sm:p-8">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            You do not have access
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            This area is available only to authorized community moderators.
            Permissions are assigned individually by the platform owner.
          </p>
        </div>
      </div>
    </section>
  );
}

function SectionShell({
  title,
  eyebrow,
  icon,
  count,
  onRefresh,
  loading,
  error,
  notice,
  children,
}: {
  title: string;
  eyebrow: string;
  icon: React.ReactNode;
  count?: number;
  onRefresh: () => void;
  loading: boolean;
  error: string | null;
  notice?: string | null;
  children: React.ReactNode;
}) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
            {icon}
          </span>
          <div>
            <p className="eyebrow">{eyebrow}</p>
            <h2 className="text-base font-semibold tracking-tight text-ink">
              {title}
              {typeof count === "number" ? ` (${count})` : ""}
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="btn btn-secondary h-8 px-3 text-xs"
        >
          Refresh
        </button>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorNote message={error} onRetry={onRefresh} />
        </div>
      )}
      {notice && (
        <p role="status" className="mt-3 text-xs text-success">
          {notice}
        </p>
      )}
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

const IDEA_TRANSITIONS: Record<IdeaStatus, IdeaStatus[]> = {
  pending: ["under_review", "accepted", "rejected"],
  under_review: ["accepted", "rejected", "pending"],
  accepted: ["in_progress", "archived"],
  in_progress: ["implemented", "archived"],
  implemented: ["archived"],
  rejected: ["pending"],
  archived: [],
};

function IdeasModeration({
  canModerate,
  canPin,
  owner,
}: {
  canModerate: boolean;
  canPin: boolean;
  owner: boolean;
}) {
  const [items, setItems] = useState<ModeratorIdea[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [nextStatus, setNextStatus] = useState<Record<string, IdeaStatus>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listModeratorIdeas(offset, PAGE_SIZE);
      setItems((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load(0);
    });
    return () => {
      active = false;
    };
  }, [load]);

  async function runAction(id: string, action: () => Promise<void>, message: string) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(message);
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SectionShell
      eyebrow="Ideas"
      title="Idea moderation queue"
      icon={<Lightbulb className="h-[18px] w-[18px]" />}
      count={total}
      onRefresh={() => void load(0)}
      loading={loading}
      error={error}
      notice={notice}
    >
      {loading && items.length === 0 ? (
        <LoadingRow label="Loading ideas..." />
      ) : items.length === 0 ? (
        <EmptyNote>No ideas yet.</EmptyNote>
      ) : (
        <ul className="space-y-3">
          {items.map((idea) => {
            const transitions = (IDEA_TRANSITIONS[idea.status] ?? []).filter(
              (status) => owner || status !== "pending" || idea.status !== "rejected",
            );
            const selected = nextStatus[idea.id] ?? transitions[0] ?? "";
            return (
              <li key={idea.id} className="card-soft p-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusPill
                    label={IDEA_STATUS_LABELS[idea.status] ?? idea.status}
                    tone={statusTone(idea.status)}
                  />
                  {idea.is_pinned && <span className="badge badge-brand">Pinned</span>}
                  <span className="badge">{idea.category}</span>
                  <span className="ml-auto text-[10px] text-muted">
                    {idea.author_display_name} ·{" "}
                    {formatCommunityDate(idea.created_at)} ·{" "}
                    {idea.vote_count} vote{idea.vote_count === 1 ? "" : "s"}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-semibold text-ink">
                  {idea.title}
                </h3>
                <p className="mt-1 whitespace-pre-line text-xs leading-5 text-ink-2">
                  {idea.body}
                </p>
                {(canModerate || canPin) && (
                  <div className="mt-3 space-y-2 border-t border-line pt-2.5">
                    {canModerate && transitions.length > 0 && (
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="text-[11px] text-muted">
                          New status
                          <select
                            className="input mt-1 h-8 w-auto text-[11px]"
                            value={selected}
                            onChange={(event) =>
                              setNextStatus((current) => ({
                                ...current,
                                [idea.id]: event.target.value as IdeaStatus,
                              }))
                            }
                          >
                            {transitions.map((status) => (
                              <option key={status} value={status}>
                                {IDEA_STATUS_LABELS[status] ?? status}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="min-w-[180px] flex-1 text-[11px] text-muted">
                          Reason (optional)
                          <input
                            className="input mt-1 h-8 text-[11px]"
                            value={reasons[idea.id] ?? ""}
                            maxLength={1000}
                            onChange={(event) =>
                              setReasons((current) => ({
                                ...current,
                                [idea.id]: event.target.value,
                              }))
                            }
                            placeholder="Shown in the audit log"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={busyId === idea.id || !selected}
                          onClick={() =>
                            void runAction(
                              idea.id,
                              () =>
                                moderateIdea(
                                  idea.id,
                                  selected,
                                  reasons[idea.id] ?? "",
                                ),
                              "Idea status updated.",
                            )
                          }
                          className="btn btn-primary h-8 px-3 text-[11px]"
                        >
                          Update
                        </button>
                      </div>
                    )}
                    {canPin && (
                      <button
                        type="button"
                        disabled={busyId === idea.id}
                        onClick={() =>
                          void runAction(
                            idea.id,
                            () => setIdeaPinned(idea.id, !idea.is_pinned),
                            idea.is_pinned ? "Idea unpinned." : "Idea pinned.",
                          )
                        }
                        className="btn btn-secondary h-8 px-3 text-[11px]"
                      >
                        {idea.is_pinned ? "Unpin" : "Pin idea"}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <LoadMoreButton
        loaded={items.length}
        total={total}
        loading={loading}
        onMore={() => void load(items.length)}
      />
    </SectionShell>
  );
}

function CommentsModeration() {
  const [items, setItems] = useState<ModeratorIdeaComment[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listModeratorComments(offset, PAGE_SIZE);
      setItems((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load(0);
    });
    return () => {
      active = false;
    };
  }, [load]);

  async function setStatus(
    commentId: string,
    status: "pending" | "published" | "hidden",
  ) {
    setError(null);
    setNotice(null);
    try {
      await moderateIdeaComment(commentId, status);
      setNotice(`Comment marked ${status}.`);
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    }
  }

  return (
    <SectionShell
      eyebrow="Comments"
      title="Idea comment queue"
      icon={<MessageSquareText className="h-[18px] w-[18px]" />}
      count={total}
      onRefresh={() => void load(0)}
      loading={loading}
      error={error}
      notice={notice}
    >
      {loading && items.length === 0 ? (
        <LoadingRow label="Loading comments..." />
      ) : items.length === 0 ? (
        <EmptyNote>No comments yet.</EmptyNote>
      ) : (
        <ul className="space-y-2.5">
          {items.map((comment) => (
            <li key={comment.id} className="card-soft p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill
                  label={
                    comment.status === "published"
                      ? "Published"
                      : comment.status === "hidden"
                        ? "Hidden"
                        : "Pending"
                  }
                  tone={statusTone(comment.status)}
                />
                <span className="text-[10px] text-muted">
                  {comment.author_display_name} ·{" "}
                  {formatCommunityDate(comment.created_at)}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-line text-xs leading-5 text-ink-2">
                {comment.body}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(["published", "hidden", "pending"] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    disabled={comment.status === status}
                    onClick={() => void setStatus(comment.id, status)}
                    className="btn btn-secondary h-7 px-2.5 text-[11px]"
                  >
                    {status === "published"
                      ? "Publish"
                      : status === "hidden"
                        ? "Hide"
                        : "Back to pending"}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      <LoadMoreButton
        loaded={items.length}
        total={total}
        loading={loading}
        onMore={() => void load(items.length)}
      />
    </SectionShell>
  );
}

function ReviewsModeration({ canModerate }: { canModerate: boolean }) {
  const [items, setItems] = useState<ModeratorFacultyReview[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listModeratorReviewQueue(offset, PAGE_SIZE);
      setItems((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load(0);
    });
    return () => {
      active = false;
    };
  }, [load]);

  async function setStatus(
    reviewId: string,
    status: "pending" | "published" | "rejected" | "hidden",
  ) {
    setError(null);
    setNotice(null);
    try {
      await moderateReview(reviewId, status, reasons[reviewId] ?? "");
      setNotice(`Review marked ${status}.`);
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    }
  }

  return (
    <SectionShell
      eyebrow="Faculty reviews"
      title="Anonymous review queue"
      icon={<Star className="h-[18px] w-[18px]" />}
      count={total}
      onRefresh={() => void load(0)}
      loading={loading}
      error={error}
      notice={notice}
    >
      <p className="text-[11px] leading-5 text-muted">
        Reviewer identity is not included in this queue. Do not attempt to
        re-identify reviewers.
      </p>
      {loading && items.length === 0 ? (
        <LoadingRow label="Loading reviews..." />
      ) : items.length === 0 ? (
        <EmptyNote>No pending or unpublished reviews.</EmptyNote>
      ) : (
        <ul className="space-y-2.5">
          {items.map((review) => (
            <li key={review.id} className="card-soft p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill
                  label={REVIEW_STATUS_LABELS[review.status] ?? review.status}
                  tone={statusTone(review.status)}
                />
                <span className="text-xs font-semibold text-ink">
                  {review.faculty_name}
                </span>
                <span className="badge">{review.course_code}</span>
                <span className="badge">{review.rating}/5</span>
                <span className="ml-auto text-[10px] text-muted">
                  {review.semester} · {formatCommunityDate(review.created_at)}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-line text-xs leading-5 text-ink-2">
                {review.review_text}
              </p>
              {canModerate && (
                <div className="mt-2 space-y-2 border-t border-line pt-2.5">
                  <label className="block text-[11px] text-muted">
                    Reason (optional)
                    <input
                      className="input mt-1 h-8 text-[11px]"
                      value={reasons[review.id] ?? ""}
                      maxLength={1000}
                      onChange={(event) =>
                        setReasons((current) => ({
                          ...current,
                          [review.id]: event.target.value,
                        }))
                      }
                      placeholder="Shown in the audit log"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      ["published", "rejected", "hidden", "pending"] as const
                    ).map((status) => (
                      <button
                        key={status}
                        type="button"
                        disabled={review.status === status}
                        onClick={() => void setStatus(review.id, status)}
                        className="btn btn-secondary h-7 px-2.5 text-[11px]"
                      >
                        {REVIEW_STATUS_LABELS[status]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <LoadMoreButton
        loaded={items.length}
        total={total}
        loading={loading}
        onMore={() => void load(items.length)}
      />
    </SectionShell>
  );
}

function FeedbackModeration() {
  const [items, setItems] = useState<CommunityFeedback[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listFeedbackQueue(offset, PAGE_SIZE);
      setItems((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load(0);
    });
    return () => {
      active = false;
    };
  }, [load]);

  async function changeStatus(
    feedbackId: string,
    status: CommunityFeedback["status"],
  ) {
    setError(null);
    setNotice(null);
    try {
      await updateFeedbackStatus(feedbackId, status);
      setNotice("Feedback status updated.");
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    }
  }

  return (
    <SectionShell
      eyebrow="Feedback"
      title="Feedback queue"
      icon={<MessageSquareText className="h-[18px] w-[18px]" />}
      count={total}
      onRefresh={() => void load(0)}
      loading={loading}
      error={error}
      notice={notice}
    >
      {loading && items.length === 0 ? (
        <LoadingRow label="Loading feedback..." />
      ) : items.length === 0 ? (
        <EmptyNote>No feedback yet.</EmptyNote>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li key={item.id} className="card-soft p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill
                  label={FEEDBACK_STATUS_LABELS[item.status] ?? item.status}
                  tone={statusTone(item.status)}
                />
                <span className="badge">{item.category}</span>
                {item.rating && <span className="badge">{item.rating}/5</span>}
                <span className="ml-auto text-[10px] text-muted">
                  {item.author_display_name} ·{" "}
                  {formatCommunityDate(item.created_at)}
                </span>
              </div>
              <p className="mt-2 text-xs font-semibold text-ink">
                {item.subject}
              </p>
              <p className="mt-1 whitespace-pre-line text-xs leading-5 text-ink-2">
                {item.message}
              </p>
              <p className="mt-1 text-[10px] text-muted">
                Page: {item.page || "not specified"} · Role:{" "}
                {item.role || "not specified"}
              </p>
              <label className="mt-2 flex items-center gap-2 text-[11px] text-muted">
                Status
                <select
                  className="input h-8 w-auto text-[11px]"
                  value={item.status}
                  onChange={(event) =>
                    void changeStatus(
                      item.id,
                      event.target.value as CommunityFeedback["status"],
                    )
                  }
                >
                  {Object.entries(FEEDBACK_STATUS_LABELS).map(
                    ([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </label>
            </li>
          ))}
        </ul>
      )}
      <LoadMoreButton
        loaded={items.length}
        total={total}
        loading={loading}
        onMore={() => void load(items.length)}
      />
    </SectionShell>
  );
}

function ReportsModeration() {
  const [items, setItems] = useState<CommunityReport[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async (offset: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listReportsQueue(offset, PAGE_SIZE);
      setItems((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load(0);
    });
    return () => {
      active = false;
    };
  }, [load]);

  async function act(
    reportId: string,
    status: "assigned" | "resolved" | "dismissed",
  ) {
    setError(null);
    setNotice(null);
    try {
      await resolveReport({
        reportId,
        status,
        note: notes[reportId] ?? "",
      });
      setNotice(`Report marked ${status}.`);
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    }
  }

  return (
    <SectionShell
      eyebrow="Reports"
      title="Content reports queue"
      icon={<Flag className="h-[18px] w-[18px]" />}
      count={total}
      onRefresh={() => void load(0)}
      loading={loading}
      error={error}
      notice={notice}
    >
      {loading && items.length === 0 ? (
        <LoadingRow label="Loading reports..." />
      ) : items.length === 0 ? (
        <EmptyNote>No reports yet.</EmptyNote>
      ) : (
        <ul className="space-y-2.5">
          {items.map((report) => (
            <li key={report.id} className="card-soft p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill
                  label={REPORT_STATUS_LABELS[report.status] ?? report.status}
                  tone={statusTone(report.status)}
                />
                <span className="badge">{report.target_type}</span>
                <span className="ml-auto text-[10px] text-muted">
                  {report.reporter_display_name} ·{" "}
                  {formatCommunityDate(report.created_at)}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-line text-xs leading-5 text-ink-2">
                {report.reason}
              </p>
              <p className="mt-1 break-all font-mono text-[10px] text-muted">
                target: {report.target_id}
              </p>
              {report.resolution_note && (
                <p className="mt-1 text-[11px] text-muted">
                  Resolution: {report.resolution_note}
                </p>
              )}
              {report.status !== "resolved" && report.status !== "dismissed" && (
                <div className="mt-2 space-y-2 border-t border-line pt-2.5">
                  <label className="block text-[11px] text-muted">
                    Resolution note (optional)
                    <input
                      className="input mt-1 h-8 text-[11px]"
                      value={notes[report.id] ?? ""}
                      maxLength={1000}
                      onChange={(event) =>
                        setNotes((current) => ({
                          ...current,
                          [report.id]: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void act(report.id, "assigned")}
                      className="btn btn-secondary h-7 px-2.5 text-[11px]"
                    >
                      Assign to me
                    </button>
                    <button
                      type="button"
                      onClick={() => void act(report.id, "resolved")}
                      className="btn btn-primary h-7 px-2.5 text-[11px]"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => void act(report.id, "dismissed")}
                      className="btn btn-ghost h-7 px-2.5 text-[11px]"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <LoadMoreButton
        loaded={items.length}
        total={total}
        loading={loading}
        onMore={() => void load(items.length)}
      />
    </SectionShell>
  );
}

function MyAssignments({ userId }: { userId: string }) {
  const [items, setItems] = useState<ModeratorAssignment[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    async (offset: number) => {
      setLoading(true);
      setError(null);
      try {
        const result = await listMyAssignments(userId, offset, PAGE_SIZE);
        setItems((current) =>
          offset === 0 ? result.items : [...current, ...result.items],
        );
        setTotal(result.total);
      } catch (caught) {
        captureError(caught);
        setError(friendlyError(caught));
      } finally {
        setLoading(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load(0);
    });
    return () => {
      active = false;
    };
  }, [load]);

  async function complete(id: string) {
    setError(null);
    setNotice(null);
    try {
      await completeModeratorTask(id);
      setNotice("Assignment marked complete.");
      await load(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    }
  }

  return (
    <SectionShell
      eyebrow="Tasks"
      title="My assignments"
      icon={<ClipboardList className="h-[18px] w-[18px]" />}
      count={total}
      onRefresh={() => void load(0)}
      loading={loading}
      error={error}
      notice={notice}
    >
      {loading && items.length === 0 ? (
        <LoadingRow label="Loading assignments..." />
      ) : items.length === 0 ? (
        <EmptyNote>No tasks assigned to you.</EmptyNote>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li key={item.id} className="card-soft p-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill
                  label={item.completed_at ? "Completed" : "Open"}
                  tone={item.completed_at ? "success" : "warning"}
                />
                <span className="badge">{item.task_type}</span>
                <span className="ml-auto text-[10px] text-muted">
                  Assigned {formatCommunityDate(item.assigned_at)}
                  {item.due_at
                    ? ` · Due ${formatCommunityDate(item.due_at)}`
                    : ""}
                </span>
              </div>
              <p className="mt-2 break-all font-mono text-[10px] text-muted">
                {item.task_id}
              </p>
              {item.notes && (
                <p className="mt-1 whitespace-pre-line text-xs text-ink-2">
                  {item.notes}
                </p>
              )}
              {!item.completed_at && (
                <button
                  type="button"
                  onClick={() => void complete(item.id)}
                  className="btn btn-secondary mt-2 h-7 px-2.5 text-[11px]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark complete
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <LoadMoreButton
        loaded={items.length}
        total={total}
        loading={loading}
        onMore={() => void load(items.length)}
      />
    </SectionShell>
  );
}

export function ModeratorPortal() {
  const { access, user } = useAuth();

  if (!canAccessModeratorPortal(access)) return <DeniedCard />;
  if (!access || !user) return <DeniedCard />;

  const owner = isOwner(access);
  const canReviewIdeas =
    hasPermission(access, "ideas.review") ||
    hasPermission(access, "ideas.moderate");
  const canModerateIdeas = hasPermission(access, "ideas.moderate");
  const canPinIdeas = hasPermission(access, "ideas.pin");
  const canReviewReviews =
    hasPermission(access, "reviews.review") ||
    hasPermission(access, "reviews.moderate");
  const canModerateReviews = hasPermission(access, "reviews.moderate");
  const canReviewFeedback = hasPermission(access, "feedback.review");
  const canResolveReports = hasPermission(access, "reports.resolve");
  const canEditAdvisors = hasPermission(access, "advisors.edit");
  const canEditFaculty = hasPermission(access, "faculty.edit");
  const hasAnySection =
    canReviewIdeas ||
    canPinIdeas ||
    canReviewReviews ||
    canReviewFeedback ||
    canResolveReports ||
    canEditAdvisors ||
    canEditFaculty ||
    owner;

  return (
    <div className="space-y-5">
      <div className="card-soft flex items-start gap-3 p-4">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
        <p className="text-[11px] leading-5 text-muted">
          {owner ? "Platform owner" : "Moderator"} tools. Role alone grants
          nothing: only the specific permissions listed below unlock each queue.
          Every moderation action is written to the audit log.
        </p>
      </div>

      {!hasAnySection && (
        <EmptyNote>
          Your moderator role has no permissions assigned yet. Ask the platform
          owner to grant specific permissions.
        </EmptyNote>
      )}

      {canModerateIdeas && (
        <PortalIdeaComposer role={owner ? "admin" : "moderator"} />
      )}
      {canReviewIdeas && (
        <IdeasModeration
          canModerate={canModerateIdeas}
          canPin={canPinIdeas}
          owner={owner}
        />
      )}
      {canModerateIdeas && <CommentsModeration />}
      {canReviewReviews && (
        <ReviewsModeration canModerate={canModerateReviews} />
      )}
      {canReviewFeedback && <FeedbackModeration />}
      {canResolveReports && <ReportsModeration />}
      <MyAssignments userId={user.id} />
      {canEditAdvisors && <AdvisorManager />}
      {canEditFaculty && (
        <>
          <FacultyManager />
          <CourseManager />
        </>
      )}
    </div>
  );
}
