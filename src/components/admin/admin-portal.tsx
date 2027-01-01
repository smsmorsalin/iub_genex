"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardList,
  GraduationCap,
  History,
  LayoutDashboard,
  Mail,
  ShieldCheck,
  Trash2,
  UserCog,
  UserPlus,
  UserRound,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import {
  BroadcastCenter,
  useBroadcastFeed,
} from "@/components/broadcast/broadcast-center";
import {
  AdvisorManager,
  CourseManager,
  DepartmentManager,
  FacultyManager,
} from "@/components/community/reference-managers";
import {
  EmptyNote,
  ErrorNote,
  LoadMoreButton,
  LoadingRow,
  formatCommunityDate,
} from "@/components/community/community-ui";
import {
  MODERATOR_PERMISSIONS,
  isOwner,
  type ModeratorPermission,
} from "@/lib/auth/permissions";
import { cn } from "@/lib/cn";
import { captureError } from "@/lib/monitoring";
import { friendlyError } from "@/lib/supabase/errors";
import {
  isEmailAddress,
  isIubEmail,
  isNonIubEmail,
} from "@/lib/supabase/auth";
import {
  adminFindUsers,
  adminGrantAdminEmail,
  adminGrantModeratorAccess,
  adminListAdminAccess,
  adminListModeratorInvites,
  adminListModerators,
  adminRevokeAdminEmail,
  adminRevokeModeratorInvite,
  assignModeratorTask,
  getDashboardMetrics,
  grantModeratorPermission,
  grantModeratorRole,
  listAuditLogs,
  listSystemEvents,
  revokeModeratorPermission,
  revokeModeratorRole,
  type AdminAccessEntry,
  type AdminUserLookup,
  type AuditLogEntry,
  type DashboardMetrics,
  type ModeratorAssignment,
  type ModeratorSummary,
  type PendingModeratorInvite,
  type SystemEventRow,
} from "@/lib/services/admin";

const PAGE_SIZE = 20;

function DeniedCard() {
  return (
    <section className="card mx-auto max-w-xl p-6 sm:p-8">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            You do not have access
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            This area is available only to the platform owner.
          </p>
        </div>
      </div>
    </section>
  );
}

function MetricCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="card-soft p-3.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-ink">
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[10px] text-muted">{hint}</p>}
    </div>
  );
}

function DashboardSection() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setMetrics(await getDashboardMetrics());
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
            <BarChart3 className="h-[18px] w-[18px]" />
          </span>
          <div>
            <p className="eyebrow">Overview</p>
            <h2 className="text-base font-semibold tracking-tight text-ink">
              Community metrics
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="btn btn-secondary h-8 px-3 text-xs"
        >
          Refresh
        </button>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorNote message={error} onRetry={() => void load()} />
        </div>
      )}
      {loading && !metrics ? (
        <LoadingRow label="Loading metrics..." />
      ) : metrics ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="IUB accounts"
            value={metrics.users.total}
            hint={`${metrics.users.new_7d} new in 7 days`}
          />
          <MetricCard
            label="Ideas"
            value={metrics.ideas.total}
            hint={`${metrics.ideas.pinned} pinned`}
          />
          <MetricCard
            label="Faculty reviews"
            value={metrics.reviews.total}
            hint={`${metrics.reviews.by_status?.pending ?? 0} pending`}
          />
          <MetricCard
            label="Feedback"
            value={metrics.feedback.total}
            hint={`${metrics.feedback.by_status?.new ?? 0} new`}
          />
          <MetricCard
            label="Open reports"
            value={metrics.reports.open}
            hint={`${metrics.reports.total} total`}
          />
          <MetricCard
            label="Open assignments"
            value={metrics.assignments.open}
            hint={`${metrics.assignments.overdue} overdue`}
          />
          <MetricCard
            label="Completed tasks"
            value={metrics.assignments.completed}
          />
          <MetricCard
            label="7-day system events"
            value={Object.values(metrics.system_events_7d ?? {}).reduce(
              (sum, count) => sum + Number(count || 0),
              0,
            )}
            hint={`${metrics.system_events_7d?.error ?? 0} errors, ${
              metrics.system_events_7d?.critical ?? 0
            } critical`}
          />
        </div>
      ) : null}
      {metrics && metrics.moderator_workload.length > 0 && (
        <div className="mt-4">
          <p className="text-[11px] font-semibold text-ink-2">
            Moderator workload
          </p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {metrics.moderator_workload.map((row, index) => (
              <li
                key={`${row.display_name}-${index}`}
                className="card-soft flex items-center justify-between px-3 py-2 text-xs"
              >
                <span className="truncate font-medium text-ink">
                  {row.display_name}
                </span>
                <span className="shrink-0 text-[10px] text-muted">
                  {row.open} open · {row.completed} done
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function AdminAccessManager({ onChanged }: { onChanged?: () => void }) {
  const [entries, setEntries] = useState<AdminAccessEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEntries(await adminListAdminAccess());
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    const normalized = email.trim().toLowerCase();
    if (!isEmailAddress(normalized)) {
      setError("Enter a valid Google email address.");
      setNotice(null);
      return;
    }
    setBusy("add");
    setError(null);
    setNotice(null);
    try {
      await adminGrantAdminEmail(normalized);
      setEmail("");
      setNotice(
        isIubEmail(normalized)
          ? `${normalized} can now sign in as an admin.`
          : `${normalized} is allowlisted for admin sign-in with a non-IUB Google account.`,
      );
      await load();
      onChanged?.();
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function handleRemove(entry: AdminAccessEntry) {
    if (entry.is_self) return;
    if (!window.confirm(`Remove admin access for ${entry.email}?`)) return;
    setBusy(`remove:${entry.email}`);
    setError(null);
    setNotice(null);
    try {
      await adminRevokeAdminEmail(entry.email);
      setNotice(`Removed admin access for ${entry.email}.`);
      await load();
      onChanged?.();
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
          <Mail className="h-[18px] w-[18px]" />
        </span>
        <div>
          <p className="eyebrow">Admin access</p>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Administrators
          </h2>
        </div>
      </div>
      <p className="mt-2 max-w-3xl text-[11px] leading-5 text-muted">
        Add the exact Google email for another platform admin. Non-IUB Gmail
        accounts can only sign in when listed here. Admins must sign in with
        that Google account and verify their email; ordinary community actions
        still require a verified @iub.edu.bd account.
      </p>

      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
      {notice && (
        <p role="status" className="mt-3 text-xs text-success">
          {notice}
        </p>
      )}

      <form onSubmit={handleAdd} className="mt-4 flex flex-wrap gap-2">
        <input
          type="email"
          className="input h-9 max-w-sm flex-1 text-xs"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError(null);
            setNotice(null);
          }}
          placeholder="admin@gmail.com"
          aria-label="Admin Google email"
        />
        <button
          type="submit"
          disabled={busy === "add"}
          className="btn btn-secondary h-9 px-3 text-xs"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {busy === "add" ? "Adding..." : "Add admin"}
        </button>
      </form>

      <div className="mt-5 border-t border-line pt-4">
        <p className="text-xs font-semibold text-ink">
          Current admin access ({entries.length})
        </p>
        {loading && entries.length === 0 ? (
          <LoadingRow label="Loading admins..." />
        ) : entries.length === 0 ? (
          <p className="mt-2 text-[11px] text-muted">
            No admin accounts listed yet.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {entries.map((entry) => (
              <li
                key={`${entry.source}:${entry.email}`}
                className="card-soft flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-1.5 font-semibold text-ink">
                    <span className="break-all">{entry.email}</span>
                    {entry.is_self && (
                      <span className="badge badge-brand">You</span>
                    )}
                    {entry.source === "email" && (
                      <span className="badge">Email allowlist</span>
                    )}
                    {entry.source === "user_id" && (
                      <span className="badge">User-id allowlist</span>
                    )}
                    {!entry.is_confirmed && (
                      <span className="badge badge-warning">
                        Waiting for first sign-in
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted">
                    {entry.display_name ? `${entry.display_name} · ` : ""}
                    Added {formatCommunityDate(entry.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={entry.is_self || busy === `remove:${entry.email}`}
                  title={
                    entry.is_self
                      ? "You cannot remove your own admin access"
                      : undefined
                  }
                  onClick={() => void handleRemove(entry)}
                  className="btn btn-ghost h-8 px-3 text-[11px] text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {busy === `remove:${entry.email}` ? "Removing..." : "Remove"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function UserManagement({
  onModeratorsChanged,
}: {
  onModeratorsChanged?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AdminUserLookup[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [moderators, setModerators] = useState<ModeratorSummary[]>([]);
  const [moderatorsTotal, setModeratorsTotal] = useState(0);
  const [moderatorsLoading, setModeratorsLoading] = useState(false);
  const [invites, setInvites] = useState<PendingModeratorInvite[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(false);
  const [newModeratorEmail, setNewModeratorEmail] = useState("");
  const [newPermissions, setNewPermissions] = useState<ModeratorPermission[]>([]);

  const loadModerators = useCallback(async (offset = 0) => {
    setModeratorsLoading(true);
    try {
      const result = await adminListModerators(offset, PAGE_SIZE);
      setModerators((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setModeratorsTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setModeratorsLoading(false);
    }
  }, []);

  const loadInvites = useCallback(async () => {
    setInvitesLoading(true);
    try {
      setInvites(await adminListModeratorInvites());
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setInvitesLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void loadModerators(0);
      void loadInvites();
    });
    return () => {
      active = false;
    };
  }, [loadModerators, loadInvites]);

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    if (query.trim().length < 2) {
      setError("Enter at least 2 characters to search.");
      return;
    }
    setSearching(true);
    setError(null);
    setNotice(null);
    try {
      setResults(await adminFindUsers(query.trim(), 25));
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setSearching(false);
    }
  }

  async function roleAction(userId: string, grant: boolean) {
    setBusyId(userId);
    setError(null);
    setNotice(null);
    try {
      if (grant) await grantModeratorRole(userId);
      else await revokeModeratorRole(userId);
      setNotice(grant ? "Moderator role granted." : "Moderator role revoked.");
      await loadModerators(0);
      onModeratorsChanged?.();
      if (query.trim().length >= 2) {
        setResults(await adminFindUsers(query.trim(), 25));
      }
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function permissionAction(
    moderatorId: string,
    permission: ModeratorPermission,
    grant: boolean,
  ) {
    setBusyId(`${moderatorId}:${permission}`);
    setError(null);
    setNotice(null);
    try {
      if (grant) await grantModeratorPermission(moderatorId, permission);
      else await revokeModeratorPermission(moderatorId, permission);
      setNotice(
        grant
          ? `Granted ${permission}.`
          : `Revoked ${permission}.`,
      );
      await loadModerators(0);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateModerator(event: FormEvent) {
    event.preventDefault();
    const normalized = newModeratorEmail.trim().toLowerCase();
    if (!isNonIubEmail(normalized)) {
      setError("Moderators must use a non-IUB email address.");
      setNotice(null);
      return;
    }
    if (newPermissions.length === 0) {
      setError("Select at least one task access permission.");
      setNotice(null);
      return;
    }
    setBusyId("create-moderator");
    setError(null);
    setNotice(null);
    try {
      const userId = await adminGrantModeratorAccess(
        normalized,
        newPermissions,
      );
      setNewModeratorEmail("");
      setNewPermissions([]);
      setNotice(
        userId
          ? `Moderator access granted to ${normalized}.`
          : `${normalized} is invited as a moderator. Access activates the first time they sign in with that Google account.`,
      );
      await Promise.all([loadModerators(0), loadInvites()]);
      onModeratorsChanged?.();
      if (query.trim().length >= 2) {
        setResults(await adminFindUsers(query.trim(), 25));
      }
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevokeInvite(invite: PendingModeratorInvite) {
    if (
      !window.confirm(
        `Revoke the pending moderator invite for ${invite.email}?`,
      )
    ) {
      return;
    }
    setBusyId(`invite:${invite.email}`);
    setError(null);
    setNotice(null);
    try {
      await adminRevokeModeratorInvite(invite.email);
      setNotice(`Revoked moderator invite for ${invite.email}.`);
      await Promise.all([loadModerators(0), loadInvites()]);
      onModeratorsChanged?.();
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
          <UserCog className="h-[18px] w-[18px]" />
        </span>
        <div>
          <p className="eyebrow">Access control</p>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Users, roles & permissions
          </h2>
        </div>
      </div>
      <p className="mt-2 max-w-3xl text-[11px] leading-5 text-muted">
        Create a non-IUB moderator with only the task permissions that person
        needs, or search existing accounts to adjust roles. Role alone grants
        nothing. Admin/owner access is managed in the Administrators section.
      </p>

      {error && (
        <div className="mt-3">
          <ErrorNote message={error} />
        </div>
      )}
      {notice && (
        <p role="status" className="mt-3 text-xs text-success">
          {notice}
        </p>
      )}

      <form
        onSubmit={handleCreateModerator}
        className="mt-4 rounded-xl border border-line bg-surface-2/60 p-3.5"
      >
        <p className="text-xs font-semibold text-ink">
          Create moderator with task access
        </p>
        <p className="mt-1 text-[11px] leading-5 text-muted">
          Moderators are invited by exact non-IUB Google email. If they have not
          signed in yet, access activates automatically the first time they sign
          in with that email. Select only the tasks they need.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="email"
            className="input h-9 max-w-sm flex-1 text-xs"
            value={newModeratorEmail}
            onChange={(event) => {
              setNewModeratorEmail(event.target.value);
              setError(null);
              setNotice(null);
            }}
            placeholder="name@gmail.com"
            aria-label="Moderator non-IUB Google email"
          />
        </div>
        <fieldset className="mt-3">
          <legend className="text-[10px] font-semibold uppercase tracking-wide text-muted">
            Task access
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {MODERATOR_PERMISSIONS.map((permission) => {
              const selected = newPermissions.includes(permission.key);
              return (
                <button
                  key={permission.key}
                  type="button"
                  title={permission.description}
                  disabled={busyId === "create-moderator"}
                  aria-pressed={selected}
                  onClick={() =>
                    setNewPermissions((current) =>
                      current.includes(permission.key)
                        ? current.filter((key) => key !== permission.key)
                        : [...current, permission.key],
                    )
                  }
                  className={
                    selected
                      ? "rounded-lg border border-brand bg-brand-soft px-2.5 py-1.5 text-[11px] font-medium text-brand"
                      : "rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-[11px] text-muted hover:text-ink"
                  }
                >
                  {selected ? "✓ " : ""}
                  {permission.label}
                </button>
              );
            })}
          </div>
        </fieldset>
        <button
          type="submit"
          disabled={busyId === "create-moderator"}
          className="btn btn-primary mt-3 h-9 px-3 text-xs"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {busyId === "create-moderator"
            ? "Creating moderator..."
            : "Create moderator access"}
        </button>
      </form>

      <div className="mt-5 border-t border-line pt-4">
        <p className="text-xs font-semibold text-ink">
          Pending moderator invites ({invites.length})
        </p>
        <p className="mt-1 text-[11px] leading-5 text-muted">
          These non-IUB Google emails are allowlisted for moderator access but
          have not signed in yet. Access activates automatically on first
          sign-in.
        </p>
        {invitesLoading && invites.length === 0 ? (
          <LoadingRow label="Loading pending invites..." />
        ) : invites.length === 0 ? (
          <p className="mt-2 text-[11px] text-muted">
            No pending moderator invites.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {invites.map((invite) => (
              <li
                key={invite.email}
                className="card-soft flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="break-all font-semibold text-ink">
                    {invite.email}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-1">
                    {invite.permissions.length === 0 ? (
                      <span className="badge">No task access yet</span>
                    ) : (
                      invite.permissions.map((permission) => (
                        <span key={permission} className="badge">
                          {MODERATOR_PERMISSIONS.find(
                            (item) => item.key === permission,
                          )?.label ?? permission}
                        </span>
                      ))
                    )}
                  </p>
                  <p className="mt-1 text-[10px] text-muted">
                    Invited {formatCommunityDate(invite.created_at)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === `invite:${invite.email}`}
                  onClick={() => void handleRevokeInvite(invite)}
                  className="btn btn-ghost h-8 px-3 text-[11px] text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {busyId === `invite:${invite.email}`
                    ? "Revoking..."
                    : "Revoke invite"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={handleSearch} className="mt-4 flex flex-wrap gap-2">
        <input
          className="input h-9 max-w-sm flex-1 text-xs"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setError(null);
          }}
          placeholder="Search accounts by email or display name"
          aria-label="Search accounts"
        />
        <button
          type="submit"
          disabled={searching}
          className="btn btn-secondary h-9 px-3 text-xs"
        >
          {searching ? "Searching..." : "Search"}
        </button>
      </form>

      {results.length > 0 && (
        <ul className="mt-3 space-y-2">
          {results.map((user) => {
            const isModerator = user.roles.includes("moderator");
            return (
              <li
                key={user.id}
                className="card-soft flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink">
                    {user.display_name}{" "}
                    {user.is_owner && (
                      <span className="badge badge-brand ml-1">Owner</span>
                    )}
                  </p>
                  <p className="text-[11px] text-muted">{user.email}</p>
                  <p className="mt-0.5 text-[10px] text-muted">
                    Roles: {user.roles.join(", ") || "none"}
                  </p>
                </div>
                {!user.is_owner && (
                  <button
                    type="button"
                    disabled={busyId === user.id}
                    onClick={() => void roleAction(user.id, !isModerator)}
                    className={
                      isModerator
                        ? "btn btn-ghost h-8 px-3 text-[11px] text-danger"
                        : "btn btn-secondary h-8 px-3 text-[11px]"
                    }
                  >
                    {isModerator ? "Revoke moderator" : "Grant moderator"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!searching && results.length === 0 && query.trim().length >= 2 && (
        <p className="mt-3 text-[11px] text-muted">
          No matching accounts yet. Search requires the person to have signed in
          at least once.
        </p>
      )}

      <div className="mt-5 border-t border-line pt-4">
        <p className="text-xs font-semibold text-ink">
          Current moderators ({moderatorsTotal})
        </p>
        {moderatorsLoading && moderators.length === 0 ? (
          <LoadingRow label="Loading moderators..." />
        ) : moderators.length === 0 ? (
          <p className="mt-2 text-[11px] text-muted">
            No moderators have been granted the role yet.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {moderators.map((moderator) => (
              <li key={moderator.user_id} className="card-soft p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">
                      {moderator.display_name}
                    </p>
                    <p className="text-[11px] text-muted">
                      {moderator.email} ·{" "}
                      {moderator.open_assignments} open ·{" "}
                      {moderator.completed_assignments} completed
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === moderator.user_id}
                    onClick={() =>
                      void roleAction(moderator.user_id, false)
                    }
                    className="btn btn-ghost h-8 px-3 text-[11px] text-danger"
                  >
                    Revoke moderator
                  </button>
                </div>
                <fieldset className="mt-3">
                  <legend className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                    Task access (not granted by the role)
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {MODERATOR_PERMISSIONS.map((permission) => {
                      const granted = moderator.permissions.includes(
                        permission.key,
                      );
                      const busy =
                        busyId === `${moderator.user_id}:${permission.key}`;
                      return (
                        <button
                          key={permission.key}
                          type="button"
                          title={permission.description}
                          disabled={busy}
                          aria-pressed={granted}
                          onClick={() =>
                            void permissionAction(
                              moderator.user_id,
                              permission.key,
                              !granted,
                            )
                          }
                          className={
                            granted
                              ? "rounded-lg border border-brand bg-brand-soft px-2.5 py-1.5 text-[11px] font-medium text-brand"
                              : "rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-[11px] text-muted hover:text-ink"
                          }
                        >
                          {granted ? "✓ " : ""}
                          {permission.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3">
          <LoadMoreButton
            loaded={moderators.length}
            total={moderatorsTotal}
            loading={moderatorsLoading}
            onMore={() => void loadModerators(moderators.length)}
          />
        </div>
      </div>
    </section>
  );
}

function AssignmentManager({
  moderators,
  onChanged,
}: {
  moderators: ModeratorSummary[];
  onChanged?: () => void;
}) {
  const [moderatorId, setModeratorId] = useState("");
  const [taskType, setTaskType] =
    useState<ModeratorAssignment["task_type"]>("idea");
  const [taskId, setTaskId] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!moderatorId) {
      setError("Pick a moderator.");
      return;
    }
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        taskId.trim(),
      )
    ) {
      setError("Enter the target item UUID.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await assignModeratorTask({
        moderatorId,
        taskType,
        taskId: taskId.trim(),
        dueAt: dueAt ? new Date(dueAt).toISOString() : null,
        notes,
      });
      setTaskId("");
      setDueAt("");
      setNotes("");
      setNotice("Task assigned.");
      onChanged?.();
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
          <ClipboardList className="h-[18px] w-[18px]" />
        </span>
        <div>
          <p className="eyebrow">Operations</p>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Assign a moderation task
          </h2>
        </div>
      </div>
      <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="mb-1 block font-medium text-ink-2">Moderator</span>
          <select
            className="input h-9 text-xs"
            value={moderatorId}
            onChange={(event) => setModeratorId(event.target.value)}
          >
            <option value="">Select moderator</option>
            {moderators.map((moderator) => (
              <option key={moderator.user_id} value={moderator.user_id}>
                {moderator.display_name} ({moderator.email})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs">
          <span className="mb-1 block font-medium text-ink-2">Task type</span>
          <select
            className="input h-9 text-xs"
            value={taskType}
            onChange={(event) =>
              setTaskType(
                event.target.value as ModeratorAssignment["task_type"],
              )
            }
          >
            {["idea", "review", "advisor", "faculty", "feedback", "report"].map(
              (value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="block text-xs">
          <span className="mb-1 block font-medium text-ink-2">
            Target item UUID
          </span>
          <input
            className="input h-9 font-mono text-[11px]"
            value={taskId}
            onChange={(event) => {
              setTaskId(event.target.value);
              setError(null);
            }}
            placeholder="00000000-0000-0000-0000-000000000000"
          />
        </label>
        <label className="block text-xs">
          <span className="mb-1 block font-medium text-ink-2">
            Due (optional)
          </span>
          <input
            type="datetime-local"
            className="input h-9 text-xs"
            value={dueAt}
            onChange={(event) => setDueAt(event.target.value)}
          />
        </label>
        <label className="block text-xs sm:col-span-2">
          <span className="mb-1 block font-medium text-ink-2">
            Notes (optional)
          </span>
          <input
            className="input h-9 text-xs"
            value={notes}
            maxLength={1000}
            onChange={(event) => setNotes(event.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="text-[11px] text-danger sm:col-span-2">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-[11px] text-success sm:col-span-2">
            {notice}
          </p>
        )}
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className="btn btn-primary h-9 px-3 text-xs">
            <UserPlus className="h-3.5 w-3.5" />
            {busy ? "Assigning..." : "Assign task"}
          </button>
        </div>
      </form>
    </section>
  );
}

function AuditSection() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(false);
  const [events, setEvents] = useState<SystemEventRow[]>([]);
  const [eventsTotal, setEventsTotal] = useState(0);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async (offset: number) => {
    setLogsLoading(true);
    setError(null);
    try {
      const result = await listAuditLogs(offset, PAGE_SIZE);
      setLogs((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setLogsTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLogsLoading(false);
    }
  }, []);

  const loadEvents = useCallback(async (offset: number) => {
    setEventsLoading(true);
    setError(null);
    try {
      const result = await listSystemEvents(offset, PAGE_SIZE);
      setEvents((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setEventsTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void loadLogs(0);
      void loadEvents(0);
    });
    return () => {
      active = false;
    };
  }, [loadLogs, loadEvents]);

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
          <History className="h-[18px] w-[18px]" />
        </span>
        <div>
          <p className="eyebrow">Audit & observability</p>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Activity logs and system events
          </h2>
        </div>
      </div>
      {error && (
        <div className="mt-3">
          <ErrorNote
            message={error}
            onRetry={() => {
              void loadLogs(0);
              void loadEvents(0);
            }}
          />
        </div>
      )}

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <Activity className="h-3.5 w-3.5 text-brand" /> Admin activity (
            {logsTotal})
          </div>
          {logsLoading && logs.length === 0 ? (
            <LoadingRow label="Loading audit log..." />
          ) : logs.length === 0 ? (
            <div className="mt-2">
              <EmptyNote>No admin activity recorded yet.</EmptyNote>
            </div>
          ) : (
            <ul className="mt-2 space-y-2">
              {logs.map((entry) => (
                <li key={entry.id} className="card-soft p-3 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-brand">
                      {entry.action}
                    </span>
                    <span className="text-muted">
                      {entry.target_type ?? "system"}
                    </span>
                    <span className="ml-auto text-[10px] text-muted">
                      {formatCommunityDate(entry.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 break-all font-mono text-[10px] text-muted">
                    actor: {entry.actor_id}
                    {entry.target_id ? ` · target: ${entry.target_id}` : ""}
                  </p>
                  {entry.metadata &&
                    Object.keys(entry.metadata).length > 0 && (
                      <pre className="mt-1 overflow-x-auto rounded-lg bg-surface-2 p-2 text-[10px] text-ink-2">
                        {JSON.stringify(entry.metadata, null, 2)}
                      </pre>
                    )}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3">
            <LoadMoreButton
              loaded={logs.length}
              total={logsTotal}
              loading={logsLoading}
              onMore={() => void loadLogs(logs.length)}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-ink">
            <ShieldCheck className="h-3.5 w-3.5 text-brand" /> System events (
            {eventsTotal})
          </div>
          {eventsLoading && events.length === 0 ? (
            <LoadingRow label="Loading system events..." />
          ) : events.length === 0 ? (
            <div className="mt-2">
              <EmptyNote>
                No system events recorded. Browser clients cannot insert
                arbitrary rows into this table.
              </EmptyNote>
            </div>
          ) : (
            <ul className="mt-2 space-y-2">
              {events.map((event) => (
                <li key={event.id} className="card-soft p-3 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={
                        event.severity === "critical" ||
                        event.severity === "error"
                          ? "badge badge-danger"
                          : event.severity === "warning"
                            ? "badge badge-warning"
                            : "badge"
                      }
                    >
                      {event.severity}
                    </span>
                    <span className="font-mono font-semibold text-ink">
                      {event.event_code}
                    </span>
                    <span className="ml-auto text-[10px] text-muted">
                      {formatCommunityDate(event.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-2">{event.message}</p>
                  <p className="mt-1 text-[10px] text-muted">
                    source: {event.source}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3">
            <LoadMoreButton
              loaded={events.length}
              total={eventsTotal}
              loading={eventsLoading}
              onMore={() => void loadEvents(events.length)}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

type AdminTab =
  | "overview"
  | "admin-access"
  | "access-control"
  | "assignments"
  | "departments"
  | "advisors"
  | "faculty"
  | "courses"
  | "audit";

type AdminTabDef = {
  key: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

const ADMIN_TABS: AdminTabDef[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "admin-access", label: "Admin access", icon: Mail },
  { key: "access-control", label: "Access control", icon: UserCog },
  { key: "assignments", label: "Assignments", icon: ClipboardList },
  { key: "departments", label: "Departments", icon: Building2 },
  { key: "advisors", label: "Advisors", icon: UserRound },
  { key: "faculty", label: "Faculty", icon: GraduationCap },
  { key: "courses", label: "Courses", icon: BookOpen },
  { key: "audit", label: "Audit & events", icon: History },
];

type AdminCounts = {
  adminAccess: number;
  accessControl: number;
  assignments: number;
  audit: number;
};

const INITIAL_ADMIN_COUNTS: AdminCounts = {
  adminAccess: 0,
  accessControl: 0,
  assignments: 0,
  audit: 0,
};

function AdminPortalContent() {
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const { unreadCount } = useBroadcastFeed();
  const [moderators, setModerators] = useState<ModeratorSummary[]>([]);
  const [counts, setCounts] = useState<AdminCounts>(INITIAL_ADMIN_COUNTS);
  const [moderatorsError, setModeratorsError] = useState<string | null>(null);
  const [countsError, setCountsError] = useState<string | null>(null);

  const refreshModerators = useCallback(async () => {
    setModeratorsError(null);
    try {
      const result = await adminListModerators(0, 100);
      setModerators(result.items);
    } catch (caught) {
      captureError(caught);
      setModeratorsError(friendlyError(caught));
    }
  }, []);

  const refreshCounts = useCallback(async () => {
    setCountsError(null);
    try {
      const [access, invites, metrics] = await Promise.all([
        adminListAdminAccess(),
        adminListModeratorInvites(),
        getDashboardMetrics(),
      ]);
      setCounts({
        adminAccess: access.filter((entry) => !entry.is_confirmed).length,
        accessControl: invites.length,
        assignments: Number(metrics.assignments.open),
        audit:
          Number(metrics.system_events_7d.error ?? 0) +
          Number(metrics.system_events_7d.critical ?? 0),
      });
    } catch (caught) {
      captureError(caught);
      setCountsError(friendlyError(caught));
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void refreshModerators();
      void refreshCounts();
    });
    return () => {
      active = false;
    };
  }, [refreshModerators, refreshCounts]);

  return (
    <div className="space-y-5">
      <section className="card p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
            <ShieldCheck className="h-[18px] w-[18px]" />
          </span>
          <div>
            <p className="eyebrow">Platform owner</p>
            <h2 className="text-base font-semibold tracking-tight text-ink">
              Owner console
            </h2>
          </div>
        </div>
        <p className="mt-2 max-w-3xl text-[11px] leading-5 text-muted">
          Admin/owner access is managed by allowlisted Google emails. Add other
          admins and create non-IUB moderators with explicit task access below;
          every change is audited. Post official ideas and comments from the
          Moderator portal&apos;s Portal posting section. Keep this URL private.
        </p>
      </section>

      <div
        className="flex flex-wrap gap-2"
        role="tablist"
        aria-label="Admin sections"
      >
        {ADMIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          const badge =
            tab.key === "overview"
              ? unreadCount
              : tab.key === "admin-access"
                ? counts.adminAccess
                : tab.key === "access-control"
                  ? counts.accessControl
                  : tab.key === "assignments"
                    ? counts.assignments
                    : tab.key === "audit"
                      ? counts.audit
                      : 0;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.key);
                void refreshCounts();
              }}
              className={cn(
                "focus-ring inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition",
                active
                  ? "border-brand bg-brand-soft text-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
              {badge > 0 && (
                <span className="grid min-h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-semibold leading-4 text-white">
                  {badge > 99 ? "99+" : badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {moderatorsError && (
        <ErrorNote
          message={moderatorsError}
          onRetry={() => void refreshModerators()}
        />
      )}
      {countsError && (
        <ErrorNote
          message={countsError}
          onRetry={() => void refreshCounts()}
        />
      )}

      {activeTab === "overview" && (
        <div className="space-y-5">
          <DashboardSection />
          <BroadcastCenter />
        </div>
      )}
      {activeTab === "admin-access" && (
        <AdminAccessManager onChanged={() => void refreshCounts()} />
      )}
      {activeTab === "access-control" && (
        <UserManagement
          onModeratorsChanged={() => {
            void refreshModerators();
            void refreshCounts();
          }}
        />
      )}
      {activeTab === "assignments" && (
        <AssignmentManager
          moderators={moderators}
          onChanged={() => void refreshCounts()}
        />
      )}
      {activeTab === "departments" && <DepartmentManager />}
      {activeTab === "advisors" && <AdvisorManager />}
      {activeTab === "faculty" && <FacultyManager />}
      {activeTab === "courses" && <CourseManager />}
      {activeTab === "audit" && <AuditSection />}
    </div>
  );
}

export function AdminPortal() {
  const { access } = useAuth();
  if (!isOwner(access)) return <DeniedCard />;
  return <AdminPortalContent />;
}
