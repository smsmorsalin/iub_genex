"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Lightbulb,
  MessageSquareText,
  Pin,
  Search,
  Send,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import {
  EmptyNote,
  ErrorNote,
  IDEA_STATUS_LABELS,
  LoadingRow,
  StatusPill,
  formatCommunityDate,
  statusTone,
} from "@/components/community/community-ui";
import { cn } from "@/lib/cn";
import {
  hasPermission,
  isOwner,
} from "@/lib/auth/permissions";
import { captureError } from "@/lib/monitoring";
import { friendlyError } from "@/lib/supabase/errors";
import {
  listModeratorCommentsForIdea,
  portalPostIdea,
  portalPostIdeaComment,
  searchModeratorIdeas,
  setIdeaCommentPinned,
  type IdeaStatus,
  type ModeratorIdea,
  type ModeratorIdeaComment,
} from "@/lib/services/ideas";

const COMMENTABLE_STATUSES = new Set<IdeaStatus>([
  "accepted",
  "in_progress",
  "implemented",
]);

export function PortalIdeaComposer({
  role,
  onPosted,
}: {
  role: "admin" | "moderator";
  onPosted?: () => void;
}) {
  const { displayName, access } = useAuth();
  const canPinComments =
    isOwner(access) ||
    hasPermission(access, "ideas.pin") ||
    hasPermission(access, "ideas.moderate");

  const [ideas, setIdeas] = useState<ModeratorIdea[]>([]);
  const [ideasLoading, setIdeasLoading] = useState(false);
  const [ideasError, setIdeasError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selectedIdeaId, setSelectedIdeaId] = useState("");

  const [comments, setComments] = useState<ModeratorIdeaComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentBusyId, setCommentBusyId] = useState<string | null>(null);

  const [ideaTitle, setIdeaTitle] = useState("");
  const [ideaCategory, setIdeaCategory] = useState("general");
  const [ideaBody, setIdeaBody] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [busy, setBusy] = useState<"idea" | "comment" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const attribution =
    role === "admin"
      ? `${displayName?.trim() || "Admin"} (admin)`
      : "Moderator";

  const selectedIdea =
    ideas.find((idea) => idea.id === selectedIdeaId) ?? null;

  const loadIdeas = useCallback(async (needle = "") => {
    setIdeasLoading(true);
    setIdeasError(null);
    try {
      const result = await searchModeratorIdeas(needle, 50);
      setIdeas(result.items);
      setSelectedIdeaId((current) => {
        if (current && result.items.some((idea) => idea.id === current)) {
          return current;
        }
        return result.items[0]?.id ?? "";
      });
    } catch (caught) {
      captureError(caught);
      setIdeasError(friendlyError(caught));
    } finally {
      setIdeasLoading(false);
    }
  }, []);

  const loadComments = useCallback(async (ideaId: string) => {
    if (!ideaId) {
      setComments([]);
      return;
    }
    setCommentsLoading(true);
    setCommentsError(null);
    try {
      setComments(await listModeratorCommentsForIdea(ideaId));
    } catch (caught) {
      captureError(caught);
      setCommentsError(friendlyError(caught));
    } finally {
      setCommentsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void loadIdeas("");
    });
    return () => {
      active = false;
    };
  }, [loadIdeas]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void loadComments(selectedIdeaId);
    });
    return () => {
      active = false;
    };
  }, [selectedIdeaId, loadComments]);

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    await loadIdeas(query);
  }

  async function refreshSelected() {
    await loadIdeas(query);
    await loadComments(selectedIdeaId);
  }

  async function handlePostIdea(event: FormEvent) {
    event.preventDefault();
    const title = ideaTitle.trim();
    const body = ideaBody.trim();
    const category = ideaCategory.trim() || "general";
    if (title.length < 8 || title.length > 160) {
      setError("Title must be 8-160 characters.");
      setNotice(null);
      return;
    }
    if (body.length < 20 || body.length > 10000) {
      setError("Idea description must be 20-10000 characters.");
      setNotice(null);
      return;
    }
    if (category.length < 2 || category.length > 40) {
      setError("Category must be 2-40 characters.");
      setNotice(null);
      return;
    }

    setBusy("idea");
    setError(null);
    setNotice(null);
    try {
      const newId = await portalPostIdea({ title, body, category });
      setIdeaTitle("");
      setIdeaCategory("general");
      setIdeaBody("");
      setNotice(
        role === "admin"
          ? `Idea submitted as ${attribution}. IUB-Genex AI screening publishes clear posts immediately; flagged posts wait for review.`
          : "Idea submitted as Moderator. Your name is not shown. IUB-Genex AI screening publishes clear posts immediately; flagged posts wait for review.",
      );
      setQuery("");
      await loadIdeas("");
      setSelectedIdeaId(newId);
      onPosted?.();
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function handlePostComment(event: FormEvent) {
    event.preventDefault();
    const body = commentBody.trim();
    if (!selectedIdeaId) {
      setError("Select an idea first.");
      setNotice(null);
      return;
    }
    if (body.length < 1 || body.length > 3000) {
      setError("Comment must be 1-3000 characters.");
      setNotice(null);
      return;
    }

    setBusy("comment");
    setError(null);
    setNotice(null);
    try {
      await portalPostIdeaComment(selectedIdeaId, body);
      setCommentBody("");
      setNotice(
        role === "admin"
          ? `Comment submitted as ${attribution}. IUB-Genex AI screening publishes clear comments immediately; flagged comments wait for review.`
          : "Comment submitted as Moderator. Your name is not shown. IUB-Genex AI screening publishes clear comments immediately; flagged comments wait for review.",
      );
      await refreshSelected();
      onPosted?.();
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function handleTogglePin(comment: ModeratorIdeaComment) {
    setCommentBusyId(comment.id);
    setError(null);
    setNotice(null);
    try {
      await setIdeaCommentPinned(comment.id, !comment.is_pinned);
      setNotice(comment.is_pinned ? "Comment unpinned." : "Comment pinned.");
      await refreshSelected();
      onPosted?.();
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setCommentBusyId(null);
    }
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
          <Lightbulb className="h-[18px] w-[18px]" />
        </span>
        <div>
          <p className="eyebrow">Portal posting</p>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            {role === "admin"
              ? "Post ideas and comments as admin"
              : "Post ideas and comments as moderator"}
          </h2>
        </div>
      </div>
      <p className="mt-2 max-w-3xl text-[11px] leading-5 text-muted">
        {role === "admin"
          ? `Official posts made here are shown as "${attribution}".`
          : 'Official posts made here are shown only as "Moderator". Your moderator name is hidden.'}{" "}
        IUB-Genex AI screens portal posts and comments automatically; clear
        content publishes immediately and flagged content goes to moderator
        review. AI can make mistakes. Portal posting targets permanent Ideas
        only. Search posts below to open the full post and all of its comments.
        You can add and pin official comments from there.
      </p>

      {error && (
        <p role="alert" className="mt-3 text-xs text-danger">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-3 text-xs text-success">
          {notice}
        </p>
      )}

      <form
        onSubmit={handlePostIdea}
        className="mt-4 rounded-xl border border-line bg-surface-2/60 p-3.5"
      >
        <p className="text-xs font-semibold text-ink">Post an idea</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
          <label className="block text-[11px] text-muted">
            Title
            <input
              className="input mt-1 h-9 text-xs"
              value={ideaTitle}
              maxLength={160}
              onChange={(event) => {
                setIdeaTitle(event.target.value);
                setError(null);
                setNotice(null);
              }}
              placeholder="Short idea title"
            />
          </label>
          <label className="block text-[11px] text-muted">
            Category
            <input
              className="input mt-1 h-9 text-xs"
              value={ideaCategory}
              maxLength={40}
              onChange={(event) => setIdeaCategory(event.target.value)}
              placeholder="general"
            />
          </label>
        </div>
        <label className="mt-3 block text-[11px] text-muted">
          Description
          <textarea
            className="input mt-1 min-h-24 py-2 text-xs"
            value={ideaBody}
            maxLength={10000}
            onChange={(event) => {
              setIdeaBody(event.target.value);
              setError(null);
              setNotice(null);
            }}
            placeholder="Explain the idea..."
          />
        </label>
        <button
          type="submit"
          disabled={busy !== null}
          className="btn btn-primary mt-3 h-9 px-3 text-xs"
        >
          <Send className="h-3.5 w-3.5" />
          {busy === "idea" ? "Posting idea..." : "Post idea"}
        </button>
      </form>

      <div className="mt-4 rounded-xl border border-line bg-surface-2/60 p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <MessageSquareText className="h-3.5 w-3.5" /> Posts & comments
        </p>
        <form onSubmit={handleSearch} className="mt-3 flex flex-wrap gap-2">
          <input
            className="input h-9 min-w-[180px] flex-1 text-xs"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={80}
            placeholder="Search ideas by title, body, or author"
            aria-label="Search ideas"
          />
          <button
            type="submit"
            disabled={ideasLoading}
            className="btn btn-secondary h-9 px-3 text-xs"
          >
            <Search className="h-3.5 w-3.5" /> Search
          </button>
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                void loadIdeas("");
              }}
              className="btn btn-ghost h-9 px-3 text-xs"
            >
              Clear
            </button>
          )}
        </form>
        {ideasError && (
          <div className="mt-3">
            <ErrorNote
              message={ideasError}
              onRetry={() => void loadIdeas(query)}
            />
          </div>
        )}

        <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
          <div>
            {ideasLoading && ideas.length === 0 ? (
              <LoadingRow label="Loading ideas..." />
            ) : ideas.length === 0 ? (
              <EmptyNote>No posts match that search.</EmptyNote>
            ) : (
              <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                {ideas.map((idea) => {
                  const active = idea.id === selectedIdeaId;
                  return (
                    <li key={idea.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedIdeaId(idea.id)}
                        aria-pressed={active}
                        className={cn(
                          "focus-ring w-full rounded-xl border p-2.5 text-left transition",
                          active
                            ? "border-brand bg-brand-soft/60"
                            : "border-line bg-surface hover:border-brand/50",
                        )}
                      >
                        <span className="flex flex-wrap items-center gap-1.5">
                          <StatusPill
                            label={
                              IDEA_STATUS_LABELS[idea.status] ?? idea.status
                            }
                            tone={statusTone(idea.status)}
                          />
                          {idea.is_pinned && <span className="badge">Pinned</span>}
                          {(idea.automod_flags?.length ?? 0) > 0 && (
                            <span className="badge badge-warning">Flagged</span>
                          )}
                        </span>
                        <span className="mt-1 block text-xs font-semibold text-ink">
                          {idea.title}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-muted">
                          {idea.author_display_name} ·{" "}
                          {formatCommunityDate(idea.created_at)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="min-w-0 rounded-xl border border-line bg-surface p-3.5">
            {!selectedIdea ? (
              <p className="text-xs text-muted">
                Select a post to view the full post and all comments.
              </p>
            ) : (
              <div className="space-y-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill
                      label={
                        IDEA_STATUS_LABELS[selectedIdea.status] ??
                        selectedIdea.status
                      }
                      tone={statusTone(selectedIdea.status)}
                    />
                    <span className="badge">{selectedIdea.category}</span>
                    {selectedIdea.is_pinned && (
                      <span className="badge badge-brand">Pinned</span>
                    )}
                    {(selectedIdea.automod_flags?.length ?? 0) > 0 && (
                      <span className="badge badge-warning">
                        Flagged: {selectedIdea.automod_flags?.join(", ")}
                      </span>
                    )}
                    <span className="ml-auto text-[10px] text-muted">
                      {selectedIdea.author_display_name} ·{" "}
                      {formatCommunityDate(selectedIdea.created_at)}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-ink">
                    {selectedIdea.title}
                  </h3>
                  <p className="mt-1 whitespace-pre-line text-xs leading-5 text-ink-2">
                    {selectedIdea.body}
                  </p>
                  <p className="mt-1 text-[10px] text-muted">
                    {selectedIdea.vote_count} vote
                    {selectedIdea.vote_count === 1 ? "" : "s"}
                  </p>
                </div>

                <div className="border-t border-line pt-3">
                  <p className="text-xs font-semibold text-ink">
                    All comments ({comments.length})
                  </p>
                  {commentsError && (
                    <div className="mt-2">
                      <ErrorNote
                        message={commentsError}
                        onRetry={() => void loadComments(selectedIdeaId)}
                      />
                    </div>
                  )}
                  {commentsLoading && comments.length === 0 ? (
                    <LoadingRow label="Loading comments..." />
                  ) : comments.length === 0 ? (
                    <p className="mt-2 text-[11px] text-muted">
                      No comments on this post yet.
                    </p>
                  ) : (
                    <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
                      {comments.map((comment) => (
                        <li
                          key={comment.id}
                          className="rounded-lg border border-line bg-surface-2/50 p-2.5"
                        >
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
                            {comment.is_pinned && (
                              <span className="badge badge-brand">
                                <Pin className="h-3 w-3" /> Pinned
                              </span>
                            )}
                            {(comment.automod_flags?.length ?? 0) > 0 && (
                              <span className="badge badge-warning">Flagged</span>
                            )}
                            <span className="ml-auto text-[10px] text-muted">
                              {comment.author_display_name} ·{" "}
                              {formatCommunityDate(comment.created_at)}
                            </span>
                          </div>
                          <p className="mt-1.5 whitespace-pre-line text-xs leading-5 text-ink-2">
                            {comment.body}
                          </p>
                          {canPinComments && (
                            <button
                              type="button"
                              disabled={commentBusyId === comment.id}
                              onClick={() => void handleTogglePin(comment)}
                              className="btn btn-secondary mt-2 h-7 px-2.5 text-[11px]"
                            >
                              <Pin className="h-3 w-3" />
                              {comment.is_pinned ? "Unpin" : "Pin comment"}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {COMMENTABLE_STATUSES.has(selectedIdea.status) ? (
                    <form onSubmit={handlePostComment} className="mt-3">
                      <label className="block text-[11px] text-muted">
                        Add an official comment to this post
                        <textarea
                          className="input mt-1 min-h-20 py-2 text-xs"
                          value={commentBody}
                          maxLength={3000}
                          onChange={(event) => {
                            setCommentBody(event.target.value);
                            setError(null);
                            setNotice(null);
                          }}
                          placeholder="Write an official comment..."
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={busy !== null}
                        className="btn btn-primary mt-2 h-9 px-3 text-xs"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {busy === "comment"
                          ? "Posting comment..."
                          : "Post comment"}
                      </button>
                    </form>
                  ) : (
                    <p className="mt-3 text-[11px] text-muted">
                      Comments are closed while this idea is in its current
                      status.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
