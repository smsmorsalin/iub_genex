"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { MessageCircle, Send } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { canSubmitCommunityContent } from "@/lib/auth/permissions";
import { captureError } from "@/lib/monitoring";
import {
  IDEA_STATUS_LABELS,
  ErrorNote,
  LoadingRow,
  StatusPill,
  formatCommunityDate,
} from "@/components/community/community-ui";
import {
  listPublicComments,
  listPublicTemporaryPosts,
  submitIdea,
  submitIdeaComment,
  TEMPORARY_POST_CATEGORIES,
  type PublicIdea,
  type PublicIdeaComment,
} from "@/lib/services/ideas";
import {
  commentSchema,
  firstIssue,
  temporaryPostCommentSchema,
  temporaryPostSchema,
} from "@/lib/validation/community";
import { friendlyError } from "@/lib/supabase/errors";
import { ReportButton } from "./report-button";

const CATEGORY_LABELS: Record<(typeof TEMPORARY_POST_CATEGORIES)[number], string> = {
  project_mates: "Find project mates",
  faculty_review: "Faculty review discussion",
  course_suggestion: "Course suggestion",
};

function TemporaryPostCard({
  post,
  readOnly,
}: {
  post: PublicIdea;
  readOnly: boolean;
}) {
  const [comments, setComments] = useState<PublicIdeaComment[]>([]);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentBody, setCommentBody] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [commentNotice, setCommentNotice] = useState<string | null>(null);

  async function loadComments() {
    setCommentsLoading(true);
    setCommentsError(null);
    try {
      setComments(await listPublicComments(post.id));
    } catch (caught) {
      captureError(caught);
      setCommentsError(friendlyError(caught));
    } finally {
      setCommentsLoading(false);
    }
  }

  async function toggleComments() {
    const shouldOpen = !commentsOpen;
    setCommentsOpen(shouldOpen);
    if (shouldOpen && comments.length === 0) await loadComments();
  }

  async function handleComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const schema =
      post.category === "project_mates"
        ? temporaryPostCommentSchema
        : commentSchema;
    const parsed = schema.safeParse({ body: commentBody });
    if (!parsed.success) {
      setCommentError(firstIssue(parsed.error));
      return;
    }
    setCommentBusy(true);
    setCommentError(null);
    setCommentNotice(null);
    try {
      await submitIdeaComment(post.id, parsed.data.body);
      setCommentBody("");
      setCommentNotice("Comment submitted for review.");
    } catch (caught) {
      captureError(caught);
      setCommentError(friendlyError(caught));
    } finally {
      setCommentBusy(false);
    }
  }

  const category =
    CATEGORY_LABELS[post.category as keyof typeof CATEGORY_LABELS] ??
    post.category;

  return (
    <article className="card space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="badge">{category}</span>
        <StatusPill
          label={IDEA_STATUS_LABELS[post.status] ?? post.status}
          tone={post.status === "accepted" ? "success" : "neutral"}
        />
      </div>
      <div>
        <h2 className="font-semibold text-ink">{post.title}</h2>
        <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink-2">
          {post.body}
        </p>
        <p className="mt-2 text-[11px] text-muted">
          {post.author_display_name} · {formatCommunityDate(post.created_at)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void toggleComments()}
          className="btn btn-ghost h-8 px-2.5 text-xs"
          aria-expanded={commentsOpen}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          {commentsOpen ? "Hide comments" : "Comments"}
        </button>
        <ReportButton targetType="idea" targetId={post.id} />
      </div>

      {commentsOpen && (
        <section className="space-y-3 border-t border-line pt-3">
          {commentsLoading ? (
            <LoadingRow label="Loading comments..." />
          ) : commentsError ? (
            <ErrorNote message={commentsError} onRetry={() => void loadComments()} />
          ) : comments.length === 0 ? (
            <p className="text-xs text-muted">No published comments yet.</p>
          ) : (
            <ul className="space-y-2">
              {comments.map((comment) => (
                <li key={comment.id} className="card-soft px-3 py-2">
                  <p className="whitespace-pre-line text-xs leading-5 text-ink-2">
                    {comment.body}
                  </p>
                  <p className="mt-1 text-[10px] text-muted">
                    {comment.author_display_name} ·{" "}
                    {formatCommunityDate(comment.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}

          {commentNotice && (
            <p role="status" className="text-xs text-success">
              {commentNotice}
            </p>
          )}
          {commentError && <ErrorNote message={commentError} />}
          {readOnly ? (
            <p className="text-xs text-muted">
              Staff accounts can read posts but cannot comment.
            </p>
          ) : (
            <form onSubmit={handleComment} className="space-y-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-2">
                  Add a comment
                </span>
                <textarea
                  className="input min-h-[72px] text-xs"
                  value={commentBody}
                  maxLength={3000}
                  onChange={(event) => {
                    setCommentBody(event.target.value);
                    setCommentError(null);
                    setCommentNotice(null);
                  }}
                  placeholder="Comments are reviewed before publishing."
                />
              </label>
              <button
                type="submit"
                disabled={commentBusy}
                className="btn btn-secondary h-8 px-2.5 text-xs"
              >
                <Send className="h-3.5 w-3.5" />
                {commentBusy ? "Submitting..." : "Submit comment"}
              </button>
            </form>
          )}
        </section>
      )}
    </article>
  );
}

export function FacultyPostsPage() {
  const { status, access } = useAuth();
  const readOnly =
    status === "authenticated" && !canSubmitCommunityContent(access);
  const [posts, setPosts] = useState<PublicIdea[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] =
    useState<(typeof TEMPORARY_POST_CATEGORIES)[number]>("project_mates");
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await listPublicTemporaryPosts();
      setPosts(result.items);
    } catch (caught) {
      captureError(caught);
      setLoadError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void loadPosts();
    });
    return () => {
      active = false;
    };
  }, [loadPosts]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = temporaryPostSchema.safeParse({ title, body, category });
    if (!parsed.success) {
      setFormError(firstIssue(parsed.error));
      return;
    }
    setSubmitting(true);
    setFormError(null);
    setNotice(null);
    try {
      await submitIdea(parsed.data);
      setTitle("");
      setBody("");
      setNotice(
        "Post submitted. It publishes automatically if it passes screening; flagged posts go to moderator review.",
      );
    } catch (caught) {
      captureError(caught);
      setFormError(friendlyError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="card space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-ink">Create a post</h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            Share a project-mate request, faculty review discussion, or course
            suggestion. Posts and comments require a verified @iub.edu.bd
            student account. A basic automated screen publishes clear posts and
            holds flagged ones for moderator review.
          </p>
        </div>
        {readOnly ? (
          <p className="rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs text-muted">
            Staff accounts can read this board but cannot post or comment.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-2">
                Post type
              </span>
              <select
                className="input"
                value={category}
                onChange={(event) => {
                  const selected = TEMPORARY_POST_CATEGORIES.find(
                    (item) => item === event.target.value,
                  );
                  if (selected) setCategory(selected);
                }}
              >
                {TEMPORARY_POST_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {CATEGORY_LABELS[item]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-2">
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
                placeholder="Give your post a clear title"
                required
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink-2">
                Details
              </span>
              <textarea
                className="input min-h-[112px] leading-6"
                value={body}
                maxLength={10000}
                onChange={(event) => {
                  setBody(event.target.value);
                  setFormError(null);
                }}
                placeholder={
                  category === "project_mates"
                    ? "Describe your project and the teammates you need. Do not include an email, phone number, link, or contact handle."
                    : "Add useful details for other students."
                }
                required
              />
            </label>
            {category === "project_mates" && (
              <p className="text-[11px] leading-5 text-muted">
                Your verified IUB account identifies you. Project-mate posts
                and comments must not include any email address, phone number,
                link, or contact handle.
              </p>
            )}
            {formError && <ErrorNote message={formError} />}
            {notice && (
              <p role="status" className="text-xs text-success">
                {notice}
              </p>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="btn btn-primary"
            >
              <Send className="h-4 w-4" />
              {submitting ? "Submitting..." : "Submit post"}
            </button>
          </form>
        )}
      </section>

      <section className="space-y-3" aria-label="Published temporary posts">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">Published posts</h2>
          <button
            type="button"
            onClick={() => void loadPosts()}
            disabled={loading}
            className="btn btn-secondary h-8 px-2.5 text-xs"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
        {loadError && <ErrorNote message={loadError} onRetry={() => void loadPosts()} />}
        {loading && posts.length === 0 ? (
          <LoadingRow label="Loading posts..." />
        ) : posts.length === 0 ? (
          <p className="card-soft px-4 py-5 text-xs leading-5 text-muted">
            No published temporary posts yet. Submit one for moderator review.
          </p>
        ) : (
          <div className="space-y-3">
            {posts.map((post) => (
              <TemporaryPostCard
                key={post.id}
                post={post}
                readOnly={readOnly}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
