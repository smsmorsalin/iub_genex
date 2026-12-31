"use client";

import { usePathname } from "next/navigation";
import { Loader2, LogIn, LogOut } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";

const AUTH_REQUIRED_ROUTES = [
  "/faculty",
  "/advisor",
  "/ideas",
  "/feedback",
  "/moderator",
  "/admin",
];

function requiresAuth(pathname: string): boolean {
  return AUTH_REQUIRED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function CornerAuthButton() {
  const pathname = usePathname();
  const { configured, status, busy, signIn, signOut } = useAuth();

  if (!configured || !requiresAuth(pathname)) return null;

  const loggedIn = status === "authenticated" || status === "unauthorized";

  return (
    <div className="no-print fixed bottom-4 right-4 z-40">
      {status === "loading" ? (
        <button
          type="button"
          disabled
          className="btn btn-secondary h-9 rounded-full px-3 text-[11px] shadow-lg"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking...
        </button>
      ) : loggedIn ? (
        <button
          type="button"
          onClick={() => void signOut()}
          disabled={busy}
          className="btn btn-secondary h-9 rounded-full px-3 text-[11px] shadow-lg"
        >
          <LogOut className="h-3.5 w-3.5" />
          {busy ? "Signing out..." : "Logout"}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void signIn(pathname || "/")}
          disabled={busy}
          className="btn btn-primary h-9 rounded-full px-3 text-[11px] shadow-lg"
        >
          <LogIn className="h-3.5 w-3.5" />
          {busy ? "Opening Gmail..." : "Login with Gmail"}
        </button>
      )}
    </div>
  );
}
