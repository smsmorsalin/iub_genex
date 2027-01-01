"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calculator,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  LogIn,
  LogOut,
  Menu,
  MessageSquarePlus,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { OWNER_PORTFOLIO_URL } from "@/lib/site";
import { IrasOnboarding } from "@/components/iras-onboarding";
import {
  BroadcastBell,
  BroadcastFeedProvider,
} from "@/components/broadcast/broadcast-center";
import { ThemeCycleButton, ThemeProvider } from "@/components/theme";
import { useAuth } from "@/components/auth/auth-provider";
import {
  canAccessModeratorPortal,
  isOwner,
} from "@/lib/auth/permissions";
import { showAccountControlsOnPath } from "@/lib/auth/routes";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import type { IrasBridgeBundle } from "@/lib/iras";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: LayoutDashboard },
  { href: "/grades", label: "My Grades", icon: GraduationCap },
  { href: "/advice", label: "Advice", icon: Sparkles },
  { href: "/routine", label: "Course Planning", icon: CalendarDays },
  { href: "/cgpa", label: "CGPA calculator", icon: Calculator },
  { href: "/attendance", label: "Attendance", icon: ClipboardCheck },
  { href: "/faculty", label: "Faculty Review", icon: Users },
  { href: "/faculty-posts", label: "Temporary Posts", icon: Users },
  { href: "/advisor", label: "Advisor", icon: UserRound },
  { href: "/ideas", label: "Ideas", icon: Lightbulb },
  { href: "/feedback", label: "Feedback", icon: MessageSquarePlus },
];

const MANAGE_ITEMS: NavItem[] = [
  { href: "/import", label: "IRAS sync", icon: RefreshCw },
  { href: "/settings", label: "Settings", icon: Settings },
];

function isPathActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-3 focus-ring rounded-2xl">
      <span className="relative grid h-10 w-10 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-brand to-brand-2 text-white shadow-[0_10px_28px_-10px_var(--brand)]">
        <Sparkles className="h-5 w-5" strokeWidth={2.2} />
        <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.4),transparent_55%)]" />
      </span>
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold tracking-tight text-ink">
          IUB Genex
        </span>
        <span className="block text-[11px] font-medium text-muted">
          Your next step, made easier
        </span>
      </span>
    </Link>
  );
}

function SidebarNav({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1" aria-label="Main navigation">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isPathActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn("nav-link focus-ring", active && "nav-link-active")}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} />
            <span className="flex-1">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarFooter() {
  return (
    <div className="space-y-3">
      <div className="card-soft flex items-start gap-3 p-3.5">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <div>
          <p className="text-xs font-semibold text-ink">
            Local-first academic data
          </p>
          <p className="mt-0.5 text-[11px] leading-4 text-muted">
            Grades and snapshots stay in this browser. Community features use an
            optional verified IUB account; staff accounts are read-only there.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-1">
        <a
          href={OWNER_PORTFOLIO_URL}
          target="_blank"
          rel="noopener noreferrer"
          title="Open S. M. S. Morsalin's portfolio"
          className="focus-ring rounded-md text-[11px] font-medium text-muted underline-offset-2 transition hover:text-brand hover:underline"
        >
          Created by S. M. S. Morsalin
        </a>
        <ThemeCycleButton />
      </div>
    </div>
  );
}

function Sidebar({
  onNavigate,
  hideBrand = false,
}: {
  onNavigate?: () => void;
  hideBrand?: boolean;
}) {
  const pathname = usePathname();
  const { access } = useAuth();
  const owner = isOwner(access);
  const moderator = canAccessModeratorPortal(access);
  const operationItems: NavItem[] = [];
  // Operations links are rendered only for signed-in authorized accounts, never
  // for public visitors.
  if (moderator || owner) {
    operationItems.push({
      href: "/moderator",
      label: "Moderator",
      icon: ShieldCheck,
    });
  }
  if (owner) {
    operationItems.push({
      href: "/admin",
      label: "Admin",
      icon: SlidersHorizontal,
    });
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      {!hideBrand && (
        <div className="px-1">
          <Brand />
        </div>
      )}

      <div className="flex-1 space-y-4 overflow-y-auto pr-1">
        <div>
          <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            Workspace
          </p>
          <SidebarNav onNavigate={onNavigate} />
        </div>

        <div>
          <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            Manage
          </p>
          <nav className="flex flex-col gap-1" aria-label="Management">
            {MANAGE_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = isPathActive(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn("nav-link focus-ring", active && "nav-link-active")}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} />
                  <span className="flex-1">{label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {operationItems.length > 0 && (
          <div>
            <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              Operations
            </p>
            <nav className="flex flex-col gap-1" aria-label="Operations">
              {operationItems.map(({ href, label, icon: Icon }) => {
                const active = isPathActive(pathname, href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn("nav-link focus-ring", active && "nav-link-active")}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} />
                    <span className="flex-1">{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      <SidebarFooter />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const [storedBundle] = useStoredState<IrasBridgeBundle | null>(
    STORAGE_KEYS.irasBundle,
    null,
  );
  const studentName = storedBundle?.profile?.studentName.trim() || "Guest";
  const studentId = storedBundle?.profile?.studentId.trim();
  const {
    configured,
    status,
    displayName,
    access,
    error: authError,
    busy,
    signIn,
    signOut,
  } = useAuth();
  const showAccountControls = showAccountControlsOnPath(pathname);

  return (
    <ThemeProvider>
      <BroadcastFeedProvider>
      <div className="min-h-screen">
        {/* Desktop sidebar */}
        <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[272px] border-r border-line bg-[var(--sidebar)] p-5 backdrop-blur-2xl lg:block">
          <Sidebar />
        </aside>

        {/* Mobile top bar */}
        <header className="no-print sticky top-0 z-40 flex items-center justify-between border-b border-line bg-[var(--sidebar)] px-4 py-3 backdrop-blur-2xl lg:hidden">
          <Brand />
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            className="btn btn-secondary h-10 w-10 p-0"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        {/* Mobile drawer */}
        {menuOpen && (
          <div className="no-print fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMenuOpen(false)}
              className="absolute inset-0 bg-black/45 backdrop-blur-sm"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              className="absolute inset-y-0 left-0 flex w-[84%] max-w-[320px] flex-col gap-6 border-r border-line bg-bg p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <Brand />
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="btn btn-secondary h-9 w-9 p-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <Sidebar onNavigate={() => setMenuOpen(false)} hideBrand />
            </div>
          </div>
        )}

        <div className="lg:pl-[272px]">
          <main className="print-reset mx-auto w-full max-w-6xl px-4 pb-10 pt-5 sm:px-6 lg:px-10 lg:pt-10">
            <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex max-w-full items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs">
                <UserRound className="h-4 w-4 shrink-0 text-brand" />
                <span className="truncate font-semibold text-ink">
                  {studentName}
                </span>
                {studentId && (
                  <span className="shrink-0 font-mono text-muted">
                    ({studentId})
                  </span>
                )}
              </div>
              {configured && showAccountControls && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {status === "loading" && (
                    <span className="text-[11px] text-muted">
                      Checking account...
                    </span>
                  )}
                  {status === "authenticated" && (
                    <>
                      <BroadcastBell />
                      <span className="inline-flex max-w-[240px] items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 py-2">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-success" />
                        <span className="truncate font-medium text-ink">
                          {displayName || "IUB student"}
                        </span>
                        {isOwner(access) && (
                          <span className="badge badge-brand px-1.5 py-0 text-[9px]">
                            Owner
                          </span>
                        )}
                        {!isOwner(access) && canAccessModeratorPortal(access) && (
                          <span className="badge px-1.5 py-0 text-[9px]">
                            Moderator
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => void signOut()}
                        disabled={busy}
                        className="btn btn-secondary h-9 px-3 text-[11px]"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        {busy ? "Signing out..." : "Logout"}
                      </button>
                    </>
                  )}
                  {(status === "signed_out" || status === "error") && (
                    <button
                      type="button"
                      onClick={() => void signIn(pathname || "/")}
                      disabled={busy}
                      className="btn btn-primary h-9 px-3 text-[11px]"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      {busy ? "Opening Gmail..." : "Login with Gmail"}
                    </button>
                  )}
                  {status === "unauthorized" && (
                    <>
                      <span className="text-[11px] text-muted">
                        Account not eligible
                      </span>
                      <button
                        type="button"
                        onClick={() => void signOut()}
                        disabled={busy}
                        className="btn btn-secondary h-9 px-3 text-[11px]"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        {busy ? "Signing out..." : "Logout"}
                      </button>
                    </>
                  )}
                  {authError && status !== "authenticated" && (
                    <span
                      role="alert"
                      className="max-w-[240px] truncate text-[10px] text-danger"
                      title={authError}
                    >
                      {authError}
                    </span>
                  )}
                </div>
              )}
            </div>
            {children}
            <footer className="no-print mt-14 flex flex-col gap-2 border-t border-line pt-6 text-[11px] leading-5 text-muted sm:flex-row sm:items-center sm:justify-between">
              <p>
                Created by{" "}
                <a
                  href={OWNER_PORTFOLIO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open S. M. S. Morsalin's portfolio"
                  className="focus-ring rounded font-medium text-ink-2 underline-offset-2 transition hover:text-brand hover:underline"
                >
                  S. M. S. Morsalin
                </a>
                . Unofficial, not affiliated with IUB.
              </p>
              <p>Academic data stored on this device · Community uses IUB sign-in</p>
              <Link
                href="/privacy"
                className="focus-ring rounded font-medium text-ink-2 underline-offset-2 hover:text-brand hover:underline"
              >
                Privacy
              </Link>
            </footer>
          </main>
        </div>
        <IrasOnboarding />
      </div>
      </BroadcastFeedProvider>
    </ThemeProvider>
  );
}
