"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  hasVerifiedEmailIdentity,
  signInWithGoogle,
  signOut as signOutOfSupabase,
} from "@/lib/supabase/auth";
import { friendlyError } from "@/lib/supabase/errors";
import { getMyAccess, updateMyDisplayName } from "@/lib/services/admin";
import {
  canUseAuthenticatedApp,
  type AccessInfo,
} from "@/lib/auth/permissions";
import { initMonitoring } from "@/lib/monitoring";

export type AuthStatus =
  | "disabled"
  | "loading"
  | "signed_out"
  | "unauthorized"
  | "authenticated"
  | "error";

type AuthContextValue = {
  configured: boolean;
  status: AuthStatus;
  user: User | null;
  access: AccessInfo | null;
  displayName: string | null;
  error: string | null;
  busy: boolean;
  signIn: (nextPath?: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshAccess: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(
    isSupabaseConfigured ? "loading" : "disabled",
  );
  const [user, setUser] = useState<User | null>(null);
  const [access, setAccess] = useState<AccessInfo | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mountedRef = useRef(true);

  const loadAccessForUser = useCallback(async (currentUser: User) => {
    const supabase = getSupabase();
    if (!supabase) return;
    // Any verified Google email may query access so an explicitly allowlisted
    // non-IUB admin can reach the owner console. The database still rejects
    // non-allowlisted non-IUB accounts and only grants is_owner to allowlisted
    // identities; ordinary community access still requires is_iub_user.
    if (!hasVerifiedEmailIdentity(currentUser)) {
      if (!mountedRef.current) return;
      setAccess(null);
      setDisplayName(null);
      setStatus("unauthorized");
      return;
    }
    try {
      const accessInfo = await getMyAccess();
      if (!mountedRef.current) return;
      if (!canUseAuthenticatedApp(accessInfo)) {
        setAccess(null);
        setDisplayName(null);
        setStatus("unauthorized");
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("display_name")
        .eq("id", currentUser.id)
        .maybeSingle();
      if (!mountedRef.current) return;
      const fallbackName =
        (typeof currentUser.user_metadata?.full_name === "string" &&
          currentUser.user_metadata.full_name) ||
        (typeof currentUser.user_metadata?.name === "string" &&
          currentUser.user_metadata.name) ||
        currentUser.email?.split("@")[0] ||
        "Student";
      setAccess(accessInfo);
      setDisplayName(
        (profile as { display_name?: string } | null)?.display_name ??
          fallbackName,
      );
      setError(null);
      setStatus("authenticated");
    } catch (caught) {
      if (!mountedRef.current) return;
      setError(friendlyError(caught));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    initMonitoring();
    if (!isSupabaseConfigured) {
      return () => {
        mountedRef.current = false;
      };
    }
    const supabase = getSupabase();
    if (!supabase) {
      return () => {
        mountedRef.current = false;
      };
    }
    let alive = true;

    async function bootstrap() {
      try {
        const { data, error: userError } = await supabase!.auth.getUser();
        if (!alive) return;
        if (userError || !data.user) {
          setUser(null);
          setAccess(null);
          setDisplayName(null);
          setStatus("signed_out");
          return;
        }
        setUser(data.user);
        await loadAccessForUser(data.user);
      } catch (caught) {
        if (!alive) return;
        setError(friendlyError(caught));
        setStatus("error");
      }
    }

    void bootstrap();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!alive) return;
      if (event === "SIGNED_OUT" || !session?.user) {
        setUser(null);
        setAccess(null);
        setDisplayName(null);
        setError(null);
        setStatus("signed_out");
        return;
      }
      setUser(session.user);
      // Defer Supabase queries outside the auth callback to avoid deadlocks.
      window.setTimeout(() => {
        if (!alive) return;
        void loadAccessForUser(session.user);
      }, 0);
    });

    return () => {
      alive = false;
      mountedRef.current = false;
      subscription.unsubscribe();
    };
  }, [loadAccessForUser]);

  const signIn = useCallback(async (nextPath = "/") => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle(nextPath);
    } catch (caught) {
      setError(friendlyError(caught));
      setBusy(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      await signOutOfSupabase();
      setUser(null);
      setAccess(null);
      setDisplayName(null);
      setStatus("signed_out");
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }, []);

  const refreshAccess = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    setError(null);
    try {
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user) {
        setUser(null);
        setAccess(null);
        setDisplayName(null);
        setStatus("signed_out");
        return;
      }
      setUser(data.user);
      await loadAccessForUser(data.user);
    } catch (caught) {
      setError(friendlyError(caught));
      setStatus("error");
    }
  }, [loadAccessForUser]);

  const updateDisplayName = useCallback(async (nextName: string) => {
    await updateMyDisplayName(nextName);
    setDisplayName(nextName.trim());
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: isSupabaseConfigured,
      status,
      user,
      access,
      displayName,
      error,
      busy,
      signIn,
      signOut,
      refreshAccess,
      updateDisplayName,
    }),
    [
      status,
      user,
      access,
      displayName,
      error,
      busy,
      signIn,
      signOut,
      refreshAccess,
      updateDisplayName,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
