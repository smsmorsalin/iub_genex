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
        // Hint only; the database enforces the exact verified email domain.
        hd: IUB_EMAIL_DOMAIN,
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

export function hasVerifiedIubIdentity(user: {
  email?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
} | null): boolean {
  if (!user) return false;
  if (!isIubEmail(user.email)) return false;
  return Boolean(user.email_confirmed_at ?? user.confirmed_at);
}
