"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Lightbulb, MessageSquareText, Send } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { captureError } from "@/lib/monitoring";
import { friendlyError } from "@/lib/supabase/errors";
import {
  listModeratorIdeas,
  portalPostIdea,
  portalPostIdeaComment,
  type IdeaStatus,
  type ModeratorIdea,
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
  const { displayName } = useAuth();
  const [ideas, setIdeas] = useState<ModeratorIdea[]>([]);
  const [ideaId, setIdeaId] = useState("");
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

  const loadIdeas = useCallback(async () => {
    try {
      const result = await listModeratorIdeas(0, 100);
      const commentable = result.items.filter((idea) =>
        COMMENTABLE_STATUSES.has(idea.status),
      );
      setIdeas(commentable);
      setIdeaId((current) =>
        current && commentable.some((idea) => idea.id === current)
          ? current
          : (commentable[0]?.id ?? ""),
      );
    } catch (caught) {
      captureError(caught);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void loadIdeas();
    });
    return () => {
      active = false;
    };
  }, [loadIdeas]);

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
      await portalPostIdea({ title, body, category });
      setIdeaTitle("");
      setIdeaCategory("general");
      setIdeaBody("");
      setNotice(
        role === "admin"
          ? `Idea posted as ${attribution}.`
          : "Idea posted as Moderator. Your name is not shown.",
      );
      await loadIdeas();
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
    if (!ideaId) {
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
      await portalPostIdeaComment(ideaId, body);
      setCommentBody("");
      setNotice(
        role === "admin"
          ? `Comment posted as ${attribution}.`
          : "Comment posted as Moderator. Your name is not shown.",
      );
      await loadIdeas();
      onPosted?.();
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusy(null);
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
          ? `Posts made here are published immediately and shown as "${attribution}".`
          : 'Posts made here are published immediately and shown only as "Moderator". Your moderator name is hidden.'}{" "}
        Posting from the normal community board still uses the normal account
        display name.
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

      <form
        onSubmit={handlePostComment}
        className="mt-4 rounded-xl border border-line bg-surface-2/60 p-3.5"
      >
        <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
          <MessageSquareText className="h-3.5 w-3.5" /> Post a comment
        </p>
        <label className="mt-3 block text-[11px] text-muted">
          Idea
          <select
            className="input mt-1 h-9 text-xs"
            value={ideaId}
            onChange={(event) => setIdeaId(event.target.value)}
          >
            {ideas.length === 0 ? (
              <option value="">No public ideas available</option>
            ) : (
              ideas.map((idea) => (
                <option key={idea.id} value={idea.id}>
                  {idea.title}
                </option>
              ))
            )}
          </select>
        </label>
        <label className="mt-3 block text-[11px] text-muted">
          Comment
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
          disabled={busy !== null || ideas.length === 0}
          className="btn btn-primary mt-3 h-9 px-3 text-xs"
        >
          <Send className="h-3.5 w-3.5" />
          {busy === "comment" ? "Posting comment..." : "Post comment"}
        </button>
      </form>
    </section>
  );
}
