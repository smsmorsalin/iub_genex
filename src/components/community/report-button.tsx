"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Flag } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { canSubmitCommunityContent } from "@/lib/auth/permissions";
import { friendlyError } from "@/lib/supabase/errors";
import { submitReport, type ReportTargetType } from "@/lib/services/reports";
import { reportSchema, firstIssue } from "@/lib/validation/community";
import { captureError } from "@/lib/monitoring";

export function ReportButton({
  targetType,
  targetId,
  label = "Report",
}: {
  targetType: ReportTargetType;
  targetId: string;
  label?: string;
}) {
  const { status, access } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (status === "authenticated" && !canSubmitCommunityContent(access)) {
      setError("Admins and moderators cannot submit community content");
      return;
    }
    const parsed = reportSchema.safeParse({
      targetType,
      targetId,
      reason,
    });
    if (!parsed.success) {
      setError(firstIssue(parsed.error));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await submitReport(parsed.data);
      setDone(true);
      setOpen(false);
      setReason("");
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  if (status === "authenticated" && !canSubmitCommunityContent(access)) {
    return null;
  }

  if (done) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-success">
        <CheckCircle2 className="h-3.5 w-3.5" /> Report sent
      </span>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-ghost h-7 px-2 text-[11px] text-muted hover:text-danger"
      >
        <Flag className="h-3.5 w-3.5" /> {label}
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-2 w-full space-y-2">
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-ink-2">
          What is wrong with this content?
        </span>
        <textarea
          className="input min-h-[64px] text-xs"
          value={reason}
          maxLength={1000}
          onChange={(event) => {
            setReason(event.target.value);
            setError(null);
          }}
          placeholder="Describe the issue (5-1000 characters)"
          required
        />
      </label>
      {error && (
        <p role="alert" className="text-[11px] text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="btn btn-secondary h-8 px-2.5 text-[11px]"
        >
          {busy ? "Sending..." : "Submit report"}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          className="btn btn-ghost h-8 px-2.5 text-[11px]"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
