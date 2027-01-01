import { getSupabase, requireSupabase } from "./client";

export const IUB_EMAIL_DOMAIN = "iub.edu.bd";
export const AUTH_NEXT_STORAGE_KEY = "iubgenex-auth-next";

export function isIubEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  // Keep this aligned with the database check so lookalike domains and
  // whitespace in the local part are rejected everywhere.
  return /^[^\s@]+@iub\.edu\.bd$/.test(normalized);
}

export function isEmailAddress(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+$/.test(normalized);
}

/**
 * Moderators are invited by an owner using a non-IUB email address. This
 * matches the database validation for moderator invitations.
 */
export function isNonIubEmail(email: string | null | undefined): boolean {
  return isEmailAddress(email) && !isIubEmail(email);
}

export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next) return "/";
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return "/";
  }
  return next;
}

export function rememberAuthNextPath(nextPath: string): void {
  try {
    window.sessionStorage.setItem(
      AUTH_NEXT_STORAGE_KEY,
      sanitizeNextPath(nextPath),
    );
  } catch {
    // Session storage can be unavailable; the callback falls back to "/".
  }
}

export function consumeAuthNextPath(): string {
  try {
    const stored = window.sessionStorage.getItem(AUTH_NEXT_STORAGE_KEY);
    window.sessionStorage.removeItem(AUTH_NEXT_STORAGE_KEY);
    return sanitizeNextPath(stored);
  } catch {
    return "/";
  }
}

export async function signInWithGoogle(nextPath = "/"): Promise<void> {
  const supabase = requireSupabase();
  rememberAuthNextPath(nextPath);
  const redirectTo = `${window.location.origin}/auth/callback`;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      queryParams: {
        // Do not restrict the Google account chooser to @iub.edu.bd here:
        // explicitly allowlisted admins may use another Google account. The
        // database trigger and RLS helpers still enforce the exact domain for
        // ordinary community access.
        prompt: "select_account",
      },
    },
  });
  if (error) throw error;
}

export async function exchangeCodeForSession(code: string): Promise<void> {
  const supabase = requireSupabase();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export function hasVerifiedEmailIdentity(user: {
  email?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
} | null): boolean {
  if (!user) return false;
  if (!isEmailAddress(user.email)) return false;
  return Boolean(user.email_confirmed_at ?? user.confirmed_at);
}

export function hasVerifiedIubIdentity(user: {
  email?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
} | null): boolean {
  if (!user) return false;
  if (!isIubEmail(user.email)) return false;
  return Boolean(user.email_confirmed_at ?? user.confirmed_at);
}
