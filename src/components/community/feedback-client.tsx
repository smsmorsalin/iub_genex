"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ProtectedModule } from "@/components/auth/protected-module";
import { BackendFeedbackForm } from "@/components/community/backend-feedback-form";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";
import {
  CATEGORY_BADGE,
  FEEDBACK_CATEGORIES,
  FEEDBACK_LIMITS,
  FEEDBACK_PAGES,
  FEEDBACK_ROLES,
  STATUS_BADGE,
  STATUS_LABELS,
  removeFeedbackEntry,
  validateFeedback,
  type FeedbackCategory,
  type FeedbackEntry,
  type FeedbackErrors,
  type FeedbackPage,
  type FeedbackRole,
} from "@/lib/feedback";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

const STAR_VALUES = [1, 2, 3, 4, 5];

function formatDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

function LegacyFeedbackList({
  entries,
  onDelete,
}: {
  entries: FeedbackEntry[];
  onDelete: (id: string) => void;
}) {
  const sortedEntries = [...entries].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  return (
    <section className="card animate-in p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Saved in this browser</p>
          <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
            Local feedback history
          </h2>
        </div>
        <span className="badge">{entries.length}</span>
      </div>

      {sortedEntries.length === 0 ? (
        <p className="card-soft mt-4 px-4 py-5 text-xs leading-5 text-muted">
          Nothing saved locally yet. Entries submitted before accounts were
          added remain visible here only in this browser.
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {sortedEntries.map((entry) => (
            <li key={entry.id} className="card-soft p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    "badge px-2 py-0.5",
                    CATEGORY_BADGE[entry.category],
                  )}
                >
                  {entry.category}
                </span>
                <span
                  className={cn(
                    "badge px-2 py-0.5",
                    STATUS_BADGE[entry.status],
                  )}
                >
                  {STATUS_LABELS[entry.status]}
                </span>
                <span className="ml-auto text-[10px] text-muted">
                  {formatDate(entry.createdAt)}
                </span>
              </div>
              <p className="mt-2 line-clamp-3 text-xs leading-5 text-ink-2">
                {entry.message}
              </p>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-[10px] text-muted">
                  {entry.name || "Anonymous"} · {entry.role} · {entry.page}
                  {entry.rating ? ` · ${entry.rating}/5` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => onDelete(entry.id)}
                  aria-label="Delete this local feedback from this device"
                  className="btn btn-ghost h-7 w-7 shrink-0 p-0 text-muted hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LocalFeedbackForm({
  onSaved,
}: {
  onSaved: (entry: FeedbackEntry) => void;
}) {
  const [name, setName] = useState("");
  const [role, setRole] = useState<FeedbackRole>("Student");
  const [category, setCategory] =
    useState<FeedbackCategory>("General feedback");
  const [pageName, setPageName] = useState<FeedbackPage>("Whole app");
  const [rating, setRating] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<FeedbackErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const messageLength = message.trim().length;

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = validateFeedback({
      name,
      role,
      category,
      rating,
      page: pageName,
      message,
    });
    if (!result.ok) {
      setErrors(result.errors);
      setSubmitted(false);
      return;
    }
    onSaved({
      id: `feedback-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      status: "new",
      ...result.value,
    });
    setMessage("");
    setRating(null);
    setErrors({});
    setSubmitted(true);
  }

  function clearFieldError(field: keyof FeedbackErrors) {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  return (
    <form
      onSubmit={submit}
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
            Local fallback: saved in this browser only because the community
            backend is not configured on this deployment.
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
              Thanks — your feedback is saved locally.
            </p>
            <p className="mt-0.5">
              It stays in this browser until you delete it or clear local data.
            </p>
          </div>
        </div>
      )}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-ink-2">
            Your name or nickname{" "}
            <span className="font-normal text-muted">(optional)</span>
          </span>
          <input
            className="input"
            placeholder="e.g. Demo Student"
            maxLength={FEEDBACK_LIMITS.nameMax}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              clearFieldError("name");
            }}
            aria-invalid={Boolean(errors.name)}
          />
          {errors.name && (
            <span className="mt-1.5 block text-[11px] text-danger">
              {errors.name}
            </span>
          )}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-ink-2">
            Which page is this about?
          </span>
          <select
            className="input"
            value={pageName}
            onChange={(event) =>
              setPageName(event.target.value as FeedbackPage)
            }
          >
            {FEEDBACK_PAGES.map((page) => (
              <option key={page} value={page}>
                {page}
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
          {FEEDBACK_ROLES.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setRole(option);
                clearFieldError("role");
              }}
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

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-ink-2">
            Type of feedback
          </span>
          <select
            className="input"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value as FeedbackCategory);
              clearFieldError("category");
            }}
          >
            {FEEDBACK_CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <div>
          <p className="mb-1.5 text-xs font-medium text-ink-2">
            How is the app so far?{" "}
            <span className="font-normal text-muted">(optional)</span>
          </p>
          <div
            className="flex h-[42px] items-center gap-1"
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
          </div>
        </div>
      </div>

      <label className="mt-4 block">
        <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-2">
          <span>Your message</span>
          <span
            className={cn(
              "text-[10px] font-normal tabular-nums",
              messageLength > FEEDBACK_LIMITS.messageMax
                ? "text-danger"
                : "text-muted",
            )}
          >
            {messageLength}/{FEEDBACK_LIMITS.messageMax}
          </span>
        </span>
        <textarea
          className="input min-h-[132px] resize-y leading-6"
          placeholder="What did you like? What was confusing or broken? What should we build next?"
          maxLength={FEEDBACK_LIMITS.messageMax + 200}
          value={message}
          onChange={(event) => {
            setMessage(event.target.value);
            clearFieldError("message");
          }}
          aria-invalid={Boolean(errors.message)}
        />
        {errors.message && (
          <span role="alert" className="mt-1.5 block text-[11px] text-danger">
            {errors.message}
          </span>
        )}
      </label>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary">
          <Send className="h-4 w-4" /> Save feedback locally
        </button>
        <p className="text-[11px] leading-4 text-muted">
          Saved in this browser only — no account, no server sync.
        </p>
      </div>
    </form>
  );
}

export default function FeedbackClient() {
  const configured = isSupabaseConfigured;
  const [storedEntries, setEntries] = useStoredState<FeedbackEntry[]>(
    STORAGE_KEYS.feedback,
    [],
  );
  const entries = Array.isArray(storedEntries) ? storedEntries : [];

  function deleteEntry(id: string) {
    setEntries((current) =>
      removeFeedbackEntry(Array.isArray(current) ? current : [], id),
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Community"
        title="Feedback"
        description="Tell us what works, what broke, or what you want next. Every note helps shape IUB Genex."
        actions={
          <span className="badge badge-brand">
            <MessageSquarePlus className="h-3 w-3" /> Your voice matters
          </span>
        }
      />

      {configured ? (
        <ProtectedModule title="Sign in to send feedback">
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <BackendFeedbackForm />
            <div className="space-y-5">
              <section className="card animate-in p-5">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                    <ShieldCheck className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <p className="eyebrow">Good to know</p>
                    <h2 className="text-base font-semibold tracking-tight text-ink">
                      How feedback works
                    </h2>
                  </div>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {[
                    "Say what worked, what broke, and what you want next.",
                    "Feedback is sent to the Supabase community backend and visible only to authorized moderators and reviewers.",
                    "It is linked to your verified IUB account for abuse handling, but not shown publicly.",
                    "Never include passwords, tokens, or private student data. Bad words and abuse are not allowed.",
                  ].map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 text-xs leading-5 text-ink-2"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                      {point}
                    </li>
                  ))}
                </ul>
              </section>
              {entries.length > 0 && (
                <LegacyFeedbackList entries={entries} onDelete={deleteEntry} />
              )}
            </div>
          </div>
        </ProtectedModule>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <LocalFeedbackForm
            onSaved={(entry) =>
              setEntries((current) => [
                entry,
                ...(Array.isArray(current) ? current : []),
              ])
            }
          />
          <div className="space-y-5">
            <section className="card animate-in p-5">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                  <ShieldCheck className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <p className="eyebrow">Good to know</p>
                  <h2 className="text-base font-semibold tracking-tight text-ink">
                    Local fallback mode
                  </h2>
                </div>
              </div>
              <ul className="mt-4 space-y-2.5">
                {[
                  "Backend server is down, so feedback stays in this browser only.",
                  "Nothing leaves this device; use Settings to export or clear local data.",
                  "Never include passwords, tokens, or private student data.",
                  "Keep it respectful — bad words and abuse are not allowed.",
                ].map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2.5 text-xs leading-5 text-ink-2"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                    {point}
                  </li>
                ))}
              </ul>
            </section>
            <LegacyFeedbackList entries={entries} onDelete={deleteEntry} />
          </div>
        </div>
      )}

      <p className="mt-5 text-[11px] leading-5 text-muted">
        {configured
          ? "Submitted feedback is stored in the community backend. Legacy entries saved on this device stay visible only here and can be deleted or exported in Settings."
          : "Backend server is down, so this local fallback stores feedback only in this browser. No feedback leaves this device."}
      </p>
    </div>
  );
}
