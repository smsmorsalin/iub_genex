"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import {
  consumeAuthNextPath,
  exchangeCodeForSession,
} from "@/lib/supabase/auth";
import { friendlyError } from "@/lib/supabase/errors";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [state, setState] = useState<"working" | "error">("working");
  const [message, setMessage] = useState("Completing sign-in...");
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    async function complete() {
      if (!isSupabaseConfigured) {
        setState("error");
        setMessage("Backend server is down.");
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const oauthError = params.get("error_description") || params.get("error");
      if (oauthError) {
        setState("error");
        setMessage(
          "Google sign-in did not complete. Please return and try again.",
        );
        return;
      }
      const code = params.get("code");
      if (!code) {
        setState("error");
        setMessage("Missing sign-in code. Please start sign-in again.");
        return;
      }
      try {
        await exchangeCodeForSession(code);
        const next = consumeAuthNextPath();
        // Remove OAuth query parameters before navigating.
        window.history.replaceState(null, "", "/auth/callback");
        router.replace(next);
      } catch (caught) {
        setState("error");
        setMessage(friendlyError(caught));
      }
    }

    void complete();
  }, [router]);

  return (
    <div>
      <PageHeader
        eyebrow="Account"
        title="Sign in"
        description="Completing your IUB Genex community sign-in."
      />
      <section className="card mx-auto max-w-xl p-6 sm:p-8">
        {state === "working" ? (
          <div className="flex items-center gap-3 text-sm text-muted">
            <Loader2 className="h-5 w-5 animate-spin text-brand" />
            <span>{message}</span>
          </div>
        ) : (
          <div className="flex items-start gap-3">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
            <div>
              <p className="text-sm font-semibold text-ink">
                Sign-in could not be completed
              </p>
              <p className="mt-1 text-sm leading-6 text-muted">{message}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/" className="btn btn-secondary">
                  <ShieldCheck className="h-4 w-4" /> Back to dashboard
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
