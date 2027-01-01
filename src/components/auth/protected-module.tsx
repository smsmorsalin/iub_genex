"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { isStaffAccount } from "@/lib/auth/permissions";

function StateCard({
  icon,
  title,
  children,
  danger = false,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <section
      className="card animate-in mx-auto max-w-xl p-6 sm:p-8"
      role={danger ? "alert" : undefined}
    >
      <div className="flex items-start gap-3">
        <span
          className={
            danger
              ? "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-danger"
              : "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand"
          }
        >
          {icon}
        </span>
        <div className="min-w-0">
          <h2
            className={
              danger
                ? "text-lg font-semibold tracking-tight text-danger"
                : "text-lg font-semibold tracking-tight text-ink"
            }
          >
            {title}
          </h2>
          <div className="mt-2 space-y-3 text-sm leading-6 text-muted">
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

export function ProtectedModule({
  children,
  title = "Community access",
  localFallback,
  scope = "community",
}: {
  children: ReactNode;
  title?: string;
  localFallback?: ReactNode;
  scope?: "community" | "operations";
}) {
  const { status, error, signOut, refreshAccess, busy, access } = useAuth();
  const pathname = usePathname();
  const isOperations = scope === "operations";

  if (status === "disabled") {
    return (
      <div className="space-y-5">
        <StateCard
          icon={<AlertTriangle className="h-5 w-5" />}
          title="Backend server is down"
          danger
        >
          <p>
            Community sign-in and modules are temporarily unavailable. Your
            local academic tools still work normally.
          </p>
        </StateCard>
        {localFallback}
      </div>
    );
  }

  if (status === "loading") {
    return (
      <StateCard
        icon={<Loader2 className="h-5 w-5 animate-spin" />}
        title={isOperations ? "Checking your account" : "Checking your account"}
      >
        <p>
          {isOperations
            ? "Verifying your session and access..."
            : "Verifying your session and community access..."}
        </p>
      </StateCard>
    );
  }

  if (status === "error") {
    return (
      <StateCard
        icon={<AlertTriangle className="h-5 w-5" />}
        title="Backend server is down"
        danger
      >
        <p>
          We could not verify your community session right now. Please try
          again shortly. Your local academic tools still work normally.
        </p>
        {error && <p className="text-xs">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void refreshAccess()}
            className="btn btn-secondary"
          >
            <RefreshCw className="h-4 w-4" /> Try again
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={busy}
            className="btn btn-ghost"
          >
            Sign out
          </button>
        </div>
      </StateCard>
    );
  }

  if (status === "unauthorized") {
    return (
      <StateCard
        icon={<UserRound className="h-5 w-5" />}
        title="You do not have access"
      >
        <p>
          {isOperations
            ? "This area is limited to authorized platform owners and permitted moderators. We do not show whether a specific account is allowed."
            : (
              <>
                Community modules are limited to verified{" "}
                <span className="font-medium text-ink-2">@iub.edu.bd</span>{" "}
                Google accounts and authorized staff accounts. We do not show
                whether a specific account is allowed.
              </>
            )}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={busy}
            className="btn btn-secondary"
          >
            Sign out
          </button>
        </div>
      </StateCard>
    );
  }

  if (
    status === "authenticated" &&
    !isOperations &&
    access &&
    !access.is_iub_user &&
    !isStaffAccount(access)
  ) {
    return (
      <div className="space-y-5">
        <StateCard
          icon={<UserRound className="h-5 w-5" />}
          title="Community access requires a verified IUB account"
        >
          <p>
            This account cannot open community modules. Ordinary members need
            a verified{" "}
            <span className="font-medium text-ink-2">@iub.edu.bd</span> Google
            account; authorized staff accounts can open these pages in
            read-only mode.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void signOut()}
              disabled={busy}
              className="btn btn-secondary"
            >
              Sign out
            </button>
          </div>
        </StateCard>
        {localFallback}
      </div>
    );
  }

  if (status === "signed_out") {
    return (
      <StateCard
        icon={<ShieldCheck className="h-5 w-5" />}
        title={title}
      >
        <p>
          {isOperations
            ? "Sign in with an authorized Google account to continue. This is IUB Genex's own login, not IRAS, and it never asks for your IRAS password."
            : "Sign in with your verified IUB Google account to browse and contribute to community modules (staff accounts are view-only). This is IUB Genex's own login, not IRAS, and it never asks for your IRAS password."}
        </p>
        <GoogleSignInButton nextPath={pathname || "/"} />
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
      </StateCard>
    );
  }

  return <>{children}</>;
}
