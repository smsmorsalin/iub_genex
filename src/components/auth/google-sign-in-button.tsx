"use client";

import { useState, type FormEvent } from "react";
import { KeyRound, LogIn } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { ErrorNote } from "@/components/community/community-ui";
import { getSupabase, isLocalSupabase } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/supabase/errors";

const LOCAL_TEST_ACCOUNTS = [
  { email: "test-admin@example.com", label: "Local test admin" },
  { email: "test-moderator@example.com", label: "Local test moderator" },
  { email: "test-student@iub.edu.bd", label: "Local test student" },
] as const;

export function GoogleSignInButton({
  nextPath = "/",
  label = "Login with Gmail",
}: {
  nextPath?: string;
  label?: string;
}) {
  const { signIn, busy, configured } = useAuth();
  const [email, setEmail] = useState<(typeof LOCAL_TEST_ACCOUNTS)[number]["email"]>(
    LOCAL_TEST_ACCOUNTS[0].email,
  );
  const [password, setPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [localBusy, setLocalBusy] = useState(false);

  async function handleLocalSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isLocalSupabase) return;
    const supabase = getSupabase();
    if (!supabase) {
      setLocalError("Local Supabase is not configured.");
      return;
    }
    setLocalBusy(true);
    setLocalError(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
    } catch (caught) {
      setLocalError(friendlyError(caught));
    } finally {
      setLocalBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void signIn(nextPath)}
        disabled={busy || !configured}
        className="btn btn-primary"
      >
        <LogIn className="h-4 w-4" />
        {busy ? "Opening Gmail..." : label}
      </button>
      <p className="text-[11px] leading-4 text-muted">
        Regular community accounts must use a verified{" "}
        <span className="font-medium text-ink-2">@iub.edu.bd</span> account.
        Admins and moderators use their exact allowlisted account. Your
        academic records stay in this browser.
      </p>
      {isLocalSupabase && (
        <form
          onSubmit={handleLocalSignIn}
          className="space-y-2 rounded-xl border border-line bg-surface-2 p-3"
        >
          <p className="text-xs font-semibold text-ink">
            Local test account
          </p>
          <label className="block">
            <span className="mb-1 block text-[11px] text-muted">Role</span>
            <select
              className="input h-9 text-xs"
              value={email}
              onChange={(event) => {
                const account = LOCAL_TEST_ACCOUNTS.find(
                  (item) => item.email === event.target.value,
                );
                if (account) setEmail(account.email);
              }}
            >
              {LOCAL_TEST_ACCOUNTS.map((account) => (
                <option key={account.email} value={account.email}>
                  {account.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] text-muted">Password</span>
            <input
              className="input h-9 text-xs"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          {localError && <ErrorNote message={localError} />}
          <button
            type="submit"
            disabled={localBusy || busy || !configured}
            className="btn btn-secondary h-9 w-full text-xs"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {localBusy ? "Signing in..." : "Sign in to local test account"}
          </button>
          <p className="text-[10px] leading-4 text-muted">
            Local seed password: TestPass123! This option is never shown on a
            production build or remote Supabase URL.
          </p>
        </form>
      )}
    </div>
  );
}
