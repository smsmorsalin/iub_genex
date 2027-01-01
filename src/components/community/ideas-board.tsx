"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ChevronDown,
  ChevronUp,
  Lightbulb,
  MessageCircle,
  Pin,
  Plus,
  Send,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { canSubmitCommunityContent } from "@/lib/auth/permissions";
import { cn } from "@/lib/cn";
import { captureError } from "@/lib/monitoring";
import { friendlyError } from "@/lib/supabase/errors";
import {
  deleteMyIdea,
  deleteMyIdeaComment,
  listMyComments,
  listMyIdeas,
  listMyIdeaVotes,
  listPublicComments,
  listPublicIdeas,
  submitIdea,
  submitIdeaComment,
  toggleIdeaVote,
  type MyIdea,
  type MyIdeaComment,
  type PublicIdea,
  type PublicIdeaComment,
} from "@/lib/services/ideas";
import {
  IDEA_CATEGORIES,
  commentSchema,
  firstIssue,
  ideaSchema,
} from "@/lib/validation/community";
import { ReportButton } from "./report-button";
import {
  EmptyNote,
  ErrorNote,
  IDEA_STATUS_LABELS,
  LoadMoreButton,
  LoadingRow,
  StatusPill,
  formatCommunityDate,
  statusTone,
} from "./community-ui";

const PAGE_SIZE = 10;
const COMMENT_PAGE_SIZE = 25;

type Tab = "published" | "mine" | "my-comments";

const CATEGORY_LABELS: Record<string, string> = {
  general: "General",
  academic: "Academic",
  campus: "Campus",
  facilities: "Facilities",
  administration: "Administration",
  technology: "Technology",
  wellbeing: "Wellbeing",
  other: "Other",
};

function IdeaCard({
  idea,
  voted,
  onVote,
  voting,
  readOnly,
  onIdeaDeleted,
}: {
  idea: PublicIdea;
  voted: boolean;
  onVote: () => void;
  voting: boolean;
  readOnly: boolean;
  onIdeaDeleted: (ideaId: string) => void;
}) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<PublicIdeaComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentBody, setCommentBody] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentMsg, setCommentMsg] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [ideaDeleting, setIdeaDeleting] = useState(false);
  const [commentDeletingId, setCommentDeletingId] = useState<string | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function loadComments() {
    setCommentsLoading(true);
    setCommentsError(null);
    try {
      const rows = await listPublicComments(idea.id, 0, COMMENT_PAGE_SIZE);
      setComments(rows);
    } catch (caught) {
      captureError(caught);
      setCommentsError(friendlyError(caught));
    } finally {
      setCommentsLoading(false);
    }
  }

  function toggleComments() {
    const next = !commentsOpen;
    setCommentsOpen(next);
    if (next && comments.length === 0) void loadComments();
  }

  async function handleDeleteIdea() {
    if (!idea.is_own || ideaDeleting || readOnly) return;
    const confirmed = window.confirm(
      "Delete your idea and all of its comments? This cannot be undone.",
    );
    if (!confirmed) return;
    setIdeaDeleting(true);
    setDeleteError(null);
    try {
      await deleteMyIdea(idea.id);
      onIdeaDeleted(idea.id);
    } catch (caught) {
      captureError(caught);
      setDeleteError(friendlyError(caught));
    } finally {
      setIdeaDeleting(false);
    }
  }

  async function handleDeleteComment(commentId: string) {
    if (commentDeletingId || readOnly) return;
    const confirmed = window.confirm(
      "Delete your comment? This cannot be undone.",
    );
    if (!confirmed) return;
    setCommentDeletingId(commentId);
    setCommentError(null);
    try {
      await deleteMyIdeaComment(commentId);
      setComments((current) => current.filter((row) => row.id !== commentId));
      setCommentMsg("Comment deleted.");
    } catch (caught) {
      captureError(caught);
      setCommentError(friendlyError(caught));
    } finally {
      setCommentDeletingId(null);
    }
  }

  async function handleComment(event: FormEvent) {
    event.preventDefault();
    if (readOnly) {
      setCommentError("Admins and moderators cannot submit community content");
      return;
    }
    const parsed = commentSchema.safeParse({ body: commentBody });
    if (!parsed.success) {
      setCommentError(firstIssue(parsed.error));
      return;
    }
    setCommentBusy(true);
    setCommentError(null);
    try {
      await submitIdeaComment(idea.id, parsed.data.body);
      setCommentBody("");
      setCommentMsg(
        "Comment submitted. It publishes automatically if it passes screening; flagged comments go to moderator review.",
      );
    } catch (caught) {
      captureError(caught);
      setCommentError(friendlyError(caught));
    } finally {
      setCommentBusy(false);
    }
  }

  return (
    <li className="card animate-in p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={onVote}
          disabled={voting || readOnly}
          title={
            readOnly
              ? "Admins and moderators can view ideas but cannot vote"
              : undefined
          }
          aria-pressed={voted}
          aria-label={`${voted ? "Remove vote from" : "Vote for"} ${idea.title}`}
          className={cn(
            "focus-ring flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
            voted
              ? "border-brand bg-brand-soft text-brand"
              : "border-line bg-surface-2 text-ink-2 hover:border-brand hover:text-brand",
          )}
        >
          <ThumbsUp className="h-4 w-4" />
          <span className="mt-0.5 tabular-nums">{idea.vote_count}</span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {idea.is_pinned && (
              <span className="badge badge-brand">
                <Pin className="h-3 w-3" /> Pinned
              </span>
            )}
            <StatusPill
              label={IDEA_STATUS_LABELS[idea.status] ?? idea.status}
              tone={statusTone(idea.status)}
            />
            <span className="badge">
              {CATEGORY_LABELS[idea.category] ?? idea.category}
            </span>
            <span className="ml-auto text-[10px] text-muted">
              {formatCommunityDate(idea.published_at ?? idea.created_at)}
            </span>
          </div>
          <h3 className="mt-2 text-base font-semibold tracking-tight text-ink">
            {idea.title}
          </h3>
          <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink-2">
            {idea.body}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
            <span className="font-medium text-ink-2">
              {idea.author_display_name}
            </span>
            <span>·</span>
            <button
              type="button"
              onClick={toggleComments}
              aria-expanded={commentsOpen}
              className="btn btn-ghost h-7 px-2 text-[11px] text-muted hover:text-ink"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {commentsOpen ? "Hide comments" : "Comments"}
              {commentsOpen ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
            {idea.is_own && !readOnly && (
              <button
                type="button"
                onClick={() => void handleDeleteIdea()}
                disabled={ideaDeleting}
                className="btn btn-ghost h-7 px-2 text-[11px] text-danger"
                aria-label="Delete your idea"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {ideaDeleting ? "Deleting..." : "Delete"}
              </button>
            )}
            <ReportButton targetType="idea" targetId={idea.id} />
          </div>
          {deleteError && (
            <p role="alert" className="mt-2 text-[11px] text-danger">
              {deleteError}
            </p>
          )}

          {commentsOpen && (
            <div className="mt-3 space-y-3 border-t border-line pt-3">
              {commentsLoading ? (
                <LoadingRow label="Loading comments..." />
              ) : commentsError ? (
                <ErrorNote message={commentsError} onRetry={() => void loadComments()} />
              ) : comments.length === 0 ? (
                <p className="text-xs text-muted">No published comments yet.</p>
              ) : (
                <ul className="space-y-2">
                  {comments.map((comment) => (
                    <li key={comment.id} className="card-soft px-3.5 py-2.5">
                      {comment.is_pinned && (
                        <span className="badge badge-brand mb-1.5">
                          <Pin className="h-3 w-3" /> Pinned
                        </span>
                      )}
                      <p className="whitespace-pre-line text-xs leading-5 text-ink-2">
                        {comment.body}
                      </p>
                      <p className="mt-1 text-[10px] text-muted">
                        {comment.author_display_name} ·{" "}
                        {formatCommunityDate(comment.created_at)}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {comment.is_own && !readOnly && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteComment(comment.id)}
                            disabled={commentDeletingId === comment.id}
                            className="btn btn-ghost h-7 px-2 text-[11px] text-danger"
                            aria-label="Delete your comment"
                          >
                            <Trash2 className="h-3 w-3" />
                            {commentDeletingId === comment.id
                              ? "Deleting..."
                              : "Delete"}
                          </button>
                        )}
                        <ReportButton
                          targetType="comment"
                          targetId={comment.id}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {commentMsg && (
                <p role="status" className="text-[11px] text-success">
                  {commentMsg}
                </p>
              )}
              {commentError && (
                <p role="alert" className="text-[11px] text-danger">
                  {commentError}
                </p>
              )}
              {readOnly ? (
                <p className="rounded-xl border border-line bg-surface-2/60 px-3 py-2.5 text-[11px] leading-5 text-muted">
                  Admin and moderator accounts can view ideas and comments but
                  cannot add comments.
                </p>
              ) : (
                <form onSubmit={handleComment} className="space-y-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-ink-2">
                      Add a comment
                    </span>
                    <textarea
                      className="input min-h-[72px] text-xs"
                      value={commentBody}
                      maxLength={3000}
                      onChange={(event) => {
                        setCommentBody(event.target.value);
                        setCommentError(null);
                        setCommentMsg(null);
                      }}
                      placeholder="Keep it respectful. Comments are reviewed before publishing."
                    />
                  </label>
                  {commentError && (
                    <p role="alert" className="text-[11px] text-danger">
                      {commentError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={commentBusy}
                    className="btn btn-secondary h-8 px-2.5 text-[11px]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {commentBusy ? "Submitting..." : "Submit comment"}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

export function IdeasBoard() {
  const { status, access } = useAuth();
  const readOnly =
    status === "authenticated" && !canSubmitCommunityContent(access);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("published");
  const [ideas, setIdeas] = useState<PublicIdea[]>([]);
  const [ideasTotal, setIdeasTotal] = useState(0);
  const [ideasLoading, setIdeasLoading] = useState(false);
  const [ideasError, setIdeasError] = useState<string | null>(null);
  const [votes, setVotes] = useState<Set<string>>(new Set());
  const [votingId, setVotingId] = useState<string | null>(null);
  const [voteError, setVoteError] = useState<string | null>(null);

  const [myIdeas, setMyIdeas] = useState<MyIdea[]>([]);
  const [myIdeasTotal, setMyIdeasTotal] = useState(0);
  const [myIdeasLoading, setMyIdeasLoading] = useState(false);
  const [myIdeasError, setMyIdeasError] = useState<string | null>(null);

  const [myComments, setMyComments] = useState<MyIdeaComment[]>([]);
  const [myCommentsTotal, setMyCommentsTotal] = useState(0);
  const [myCommentsLoading, setMyCommentsLoading] = useState(false);
  const [myCommentsError, setMyCommentsError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("general");
  const [formError, setFormError] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  const loadPublished = useCallback(async (offset: number) => {
    setIdeasLoading(true);
    setIdeasError(null);
    try {
      const result = await listPublicIdeas(offset, PAGE_SIZE);
      setIdeas((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setIdeasTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setIdeasError(friendlyError(caught));
    } finally {
      setIdeasLoading(false);
    }
  }, []);

  const loadVotes = useCallback(async () => {
    try {
      setVotes(await listMyIdeaVotes());
    } catch (caught) {
      captureError(caught);
    }
  }, []);

  const loadMine = useCallback(async (offset: number) => {
    setMyIdeasLoading(true);
    setMyIdeasError(null);
    try {
      const result = await listMyIdeas(offset, PAGE_SIZE);
      setMyIdeas((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setMyIdeasTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setMyIdeasError(friendlyError(caught));
    } finally {
      setMyIdeasLoading(false);
    }
  }, []);

  const loadMyComments = useCallback(async (offset: number) => {
    setMyCommentsLoading(true);
    setMyCommentsError(null);
    try {
      const result = await listMyComments(offset, PAGE_SIZE);
      setMyComments((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setMyCommentsTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setMyCommentsError(friendlyError(caught));
    } finally {
      setMyCommentsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void loadPublished(0);
      void loadVotes();
    });
    return () => {
      active = false;
    };
  }, [loadPublished, loadVotes]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (tab === "mine") void loadMine(0);
      if (tab === "my-comments") void loadMyComments(0);
    });
    return () => {
      active = false;
    };
  }, [tab, loadMine, loadMyComments]);

  async function handleVote(idea: PublicIdea) {
    if (readOnly) {
      setVoteError("Admins and moderators cannot submit community content");
      return;
    }
    setVotingId(idea.id);
    setVoteError(null);
    try {
      const nowVoted = await toggleIdeaVote(idea.id);
      setVotes((current) => {
        const next = new Set(current);
        if (nowVoted) next.add(idea.id);
        else next.delete(idea.id);
        return next;
      });
      setIdeas((current) =>
        current.map((row) =>
          row.id === idea.id
            ? {
                ...row,
                vote_count: Math.max(0, row.vote_count + (nowVoted ? 1 : -1)),
              }
            : row,
        ),
      );
    } catch (caught) {
      captureError(caught);
      setVoteError(friendlyError(caught));
    } finally {
      setVotingId(null);
    }
  }

  async function handleSubmitIdea(event: FormEvent) {
    event.preventDefault();
    if (readOnly) {
      setFormError("Admins and moderators cannot submit community content");
      return;
    }
    const parsed = ideaSchema.safeParse({ title, body, category });
    if (!parsed.success) {
      setFormError(firstIssue(parsed.error));
      return;
    }
    setFormBusy(true);
    setFormError(null);
    setFormNotice(null);
    try {
      await submitIdea(parsed.data);
      setTitle("");
      setBody("");
      setCategory("general");
      setFormOpen(false);
      setFormNotice(
        "Idea submitted. Posts that pass automatic screening publish immediately; flagged posts are held for moderator review.",
      );
      if (tab === "mine") await loadMine(0);
      else setTab("mine");
    } catch (caught) {
      captureError(caught);
      setFormError(friendlyError(caught));
    } finally {
      setFormBusy(false);
    }
  }

  function handlePublicIdeaDeleted(ideaId: string) {
    const existedPublic = ideas.some((row) => row.id === ideaId);
    const existedMine = myIdeas.some((row) => row.id === ideaId);
    setIdeas((current) => current.filter((row) => row.id !== ideaId));
    if (existedPublic) {
      setIdeasTotal((current) => Math.max(0, current - 1));
    }
    setMyIdeas((current) => current.filter((row) => row.id !== ideaId));
    if (existedMine) {
      setMyIdeasTotal((current) => Math.max(0, current - 1));
    }
  }

  async function handleDeleteMyIdea(ideaId: string) {
    if (deletingId || readOnly) return;
    if (
      !window.confirm(
        "Delete your idea and all of its comments? This cannot be undone.",
      )
    ) {
      return;
    }
    const existedPublic = ideas.some((row) => row.id === ideaId);
    const existedMine = myIdeas.some((row) => row.id === ideaId);
    setDeletingId(ideaId);
    setActionError(null);
    setActionNotice(null);
    try {
      await deleteMyIdea(ideaId);
      setMyIdeas((current) => current.filter((row) => row.id !== ideaId));
      if (existedMine) {
        setMyIdeasTotal((current) => Math.max(0, current - 1));
      }
      setIdeas((current) => current.filter((row) => row.id !== ideaId));
      if (existedPublic) {
        setIdeasTotal((current) => Math.max(0, current - 1));
      }
      setActionNotice("Your idea was deleted.");
    } catch (caught) {
      captureError(caught);
      setActionError(friendlyError(caught));
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDeleteMyComment(commentId: string) {
    if (deletingId || readOnly) return;
    if (!window.confirm("Delete your comment? This cannot be undone.")) {
      return;
    }
    setDeletingId(commentId);
    setActionError(null);
    setActionNotice(null);
    try {
      await deleteMyIdeaComment(commentId);
      setMyComments((current) =>
        current.filter((row) => row.id !== commentId),
      );
      setMyCommentsTotal((current) => Math.max(0, current - 1));
      setActionNotice("Your comment was deleted.");
    } catch (caught) {
      captureError(caught);
      setActionError(friendlyError(caught));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="card-soft flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="max-w-2xl text-xs leading-5 text-muted">
          {readOnly
            ? "Read-only staff view: admin and moderator accounts can view ideas, votes, and comments but cannot submit ideas, vote, comment, or report content."
            : "This is a moderated board. One vote per IUB account, one vote per idea. Ideas publish under your profile display name. Bad words are not allowed and everything is reviewed before appearing publicly."}
        </p>
        {!readOnly && (
          <button
            type="button"
            onClick={() => {
              setFormOpen((open) => !open);
              setFormNotice(null);
            }}
            className="btn btn-primary h-9 px-3 text-xs"
          >
            {formOpen ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {formOpen ? "Close form" : "Share an idea"}
          </button>
        )}
      </div>

      {actionError && <ErrorNote message={actionError} />}
      {actionNotice && (
        <p role="status" className="text-xs text-success">
          {actionNotice}
        </p>
      )}

      {formNotice && (
        <p
          role="status"
          className="rounded-xl border border-[color-mix(in_srgb,var(--success)_28%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3.5 py-2.5 text-xs text-ink-2"
        >
          {formNotice}
        </p>
      )}

      {formOpen && !readOnly && (
        <form
          onSubmit={handleSubmitIdea}
          noValidate
          className="card animate-in space-y-4 p-5"
        >
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
              <Lightbulb className="h-[18px] w-[18px]" />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight text-ink">
                New idea
              </h2>
              <p className="text-xs text-muted">
                Submitted as pending for moderation.
              </p>
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">
              Title
            </span>
            <input
              className="input"
              value={title}
              maxLength={160}
              onChange={(event) => {
                setTitle(event.target.value);
                setFormError(null);
              }}
              placeholder="Short, clear summary (8-160 characters)"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">
              Category
            </span>
            <select
              className="input"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {IDEA_CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {CATEGORY_LABELS[option] ?? option}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-2">
              Description
            </span>
            <textarea
              className="input min-h-[120px] leading-6"
              value={body}
              maxLength={10000}
              onChange={(event) => {
                setBody(event.target.value);
                setFormError(null);
              }}
              placeholder="What problem does it solve? Keep it respectful and avoid private data (20-10000 characters)."
            />
          </label>
          {formError && (
            <p role="alert" className="text-xs text-danger">
              {formError}
            </p>
          )}
          <p className="text-[11px] leading-5 text-muted">
            Posts publish under your profile display name, not a name typed here.
            Up to 5 ideas per day.
          </p>
          <button type="submit" disabled={formBusy} className="btn btn-primary">
            <Send className="h-4 w-4" />
            {formBusy ? "Submitting..." : "Submit idea"}
          </button>
        </form>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Ideas views">
        {(
          [
            ["published", "Published ideas"],
            ["mine", "My ideas"],
            ["my-comments", "My comments"],
          ] as Array<[Tab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "focus-ring rounded-xl border px-3.5 py-2 text-xs font-medium transition",
              tab === key
                ? "border-brand bg-brand-soft text-ink"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "published" && (
        <section className="space-y-3" role="tabpanel">
          {voteError && <ErrorNote message={voteError} />}
          {ideasError && (
            <ErrorNote
              message={ideasError}
              onRetry={() => void loadPublished(0)}
            />
          )}
          {ideasLoading && ideas.length === 0 ? (
            <LoadingRow label="Loading ideas..." />
          ) : ideas.length === 0 ? (
            <EmptyNote>
              No published ideas yet. Accepted ideas from the moderation queue
              appear here.
            </EmptyNote>
          ) : (
            <ul className="space-y-3">
              {ideas.map((idea) => (
                <IdeaCard
                  key={idea.id}
                  idea={idea}
                  voted={votes.has(idea.id)}
                  voting={votingId === idea.id}
                  readOnly={readOnly}
                  onVote={() => void handleVote(idea)}
                  onIdeaDeleted={handlePublicIdeaDeleted}
                />
              ))}
            </ul>
          )}
          <LoadMoreButton
            loaded={ideas.length}
            total={ideasTotal}
            loading={ideasLoading}
            onMore={() => void loadPublished(ideas.length)}
          />
        </section>
      )}

      {tab === "mine" && (
        <section className="space-y-3" role="tabpanel">
          {myIdeasError && (
            <ErrorNote message={myIdeasError} onRetry={() => void loadMine(0)} />
          )}
          {myIdeasLoading && myIdeas.length === 0 ? (
            <LoadingRow label="Loading your ideas..." />
          ) : myIdeas.length === 0 ? (
            <EmptyNote>You have not submitted any ideas yet.</EmptyNote>
          ) : (
            <ul className="space-y-3">
              {myIdeas.map((idea) => (
                <li key={idea.id} className="card p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill
                      label={IDEA_STATUS_LABELS[idea.status] ?? idea.status}
                      tone={statusTone(idea.status)}
                    />
                    <span className="badge">
                      {CATEGORY_LABELS[idea.category] ?? idea.category}
                    </span>
                    <span className="ml-auto text-[10px] text-muted">
                      Submitted {formatCommunityDate(idea.created_at)}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-semibold tracking-tight text-ink">
                    {idea.title}
                  </h3>
                  <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink-2">
                    {idea.body}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-muted">
                      {idea.vote_count} vote{idea.vote_count === 1 ? "" : "s"}
                      {idea.published_at
                        ? ` · Published ${formatCommunityDate(idea.published_at)}`
                        : ""}
                    </p>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteMyIdea(idea.id)}
                        disabled={deletingId === idea.id}
                        className="btn btn-ghost h-7 px-2 text-[11px] text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deletingId === idea.id ? "Deleting..." : "Delete"}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <LoadMoreButton
            loaded={myIdeas.length}
            total={myIdeasTotal}
            loading={myIdeasLoading}
            onMore={() => void loadMine(myIdeas.length)}
          />
        </section>
      )}

      {tab === "my-comments" && (
        <section className="space-y-3" role="tabpanel">
          {myCommentsError && (
            <ErrorNote
              message={myCommentsError}
              onRetry={() => void loadMyComments(0)}
            />
          )}
          {myCommentsLoading && myComments.length === 0 ? (
            <LoadingRow label="Loading your comments..." />
          ) : myComments.length === 0 ? (
            <EmptyNote>You have not posted any comments yet.</EmptyNote>
          ) : (
            <ul className="space-y-2.5">
              {myComments.map((comment) => (
                <li key={comment.id} className="card-soft p-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill
                      label={
                        comment.status === "published"
                          ? "Published"
                          : comment.status === "hidden"
                            ? "Hidden"
                            : "Pending review"
                      }
                      tone={statusTone(comment.status)}
                    />
                    <span className="ml-auto text-[10px] text-muted">
                      {formatCommunityDate(comment.created_at)}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-xs leading-5 text-ink-2">
                    {comment.body}
                  </p>
                  {!readOnly && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void handleDeleteMyComment(comment.id)}
                        disabled={deletingId === comment.id}
                        className="btn btn-ghost h-7 px-2 text-[11px] text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deletingId === comment.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <LoadMoreButton
            loaded={myComments.length}
            total={myCommentsTotal}
            loading={myCommentsLoading}
            onMore={() => void loadMyComments(myComments.length)}
          />
        </section>
      )}
    </div>
  );
}
