"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Bot,
  Clock,
  MessageCircle,
  Pencil,
  Pin,
  Send,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { canSubmitCommunityContent } from "@/lib/auth/permissions";
import { cn } from "@/lib/cn";
import { captureError } from "@/lib/monitoring";
import {
  EmptyNote,
  ErrorNote,
  IDEA_STATUS_LABELS,
  LoadMoreButton,
  LoadingRow,
  StatusPill,
  formatCommunityDate,
  statusTone,
} from "@/components/community/community-ui";
import { ContentEditForm } from "@/components/community/content-edit";
import {
  deleteMyIdea,
  deleteMyIdeaComment,
  editMyIdea,
  editMyIdeaComment,
  listMyTemporaryPostComments,
  listMyTemporaryPosts,
  listPublicTemporaryPostComments,
  listPublicTemporaryPosts,
  purgeExpiredTemporaryPosts,
  submitTemporaryPost,
  submitTemporaryPostComment,
  TEMPORARY_POST_CATEGORIES,
  type MyIdea,
  type MyIdeaComment,
  type PublicIdea,
  type PublicIdeaComment,
} from "@/lib/services/ideas";
import {
  firstIssue,
  temporaryPostCommentSchema,
  temporaryPostSchema,
} from "@/lib/validation/community";
import { friendlyError } from "@/lib/supabase/errors";
import { ReportButton } from "./report-button";

const PAGE_SIZE = 20;

const CATEGORY_LABELS: Record<
  (typeof TEMPORARY_POST_CATEGORIES)[number],
  string
> = {
  project_mates: "Find project mates",
  faculty_review: "Faculty review discussion",
  course_suggestion: "Course suggestion",
};

function categoryLabel(category: string): string {
  return (
    CATEGORY_LABELS[category as keyof typeof CATEGORY_LABELS] ?? category
  );
}

function temporaryPostEditIssue(category: string) {
  return (values: { title: string; body: string }): string | null => {
    const parsed = temporaryPostSchema.safeParse({
      title: values.title,
      body: values.body,
      category,
    });
    return parsed.success ? null : firstIssue(parsed.error);
  };
}

function temporaryCommentEditIssue(values: { body: string }): string | null {
  const parsed = temporaryPostCommentSchema.safeParse({ body: values.body });
  return parsed.success ? null : firstIssue(parsed.error);
}

function TemporaryPostCard({
  post,
  readOnly,
  onPostEdited,
  onPostDeleted,
}: {
  post: PublicIdea;
  readOnly: boolean;
  onPostEdited: (postId: string, message: string) => void;
  onPostDeleted: (postId: string) => void;
}) {
  const [comments, setComments] = useState<PublicIdeaComment[]>([]);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentBody, setCommentBody] = useState("");
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [commentNotice, setCommentNotice] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState(false);
  const [postDeleteBusy, setPostDeleteBusy] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [commentDeleteBusyId, setCommentDeleteBusyId] = useState<string | null>(
    null,
  );

  async function loadComments() {
    setCommentsLoading(true);
    setCommentsError(null);
    try {
      setComments(
        await listPublicTemporaryPostComments(post.id, 0, 50),
      );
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
    const parsed = temporaryPostCommentSchema.safeParse({ body: commentBody });
    if (!parsed.success) {
      setCommentError(firstIssue(parsed.error));
      return;
    }
    setCommentBusy(true);
    setCommentError(null);
    setCommentNotice(null);
    try {
      await submitTemporaryPostComment(post.id, parsed.data.body);
      setCommentBody("");
      setCommentNotice(
        "Comment submitted. IUB-Genex AI screening publishes clear comments immediately; flagged comments go to moderator review. AI can make mistakes.",
      );
      await loadComments();
    } catch (caught) {
      captureError(caught);
      setCommentError(friendlyError(caught));
    } finally {
      setCommentBusy(false);
    }
  }

  async function handleEditComment(commentId: string, body: string) {
    const result = await editMyIdeaComment(commentId, body);
    setEditingCommentId(null);
    setCommentError(null);
    setCommentNotice(
      result.flagged
        ? "Your edited comment was flagged by IUB-Genex AI and sent to moderator review. It is hidden until a moderator approves it."
        : "Comment updated and checked by IUB-Genex AI. AI can make mistakes.",
    );
    await loadComments();
  }

  async function handleDeleteComment(commentId: string) {
    if (commentDeleteBusyId || readOnly) return;
    if (!window.confirm("Delete your comment? This cannot be undone.")) return;
    setCommentDeleteBusyId(commentId);
    setCommentError(null);
    setCommentNotice(null);
    try {
      await deleteMyIdeaComment(commentId);
      setComments((current) => current.filter((row) => row.id !== commentId));
      setCommentNotice("Comment deleted.");
    } catch (caught) {
      captureError(caught);
      setCommentError(friendlyError(caught));
    } finally {
      setCommentDeleteBusyId(null);
    }
  }

  async function handleDeletePost() {
    if (!post.is_own || postDeleteBusy || readOnly) return;
    if (
      !window.confirm(
        "Delete your temporary post and all of its comments? This cannot be undone.",
      )
    ) {
      return;
    }
    setPostDeleteBusy(true);
    setPostError(null);
    try {
      await deleteMyIdea(post.id);
      onPostDeleted(post.id);
    } catch (caught) {
      captureError(caught);
      setPostError(friendlyError(caught));
    } finally {
      setPostDeleteBusy(false);
    }
  }

  return (
    <article className="card space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="badge">{categoryLabel(post.category)}</span>
        <StatusPill
          label={IDEA_STATUS_LABELS[post.status] ?? post.status}
          tone={statusTone(post.status)}
        />
        <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted">
          <Clock className="h-3 w-3" />
          Expires {formatCommunityDate(post.expires_at)} · 7-day limit
        </span>
      </div>
      {editingPost ? (
        <ContentEditForm
          initialTitle={post.title}
          initialBody={post.body}
          showTitle
          titleLabel="Title"
          bodyLabel="Details"
          bodyMinHeightClass="min-h-[112px]"
          validate={temporaryPostEditIssue(post.category)}
          onCancel={() => setEditingPost(false)}
          onSave={async (values) => {
            const result = await editMyIdea(
              post.id,
              values.title,
              values.body,
            );
            setEditingPost(false);
            onPostEdited(
              post.id,
              result.flagged
                ? "Your edited temporary post was flagged by IUB-Genex AI and sent to moderator review. It is hidden until a moderator approves it."
                : "Temporary post updated and checked by IUB-Genex AI. AI can make mistakes.",
            );
          }}
        />
      ) : (
        <>
          <div>
            <h2 className="font-semibold text-ink">{post.title}</h2>
            <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink-2">
              {post.body}
            </p>
            <p className="mt-2 text-[11px] text-muted">
              {post.author_display_name} ·{" "}
              {formatCommunityDate(post.created_at)}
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
            {post.is_own && !readOnly && (
              <>
                <button
                  type="button"
                  onClick={() => setEditingPost(true)}
                  className="btn btn-ghost h-8 px-2.5 text-xs"
                  aria-label="Edit your temporary post"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeletePost()}
                  disabled={postDeleteBusy}
                  className="btn btn-ghost h-8 px-2.5 text-xs text-danger"
                  aria-label="Delete your temporary post"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {postDeleteBusy ? "Deleting..." : "Delete"}
                </button>
              </>
            )}
            <ReportButton targetType="idea" targetId={post.id} />
          </div>
          {postError && (
            <p role="alert" className="text-xs text-danger">
              {postError}
            </p>
          )}
        </>
      )}

      {commentsOpen && (
        <section className="space-y-3 border-t border-line pt-3">
          {commentsLoading ? (
            <LoadingRow label="Loading comments..." />
          ) : commentsError ? (
            <ErrorNote
              message={commentsError}
              onRetry={() => void loadComments()}
            />
          ) : comments.length === 0 ? (
            <p className="text-xs text-muted">No published comments yet.</p>
          ) : (
            <ul className="space-y-2">
              {comments.map((comment) => (
                <li
                  key={comment.id}
                  className={cn(
                    "card-soft px-3 py-2",
                    comment.is_ai_reply && "border-brand/35 bg-brand-soft/35",
                  )}
                >
                  {comment.is_pinned && (
                    <span className="badge badge-brand mb-1.5">
                      {comment.is_ai_reply ? (
                        <Bot className="h-3 w-3" />
                      ) : (
                        <Pin className="h-3 w-3" />
                      )}{" "}
                      {comment.is_ai_reply ? "Pinned AI reply" : "Pinned"}
                    </span>
                  )}
                  {editingCommentId === comment.id ? (
                    <ContentEditForm
                      initialBody={comment.body}
                      showTitle={false}
                      bodyLabel="Edit comment"
                      bodyMinHeightClass="min-h-[72px]"
                      maxBodyLength={3000}
                      validate={temporaryCommentEditIssue}
                      onCancel={() => setEditingCommentId(null)}
                      onSave={(values) =>
                        handleEditComment(comment.id, values.body)
                      }
                    />
                  ) : (
                    <>
                      <p className="whitespace-pre-line text-xs leading-5 text-ink-2">
                        {comment.body}
                      </p>
                      <p className="mt-1 text-[10px] text-muted">
                        {comment.author_display_name} ·{" "}
                        {formatCommunityDate(comment.created_at)}
                        {comment.is_ai_reply ? " · AI can make mistakes" : ""}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {comment.is_own &&
                          !comment.is_ai_reply &&
                          !readOnly && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingCommentId(comment.id)
                                }
                                className="btn btn-ghost h-7 px-2 text-[11px]"
                                aria-label="Edit your comment"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDeleteComment(comment.id)
                                }
                                disabled={commentDeleteBusyId === comment.id}
                                className="btn btn-ghost h-7 px-2 text-[11px] text-danger"
                                aria-label="Delete your comment"
                              >
                                <Trash2 className="h-3 w-3" />
                                {commentDeleteBusyId === comment.id
                                  ? "Deleting..."
                                  : "Delete"}
                              </button>
                            </>
                          )}
                        {!comment.is_ai_reply && (
                          <ReportButton
                            targetType="comment"
                            targetId={comment.id}
                          />
                        )}
                      </div>
                    </>
                  )}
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
                  placeholder="Only an @iub.edu.bd email is allowed as contact info; no other emails, phone numbers, links, or handles."
                />
              </label>
              <p className="text-[10px] leading-4 text-muted">
                Comments are anonymous. IUB-Genex AI screens new and edited
                comments; AI can make mistakes and flagged content goes to
                moderator review.
              </p>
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

type Tab = "published" | "mine" | "my-comments";

export function FacultyPostsPage() {
  const { status, access } = useAuth();
  const readOnly =
    status === "authenticated" && !canSubmitCommunityContent(access);
  const [tab, setTab] = useState<Tab>("published");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [posts, setPosts] = useState<PublicIdea[]>([]);
  const [postsTotal, setPostsTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [myPosts, setMyPosts] = useState<MyIdea[]>([]);
  const [myPostsTotal, setMyPostsTotal] = useState(0);
  const [myPostsLoading, setMyPostsLoading] = useState(false);
  const [myPostsError, setMyPostsError] = useState<string | null>(null);
  const [editingMyPostId, setEditingMyPostId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [myComments, setMyComments] = useState<MyIdeaComment[]>([]);
  const [myCommentsTotal, setMyCommentsTotal] = useState(0);
  const [myCommentsLoading, setMyCommentsLoading] = useState(false);
  const [myCommentsError, setMyCommentsError] = useState<string | null>(null);
  const [editingMyCommentId, setEditingMyCommentId] = useState<string | null>(
    null,
  );

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] =
    useState<(typeof TEMPORARY_POST_CATEGORIES)[number]>("project_mates");
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadPosts = useCallback(async (offset: number) => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await listPublicTemporaryPosts(offset, PAGE_SIZE);
      setPosts((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setPostsTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setLoadError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMine = useCallback(async (offset: number) => {
    setMyPostsLoading(true);
    setMyPostsError(null);
    try {
      const result = await listMyTemporaryPosts(offset, PAGE_SIZE);
      setMyPosts((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setMyPostsTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setMyPostsError(friendlyError(caught));
    } finally {
      setMyPostsLoading(false);
    }
  }, []);

  const loadMyComments = useCallback(async (offset: number) => {
    setMyCommentsLoading(true);
    setMyCommentsError(null);
    try {
      const result = await listMyTemporaryPostComments(offset, PAGE_SIZE);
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
      void loadPosts(0);
      void purgeExpiredTemporaryPosts().catch((caught) => captureError(caught));
    });
    return () => {
      active = false;
    };
  }, [loadPosts]);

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly) {
      setFormError("Admins and moderators cannot submit community content");
      return;
    }
    const parsed = temporaryPostSchema.safeParse({ title, body, category });
    if (!parsed.success) {
      setFormError(firstIssue(parsed.error));
      return;
    }
    setSubmitting(true);
    setFormError(null);
    setNotice(null);
    try {
      await submitTemporaryPost(parsed.data);
      setTitle("");
      setBody("");
      setNotice(
        "Temporary post submitted anonymously. It stays live for 7 days and is then removed automatically. IUB-Genex AI screening publishes clear posts immediately; flagged posts go to moderator review. AI can make mistakes.",
      );
      setActionError(null);
      setActionNotice(null);
      if (tab === "mine") await loadMine(0);
      else setTab("mine");
      void loadPosts(0);
    } catch (caught) {
      captureError(caught);
      setFormError(friendlyError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  function handlePostEdited(_postId: string, message: string) {
    setActionError(null);
    setActionNotice(message);
    void loadPosts(0);
  }

  function handlePostDeleted(postId: string) {
    setActionError(null);
    setActionNotice("Your temporary post was deleted.");
    setPosts((current) => current.filter((row) => row.id !== postId));
    setPostsTotal((current) => Math.max(0, current - 1));
    setMyPosts((current) => current.filter((row) => row.id !== postId));
    setMyPostsTotal((current) => Math.max(0, current - 1));
    void loadPosts(0);
  }

  async function handleEditMyPost(
    postId: string,
    values: { title: string; body: string },
  ) {
    const result = await editMyIdea(postId, values.title, values.body);
    setEditingMyPostId(null);
    setActionError(null);
    setActionNotice(
      result.flagged
        ? "Your edited temporary post was flagged by IUB-Genex AI and sent to moderator review."
        : "Temporary post updated and checked by IUB-Genex AI. AI can make mistakes.",
    );
    await loadMine(0);
    void loadPosts(0);
  }

  async function handleDeleteMyPost(postId: string) {
    if (deletingId || readOnly) return;
    if (
      !window.confirm(
        "Delete your temporary post and all of its comments? This cannot be undone.",
      )
    ) {
      return;
    }
    setDeletingId(postId);
    setActionError(null);
    setActionNotice(null);
    try {
      await deleteMyIdea(postId);
      setMyPosts((current) => current.filter((row) => row.id !== postId));
      setMyPostsTotal((current) => Math.max(0, current - 1));
      setPosts((current) => current.filter((row) => row.id !== postId));
      setActionNotice("Your temporary post was deleted.");
      void loadPosts(0);
    } catch (caught) {
      captureError(caught);
      setActionError(friendlyError(caught));
    } finally {
      setDeletingId(null);
    }
  }

  async function handleEditMyComment(commentId: string, body: string) {
    const result = await editMyIdeaComment(commentId, body);
    setEditingMyCommentId(null);
    setActionError(null);
    setActionNotice(
      result.flagged
        ? "Your edited comment was flagged by IUB-Genex AI and sent to moderator review."
        : "Comment updated and checked by IUB-Genex AI. AI can make mistakes.",
    );
    await loadMyComments(0);
  }

  async function handleDeleteMyComment(commentId: string) {
    if (deletingId || readOnly) return;
    if (!window.confirm("Delete your comment? This cannot be undone.")) return;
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
      <section className="card space-y-4 p-4 sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-ink">
            Create a temporary post
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            Temporary posts are separate from Ideas and last only 7 days.
            Share a project-mate request, faculty review discussion, or course
            suggestion. Posts and comments require a verified @iub.edu.bd
            student account and are anonymous. IUB-Genex AI screens new and
            edited content automatically: clear content publishes immediately
            and flagged content goes to moderator review. AI can make mistakes.
          </p>
          <p className="mt-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-[11px] leading-5 text-ink-2">
            In Temporary Posts and comments, you may share only an
            <span className="font-semibold"> @iub.edu.bd email</span> as
            contact information. Other email addresses, phone numbers, links,
            and contact handles are not allowed in any category.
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
                    ? "Describe your project and the teammates you need. You may share an @iub.edu.bd email only; no other emails, phone numbers, links, or contact handles."
                    : "Add useful details for other students. You may share an @iub.edu.bd email only; no other emails, phone numbers, links, or contact handles."
                }
                required
              />
            </label>
            <p className="text-[11px] leading-5 text-muted">
              This post will be anonymous and will expire automatically 7 days
              after posting. IUB-Genex AI can make mistakes; flagged posts are
              reviewed by a human moderator.
            </p>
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
              {submitting ? "Submitting..." : "Submit temporary post"}
            </button>
          </form>
        )}
      </section>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Temporary posts views">
        {(
          [
            ["published", "Published temporary posts"],
            ["mine", "My temporary posts"],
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

      {actionError && <ErrorNote message={actionError} />}
      {actionNotice && (
        <p role="status" className="text-xs text-success">
          {actionNotice}
        </p>
      )}

      {tab === "published" && (
        <section className="space-y-3" role="tabpanel" aria-label="Published temporary posts">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink">
              Published temporary posts
            </h2>
            <button
              type="button"
              onClick={() => void loadPosts(0)}
              disabled={loading}
              className="btn btn-secondary h-8 px-2.5 text-xs"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
          <p className="text-[11px] leading-5 text-muted">
            Temporary posts are removed automatically after 7 days. They do not
            appear in Ideas.
          </p>
          {loadError && (
            <ErrorNote message={loadError} onRetry={() => void loadPosts(0)} />
          )}
          {loading && posts.length === 0 ? (
            <LoadingRow label="Loading posts..." />
          ) : posts.length === 0 ? (
            <EmptyNote>
              No published temporary posts yet. Clear posts publish
              immediately after IUB-Genex AI screening; flagged posts wait for
              moderator review.
            </EmptyNote>
          ) : (
            <div className="space-y-3">
              {posts.map((post) => (
                <TemporaryPostCard
                  key={post.id}
                  post={post}
                  readOnly={readOnly}
                  onPostEdited={handlePostEdited}
                  onPostDeleted={handlePostDeleted}
                />
              ))}
            </div>
          )}
          <LoadMoreButton
            loaded={posts.length}
            total={postsTotal}
            loading={loading}
            onMore={() => void loadPosts(posts.length)}
          />
        </section>
      )}

      {tab === "mine" && (
        <section className="space-y-3" role="tabpanel" aria-label="My temporary posts">
          {myPostsError && (
            <ErrorNote message={myPostsError} onRetry={() => void loadMine(0)} />
          )}
          {myPostsLoading && myPosts.length === 0 ? (
            <LoadingRow label="Loading your temporary posts..." />
          ) : myPosts.length === 0 ? (
            <EmptyNote>You have not submitted any temporary posts yet.</EmptyNote>
          ) : (
            <ul className="space-y-3">
              {myPosts.map((post) => (
                <li key={post.id} className="card p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill
                      label={IDEA_STATUS_LABELS[post.status] ?? post.status}
                      tone={statusTone(post.status)}
                    />
                    <span className="badge">{categoryLabel(post.category)}</span>
                    <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted">
                      <Clock className="h-3 w-3" />
                      Expires {formatCommunityDate(post.expires_at)} · 7-day limit
                    </span>
                  </div>
                  {editingMyPostId === post.id ? (
                    <ContentEditForm
                      initialTitle={post.title}
                      initialBody={post.body}
                      showTitle
                      titleLabel="Title"
                      bodyLabel="Details"
                      bodyMinHeightClass="min-h-[112px]"
                      validate={temporaryPostEditIssue(post.category)}
                      onCancel={() => setEditingMyPostId(null)}
                      onSave={(values) => handleEditMyPost(post.id, values)}
                    />
                  ) : (
                    <>
                      <h3 className="mt-2 text-base font-semibold tracking-tight text-ink">
                        {post.title}
                      </h3>
                      <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink-2">
                        {post.body}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] text-muted">
                          Submitted {formatCommunityDate(post.created_at)}
                          {post.published_at
                            ? ` · Published ${formatCommunityDate(post.published_at)}`
                            : ""}
                        </p>
                        {!readOnly && (
                          <div className="flex flex-wrap items-center gap-1">
                            {post.status !== "rejected" &&
                              post.status !== "archived" && (
                                <button
                                  type="button"
                                  onClick={() => setEditingMyPostId(post.id)}
                                  className="btn btn-ghost h-7 px-2 text-[11px]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Edit
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteMyPost(post.id)}
                              disabled={deletingId === post.id}
                              className="btn btn-ghost h-7 px-2 text-[11px] text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {deletingId === post.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="mt-1 text-[10px] leading-4 text-muted">
                        Edits are checked by IUB-Genex AI. AI can make mistakes;
                        flagged edits go to moderator review. Temporary posts
                        expire 7 days after the original posting time.
                      </p>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          <LoadMoreButton
            loaded={myPosts.length}
            total={myPostsTotal}
            loading={myPostsLoading}
            onMore={() => void loadMine(myPosts.length)}
          />
        </section>
      )}

      {tab === "my-comments" && (
        <section className="space-y-3" role="tabpanel" aria-label="My temporary post comments">
          {myCommentsError && (
            <ErrorNote
              message={myCommentsError}
              onRetry={() => void loadMyComments(0)}
            />
          )}
          {myCommentsLoading && myComments.length === 0 ? (
            <LoadingRow label="Loading your comments..." />
          ) : myComments.length === 0 ? (
            <EmptyNote>
              You have not posted any temporary post comments yet.
            </EmptyNote>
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
                  {editingMyCommentId === comment.id ? (
                    <ContentEditForm
                      initialBody={comment.body}
                      showTitle={false}
                      bodyLabel="Edit comment"
                      bodyMinHeightClass="min-h-[72px]"
                      maxBodyLength={3000}
                      validate={temporaryCommentEditIssue}
                      onCancel={() => setEditingMyCommentId(null)}
                      onSave={(values) =>
                        handleEditMyComment(comment.id, values.body)
                      }
                    />
                  ) : (
                    <>
                      <p className="mt-2 whitespace-pre-line text-xs leading-5 text-ink-2">
                        {comment.body}
                      </p>
                      {!readOnly && (
                        <div className="mt-2 flex flex-wrap justify-end gap-1">
                          {comment.status !== "hidden" && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingMyCommentId(comment.id)
                              }
                              className="btn btn-ghost h-7 px-2 text-[11px]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void handleDeleteMyComment(comment.id)
                            }
                            disabled={deletingId === comment.id}
                            className="btn btn-ghost h-7 px-2 text-[11px] text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {deletingId === comment.id
                              ? "Deleting..."
                              : "Delete"}
                          </button>
                        </div>
                      )}
                    </>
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
