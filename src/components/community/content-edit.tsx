"use client";

import { useState, type FormEvent } from "react";
import { Save, X } from "lucide-react";
import { captureError } from "@/lib/monitoring";
import { friendlyError } from "@/lib/supabase/errors";

export type EditContentValues = {
  title: string;
  body: string;
};

export function ContentEditForm({
  initialTitle = "",
  initialBody,
  showTitle = false,
  titleLabel = "Title",
  bodyLabel = "Details",
  bodyMinHeightClass = "min-h-[96px]",
  maxTitleLength = 160,
  maxBodyLength = 10000,
  bodyPlaceholder,
  validate,
  onSave,
  onCancel,
  saveLabel = "Save changes",
}: {
  initialTitle?: string;
  initialBody: string;
  showTitle?: boolean;
  titleLabel?: string;
  bodyLabel?: string;
  bodyMinHeightClass?: string;
  maxTitleLength?: number;
  maxBodyLength?: number;
  bodyPlaceholder?: string;
  validate: (values: EditContentValues) => string | null;
  onSave: (values: EditContentValues) => Promise<void>;
  onCancel: () => void;
  saveLabel?: string;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = { title: title.trim(), body: body.trim() };
    const issue = validate(values);
    if (issue) {
      setError(issue);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave(values);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-3 space-y-2 rounded-xl border border-line bg-surface-2/60 p-3"
    >
      {showTitle && (
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-ink-2">
            {titleLabel}
          </span>
          <input
            className="input h-9 text-xs"
            value={title}
            maxLength={maxTitleLength}
            onChange={(event) => {
              setTitle(event.target.value);
              setError(null);
            }}
            required
          />
        </label>
      )}
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-ink-2">
          {bodyLabel}
        </span>
        <textarea
          className={`input ${bodyMinHeightClass} text-xs leading-5`}
          value={body}
          maxLength={maxBodyLength}
          onChange={(event) => {
            setBody(event.target.value);
            setError(null);
          }}
          placeholder={bodyPlaceholder}
          required
        />
      </label>
      {error && (
        <p role="alert" className="text-[11px] text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={busy}
          className="btn btn-primary h-8 px-2.5 text-[11px]"
        >
          <Save className="h-3.5 w-3.5" />
          {busy ? "Saving..." : saveLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="btn btn-ghost h-8 px-2.5 text-[11px]"
        >
          <X className="h-3.5 w-3.5" />
          Cancel
        </button>
      </div>
    </form>
  );
}
