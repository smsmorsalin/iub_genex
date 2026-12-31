"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";

export function formatCommunityDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

export function LoadingRow({ label = "Loading..." }: { label?: string }) {
  return (
    <p className="flex items-center gap-2 py-3 text-xs text-muted">
      <Loader2 className="h-3.5 w-3.5 animate-spin" /> {label}
    </p>
  );
}

export function ErrorNote({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3.5 py-2.5 text-xs text-ink-2"
    >
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="btn btn-secondary h-7 px-2 text-[11px]"
        >
          <RefreshCw className="h-3 w-3" /> Retry
        </button>
      )}
    </div>
  );
}

export function BackendDownNotice({ onRetry }: { onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-3.5 py-3 text-xs font-medium text-danger"
    >
      <AlertTriangle className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">Backend server is down</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="btn btn-secondary h-7 px-2 text-[11px]"
        >
          <RefreshCw className="h-3 w-3" /> Retry
        </button>
      )}
    </div>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="card-soft px-4 py-5 text-xs leading-5 text-muted">
      {children}
    </p>
  );
}

export function LoadMoreButton({
  loaded,
  total,
  loading,
  onMore,
}: {
  loaded: number;
  total: number;
  loading: boolean;
  onMore: () => void;
}) {
  if (loaded >= total || total === 0) return null;
  return (
    <button
      type="button"
      onClick={onMore}
      disabled={loading}
      className="btn btn-secondary h-9 px-3 text-xs"
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : null}
      Load more ({loaded}/{total})
    </button>
  );
}

export const IDEA_STATUS_LABELS: Record<string, string> = {
  pending: "Pending review",
  under_review: "Under review",
  accepted: "Accepted",
  in_progress: "In progress",
  implemented: "Implemented",
  rejected: "Not accepted",
  archived: "Archived",
};

export const REVIEW_STATUS_LABELS: Record<string, string> = {
  pending: "Pending review",
  published: "Published",
  rejected: "Rejected",
  hidden: "Hidden",
};

export const FEEDBACK_STATUS_LABELS: Record<string, string> = {
  new: "New",
  assigned: "Assigned",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
};

export const REPORT_STATUS_LABELS: Record<string, string> = {
  open: "Open",
  assigned: "Assigned",
  resolved: "Resolved",
  dismissed: "Dismissed",
};

export function StatusPill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "brand" | "success" | "warning" | "danger";
}) {
  const cls =
    tone === "brand"
      ? "badge badge-brand"
      : tone === "success"
        ? "badge badge-success"
        : tone === "warning"
          ? "badge badge-warning"
          : tone === "danger"
            ? "badge badge-danger"
            : "badge";
  return <span className={cls}>{label}</span>;
}

export function statusTone(
  status: string,
): "neutral" | "brand" | "success" | "warning" | "danger" {
  if (
    ["accepted", "in_progress", "published", "implemented", "resolved"].includes(
      status,
    )
  ) {
    return "success";
  }
  if (["pending", "under_review", "new", "open", "assigned"].includes(status)) {
    return "warning";
  }
  if (["rejected", "hidden", "archived", "dismissed"].includes(status)) {
    return "danger";
  }
  return "neutral";
}
