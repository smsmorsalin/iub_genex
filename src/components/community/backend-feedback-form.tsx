"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  MessageSquarePlus,
  Send,
  Star,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { canSubmitCommunityContent } from "@/lib/auth/permissions";
import { cn } from "@/lib/cn";
import { captureError } from "@/lib/monitoring";
import { friendlyError } from "@/lib/supabase/errors";
import { submitCommunityFeedback } from "@/lib/services/feedback";
import {
  COMMUNITY_FEEDBACK_CATEGORIES,
  COMMUNITY_FEEDBACK_PAGES,
  COMMUNITY_FEEDBACK_ROLES,
  feedbackSchema,
  firstIssue,
} from "@/lib/validation/community";

const STAR_VALUES = [1, 2, 3, 4, 5];

export function BackendFeedbackForm() {
  const { status, access } = useAuth();
  const readOnly =
    status === "authenticated" && !canSubmitCommunityContent(access);
  const [category, setCategory] = useState<string>(
    COMMUNITY_FEEDBACK_CATEGORIES[0],
  );
  const [pageName, setPageName] = useState<string>(COMMUNITY_FEEDBACK_PAGES[0]);
  const [role, setRole] = useState<string>(COMMUNITY_FEEDBACK_ROLES[0]);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (readOnly) {
      setError("Admins and moderators cannot submit community content");
      setSubmitted(false);
      return;
    }
    const parsed = feedbackSchema.safeParse({
      category,
      subject,
      message,
      page: pageName,
      role,
      rating: rating === null ? "" : rating,
    });
    if (!parsed.success) {
      setError(firstIssue(parsed.error));
      setSubmitted(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await submitCommunityFeedback(parsed.data);
      setSubject("");
      setMessage("");
      setRating(null);
      setSubmitted(true);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (readOnly) {
    return (
      <section className="card animate-in p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
            <MessageSquarePlus className="h-[18px] w-[18px]" />
          </span>
          <div>
            <p className="eyebrow">Read-only staff view</p>
            <h2 className="text-base font-semibold tracking-tight text-ink">
              Feedback submissions are disabled for staff
            </h2>
          </div>
        </div>
        <p className="mt-3 text-[11px] leading-5 text-muted">
          Admin and moderator accounts can review feedback in the moderation
          portal, but cannot submit community feedback from this page.
        </p>
      </section>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="card animate-in p-5 sm:p-6"
      aria-label="Send feedback about IUB Genex"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
          <MessageSquarePlus className="h-[18px] w-[18px]" />
        </span>
        <div>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Share your feedback
          </h2>
          <p className="text-xs text-muted">
            Sent to the moderation team and linked to your IUB account.
          </p>
        </div>
      </div>

      {submitted && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--success)_28%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-3.5 py-3"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
          <div className="text-xs leading-5 text-ink-2">
            <p className="font-semibold text-ink">
              Thanks — your feedback was sent.
            </p>
            <p className="mt-0.5">
              It is visible to authorized moderators and reviewers only.
            </p>
          </div>
        </div>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-ink-2">
            Which page is this about?
          </span>
          <select
            className="input"
            value={pageName}
            onChange={(event) => setPageName(event.target.value)}
          >
            {COMMUNITY_FEEDBACK_PAGES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-ink-2">
            Type of feedback
          </span>
          <select
            className="input"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {COMMUNITY_FEEDBACK_CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="mt-4">
        <legend className="mb-1.5 block text-xs font-medium text-ink-2">
          I am a
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {COMMUNITY_FEEDBACK_ROLES.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setRole(option)}
              aria-pressed={role === option}
              className={cn(
                "rounded-xl border px-3 py-2 text-sm font-medium transition",
                role === option
                  ? "border-brand bg-brand-soft text-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {option}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="mt-4 block">
        <span className="mb-1.5 block text-xs font-medium text-ink-2">
          Subject
        </span>
        <input
          className="input"
          value={subject}
          maxLength={160}
          onChange={(event) => {
            setSubject(event.target.value);
            setError(null);
          }}
          placeholder="Short summary (3-160 characters)"
        />
      </label>

      <div className="mt-4">
        <p className="mb-1.5 text-xs font-medium text-ink-2">
          How is the app so far?{" "}
          <span className="font-normal text-muted">(optional)</span>
        </p>
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Rate the app from 1 to 5 stars"
        >
          {STAR_VALUES.map((star) => {
            const active = rating !== null && star <= rating;
            return (
              <button
                key={star}
                type="button"
                onClick={() =>
                  setRating((current) => (current === star ? null : star))
                }
                aria-label={`${star} star${star === 1 ? "" : "s"}`}
                aria-pressed={rating === star}
                className={cn(
                  "focus-ring grid h-9 w-9 place-items-center rounded-lg border transition",
                  active
                    ? "border-[color-mix(in_srgb,var(--warning)_35%,transparent)] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-warning"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                <Star className={cn("h-4 w-4", active && "fill-current")} />
              </button>
            );
          })}
          {rating !== null && (
            <span className="ml-1 text-[11px] text-muted">{rating}/5</span>
          )}
        </div>
      </div>

      <label className="mt-4 block">
        <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-2">
          <span>Your message</span>
          <span className="text-[10px] font-normal tabular-nums text-muted">
            {message.trim().length}/1000
          </span>
        </span>
        <textarea
          className="input min-h-[132px] resize-y leading-6"
          value={message}
          maxLength={1000}
          onChange={(event) => {
            setMessage(event.target.value);
            setError(null);
          }}
          placeholder="What did you like? What was confusing or broken? What should we build next?"
        />
      </label>

      {error && (
        <p role="alert" className="mt-3 text-xs text-danger">
          {error}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="btn btn-primary">
          <Send className="h-4 w-4" />
          {busy ? "Sending..." : "Send feedback"}
        </button>
        <p className="text-[11px] leading-4 text-muted">
          Stored in the community backend; never include passwords, tokens, or
          private student data.
        </p>
      </div>
    </form>
  );
}
