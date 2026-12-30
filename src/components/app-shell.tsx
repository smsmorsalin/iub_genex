"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calculator,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  Menu,
  MessageSquarePlus,
  Settings,
  ShieldCheck,
  Sparkles,
  Upload,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { OWNER_PORTFOLIO_URL } from "@/lib/site";
import { IrasOnboarding } from "@/components/iras-onboarding";
import { ThemeCycleButton, ThemeProvider } from "@/components/theme";
import {
  IRAS_BUNDLE_UPDATED_EVENT,
  STORAGE_KEYS,
  useStoredState,
} from "@/lib/storage";
import {
  buildIrasGradeCandidates,
  parseIrasBridgeBundle,
  replaceIrasGrades,
  type IrasBridgeBundle,
} from "@/lib/iras";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  soon?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: LayoutDashboard },
  { href: "/grades", label: "My Grades", icon: GraduationCap },
  { href: "/advice", label: "Advice", icon: Sparkles },
  { href: "/routine", label: "Course Planning", icon: CalendarDays },
  { href: "/cgpa", label: "CGPA calculator", icon: Calculator },
  { href: "/attendance", label: "Attendance", icon: ClipboardCheck },
  { href: "/faculty", label: "Faculty", icon: Users, soon: true },
  { href: "/advisor", label: "Advisor", icon: UserRound, soon: true },
  { href: "/ideas", label: "Ideas", icon: Lightbulb, soon: true },
  { href: "/feedback", label: "Feedback", icon: MessageSquarePlus },
];

const MANAGE_ITEMS: NavItem[] = [
  { href: "/import", label: "IRAS import", icon: Upload },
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
      {NAV_ITEMS.map(({ href, label, icon: Icon, soon }) => {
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
            {soon && (
              <span className="rounded-full border border-line bg-surface-2 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted">
                Soon
              </span>
            )}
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
          <p className="text-xs font-semibold text-ink">Local-first workspace</p>
          <p className="mt-0.5 text-[11px] leading-4 text-muted">
            Your data stays in this browser. No account or server sync.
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
      </div>

      <SidebarFooter />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [storedBundle, setStoredBundle] = useStoredState<IrasBridgeBundle | null>(
    STORAGE_KEYS.irasBundle,
    null,
  );
  useEffect(() => {
    let active = true;
    const requestId = `iras-auto-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    function receiveBridgeMessage(event: MessageEvent) {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const message = event.data;
      if (
        message?.source !== "iub-genex-bridge" ||
        (message.type !== "iras-bridge-response" &&
          message.type !== "iras-bridge-update") ||
        message.ok !== true
      ) return;
      if (message.type === "iras-bridge-response" && message.requestId !== requestId) return;

      const parsed = parseIrasBridgeBundle(message.bundle);
      if (!parsed.ok) return;
      const bundle = parsed.bundle;
      const rowCount =
        bundle.offeredSections.length +
        bundle.registeredCourses.length +
        bundle.catalogue.length +
        bundle.courseGroupCredits.length +
        bundle.prerequisites.length +
        bundle.catalogCourses.length;
      if (rowCount === 0) return;

      let previousCapturedAt = "";
      try {
        const raw = window.localStorage.getItem(STORAGE_KEYS.irasBundle);
        if (raw) {
          const previous = parseIrasBridgeBundle(JSON.parse(raw));
          if (previous.ok) previousCapturedAt = previous.bundle.capturedAt;
        }
        if (previousCapturedAt === bundle.capturedAt) return;

        window.localStorage.setItem(STORAGE_KEYS.irasBundle, JSON.stringify(bundle));
        window.localStorage.setItem(
          STORAGE_KEYS.irasImportedAt,
          JSON.stringify(new Date().toISOString()),
        );
        const gradeBuild = buildIrasGradeCandidates(bundle);
        window.localStorage.setItem(
          STORAGE_KEYS.grades,
          JSON.stringify(replaceIrasGrades(gradeBuild.candidates)),
        );
      } catch {
        return;
      }

      setStoredBundle(bundle);
      window.dispatchEvent(
        new CustomEvent(IRAS_BUNDLE_UPDATED_EVENT, { detail: bundle }),
      );
      if (active) window.location.reload();
    }

    window.addEventListener("message", receiveBridgeMessage);
    window.postMessage(
      {
        source: "iub-genex-app",
        type: "iras-bridge-request",
        requestId,
      },
      window.location.origin,
    );
    return () => {
      active = false;
      window.removeEventListener("message", receiveBridgeMessage);
    };
  }, [setStoredBundle]);
  useEffect(() => {
    function updateFromApp(event: Event) {
      const bundle = (event as CustomEvent<IrasBridgeBundle | null>).detail;
      setStoredBundle(bundle);
    }
    function updateFromOtherTab(event: StorageEvent) {
      if (event.key !== STORAGE_KEYS.irasBundle) return;
      if (!event.newValue) {
        setStoredBundle(null);
        return;
      }
      try {
        const parsed = parseIrasBridgeBundle(JSON.parse(event.newValue));
        setStoredBundle(parsed.ok ? parsed.bundle : null);
      } catch {
        setStoredBundle(null);
      }
    }

    window.addEventListener(IRAS_BUNDLE_UPDATED_EVENT, updateFromApp);
    window.addEventListener("storage", updateFromOtherTab);
    return () => {
      window.removeEventListener(IRAS_BUNDLE_UPDATED_EVENT, updateFromApp);
      window.removeEventListener("storage", updateFromOtherTab);
    };
  }, [setStoredBundle]);

  const profile = storedBundle?.profile;
  const studentName =
    typeof profile?.studentName === "string" && profile.studentName.trim()
      ? profile.studentName.trim()
      : "Guest";
  const studentId =
    typeof profile?.studentId === "string" ? profile.studentId.trim() : "";

  return (
    <ThemeProvider>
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
            <div className="no-print mb-5">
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
              <p>Stored on this device · No account</p>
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
    </ThemeProvider>
  );
}
