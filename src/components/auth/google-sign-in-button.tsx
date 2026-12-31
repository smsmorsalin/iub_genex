"use client";

import { LogIn } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";

export function GoogleSignInButton({
  nextPath = "/",
  label = "Continue with Google",
}: {
  nextPath?: string;
  label?: string;
}) {
  const { signIn, busy, configured } = useAuth();
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void signIn(nextPath)}
        disabled={busy || !configured}
        className="btn btn-primary"
      >
        <LogIn className="h-4 w-4" />
        {busy ? "Opening Google..." : label}
      </button>
      <p className="text-[11px] leading-4 text-muted">
        Only verified{" "}
        <span className="font-medium text-ink-2">@iub.edu.bd</span> Google
        accounts can access community modules. Your academic records stay in
        this browser.
      </p>
    </div>
  );
}
