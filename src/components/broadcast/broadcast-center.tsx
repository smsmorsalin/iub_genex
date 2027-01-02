"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Bell,
  CheckCheck,
  Megaphone,
  RefreshCw,
  Send,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useAuth } from "@/components/auth/auth-provider";
import { canSendBroadcasts } from "@/lib/auth/permissions";
import { captureError } from "@/lib/monitoring";
import { friendlyError } from "@/lib/supabase/errors";
import {
  BROADCAST_AUDIENCES,
  listMyBroadcasts,
  listSentBroadcasts,
  markBroadcastRead,
  sendBroadcast,
  type BroadcastAudience,
  type MyBroadcast,
  type SentBroadcast,
} from "@/lib/services/broadcasts";
import {
  listMyNotifications,
  markNotificationRead,
  type AccountNotification,
} from "@/lib/services/notifications";
import { formatCommunityDate, LoadingRow, ErrorNote } from "@/components/community/community-ui";

function audienceLabel(value: BroadcastAudience): string {
  return (
    BROADCAST_AUDIENCES.find((item) => item.value === value)?.label ?? value
  );
}

type BroadcastFeedValue = {
  items: MyBroadcast[];
  notifications: AccountNotification[];
  loading: boolean;
  error: string | null;
  markingId: string | null;
  notificationMarkingId: string | null;
  unreadCount: number;
  load: () => Promise<void>;
  markRead: (item: MyBroadcast) => Promise<void>;
  markNotificationRead: (item: AccountNotification) => Promise<void>;
};

const BROADCAST_REFRESH_INTERVAL_MS = 30_000;

const BroadcastFeedContext = createContext<BroadcastFeedValue | null>(null);

/**
 * Shared broadcast notification state so the header bell, portal overview
 * cards, and unread tab badges stay in sync immediately after reading or
 * sending a broadcast.
 */
export function BroadcastFeedProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const [items, setItems] = useState<MyBroadcast[]>([]);
  const [notifications, setNotifications] = useState<AccountNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [notificationMarkingId, setNotificationMarkingId] = useState<
    string | null
  >(null);
  const authenticated = status === "authenticated";
  const userId = user?.id ?? null;

  const load = useCallback(async () => {
    if (!authenticated || !userId) {
      setItems([]);
      setNotifications([]);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [broadcasts, accountNotifications] = await Promise.all([
        listMyBroadcasts(50),
        listMyNotifications(50),
      ]);
      setItems(broadcasts);
      setNotifications(accountNotifications);
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setLoading(false);
    }
  }, [authenticated, userId]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void load();
    });
    const intervalId =
      authenticated && userId
        ? window.setInterval(() => {
            if (active && document.visibilityState === "visible") void load();
          }, BROADCAST_REFRESH_INTERVAL_MS)
        : null;
    return () => {
      active = false;
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [load, authenticated, userId]);

  const markRead = useCallback(async (item: MyBroadcast) => {
    if (item.is_read) return;
    setMarkingId(item.id);
    setError(null);
    try {
      await markBroadcastRead(item.id);
      const readAt = new Date().toISOString();
      setItems((current) =>
        current.map((row) =>
          row.id === item.id ? { ...row, is_read: true, read_at: readAt } : row,
        ),
      );
    } catch (caught) {
      captureError(caught);
      setError(friendlyError(caught));
    } finally {
      setMarkingId(null);
    }
  }, []);

  const markNotificationReadItem = useCallback(
    async (item: AccountNotification) => {
      if (item.is_read) return;
      setNotificationMarkingId(item.id);
      setError(null);
      try {
        await markNotificationRead(item.id);
        const readAt = new Date().toISOString();
        setNotifications((current) =>
          current.map((row) =>
            row.id === item.id
              ? { ...row, is_read: true, read_at: readAt }
              : row,
          ),
        );
      } catch (caught) {
        captureError(caught);
        setError(friendlyError(caught));
      } finally {
        setNotificationMarkingId(null);
      }
    },
    [],
  );

  const unreadCount = useMemo(
    () =>
      items.filter((item) => !item.is_read).length +
      notifications.filter((item) => !item.is_read).length,
    [items, notifications],
  );

  const value = useMemo<BroadcastFeedValue>(
    () => ({
      items,
      notifications,
      loading,
      error,
      markingId,
      notificationMarkingId,
      unreadCount,
      load,
      markRead,
      markNotificationRead: markNotificationReadItem,
    }),
    [
      items,
      notifications,
      loading,
      error,
      markingId,
      notificationMarkingId,
      unreadCount,
      load,
      markRead,
      markNotificationReadItem,
    ],
  );

  return (
    <BroadcastFeedContext.Provider value={value}>
      {children}
    </BroadcastFeedContext.Provider>
  );
}

export function useBroadcastFeed(): BroadcastFeedValue {
  const context = useContext(BroadcastFeedContext);
  if (!context) {
    throw new Error(
      "useBroadcastFeed must be used within a BroadcastFeedProvider",
    );
  }
  return context;
}

function AccountNotificationList({
  items,
  loading,
  error,
  markingId,
  onMarkRead,
  onRefresh,
}: {
  items: AccountNotification[];
  loading: boolean;
  error: string | null;
  markingId: string | null;
  onMarkRead: (item: AccountNotification) => void;
  onRefresh: () => void;
}) {
  const unread = items.filter((item) => !item.is_read).length;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ink">
          Account notifications {unread > 0 ? `(${unread} unread)` : ""}
        </p>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Refresh account notifications"
          className="btn btn-ghost h-7 px-2 text-[11px]"
        >
          <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
          Refresh
        </button>
      </div>
      {error && (
        <div className="mt-2">
          <ErrorNote message={error} onRetry={onRefresh} />
        </div>
      )}
      {loading && items.length === 0 ? (
        <LoadingRow label="Loading account notifications..." />
      ) : items.length === 0 ? (
        <p className="mt-2 text-[11px] text-muted">
          No account notifications yet. Moderation updates, including post
          removals, appear here.
        </p>
      ) : (
        <ul className="mt-2 max-h-80 space-y-2 overflow-y-auto pr-1">
          {items.map((item) => {
            const unreadRow = !item.is_read;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onMarkRead(item)}
                  disabled={markingId === item.id}
                  aria-label={
                    unreadRow
                      ? `Mark notification "${item.title}" as read`
                      : `Notification "${item.title}" (already read)`
                  }
                  className={cn(
                    "focus-ring w-full rounded-xl border p-3 text-left transition",
                    unreadRow
                      ? "border-brand/35 bg-brand-soft/50 hover:border-brand/60"
                      : "border-line bg-surface-2/40 opacity-75 hover:opacity-100",
                  )}
                >
                  <div className="flex items-start gap-2">
                    <span
                      className={cn(
                        "mt-1 h-2 w-2 shrink-0 rounded-full",
                        unreadRow ? "bg-danger" : "bg-transparent",
                      )}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-xs",
                          unreadRow
                            ? "font-semibold text-ink"
                            : "font-medium text-ink-2",
                        )}
                      >
                        {item.title}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-[11px] leading-5 text-ink-2">
                        {item.body}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                        <span className="badge px-1.5 py-0 text-[9px]">
                          {item.kind === "moderation" ? "Moderation" : "System"}
                        </span>
                        <span>{formatCommunityDate(item.created_at)}</span>
                        <span
                          className={cn(
                            "ml-auto inline-flex items-center gap-1",
                            unreadRow ? "text-danger" : "text-success",
                          )}
                        >
                          {unreadRow ? "Unread" : (
                            <>
                              <CheckCheck className="h-3 w-3" /> Read
                            </>
                          )}
                        </span>
                      </p>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function BroadcastList({
  items,
  loading,
  error,
  markingId,
  onMarkRead,
  onRefresh,
}: {
  items: MyBroadcast[];
  loading: boolean;
  error: string | null;
  markingId: string | null;
  onMarkRead: (item: MyBroadcast) => void;
  onRefresh: () => void;
}) {
  const unread = items.filter((item) => !item.is_read).length;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ink">
          Broadcast notifications {unread > 0 ? `(${unread} unread)` : ""}
        </p>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Refresh broadcasts"
          className="btn btn-ghost h-7 px-2 text-[11px]"
        >
          <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
          Refresh
        </button>
      </div>
      {error && (
        <div className="mt-2">
          <ErrorNote message={error} onRetry={onRefresh} />
        </div>
      )}
      {loading && items.length === 0 ? (
        <LoadingRow label="Loading broadcasts..." />
      ) : items.length === 0 ? (
        <p className="mt-2 text-[11px] text-muted">
          No broadcast messages for your account yet.
        </p>
      ) : (
        <ul className="mt-2 max-h-80 space-y-2 overflow-y-auto pr-1">
          {items.map((item) => {
            const unreadRow = !item.is_read;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onMarkRead(item)}
                  disabled={markingId === item.id}
                  aria-label={
                    unreadRow
                      ? `Mark broadcast "${item.title}" as read`
                      : `Broadcast "${item.title}" (already read)`
                  }
                  className={cn(
                    "focus-ring w-full rounded-xl border p-3 text-left transition",
                    unreadRow
                      ? "border-brand/35 bg-brand-soft/50 hover:border-brand/60"
                      : "border-line bg-surface-2/40 opacity-75 hover:opacity-100",
                  )}
                >
                  <div className="flex items-start gap-2">
                    <span
                      className={cn(
                        "mt-1 h-2 w-2 shrink-0 rounded-full",
                        unreadRow ? "bg-danger" : "bg-transparent",
                      )}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-xs",
                          unreadRow
                            ? "font-semibold text-ink"
                            : "font-medium text-ink-2",
                        )}
                      >
                        {item.title}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-[11px] leading-5 text-ink-2">
                        {item.body}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                        <span className="badge px-1.5 py-0 text-[9px]">
                          {audienceLabel(item.audience)}
                        </span>
                        <span>
                          {item.sender_role === "admin" ? "Admin" : "Moderator"}
                        </span>
                        <span>· {formatCommunityDate(item.created_at)}</span>
                        <span
                          className={cn(
                            "ml-auto inline-flex items-center gap-1",
                            unreadRow ? "text-danger" : "text-success",
                          )}
                        >
                          {unreadRow ? "Unread" : (
                            <>
                              <CheckCheck className="h-3 w-3" /> Read
                            </>
                          )}
                        </span>
                      </p>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function BroadcastBell() {
  const {
    items,
    notifications,
    loading,
    error,
    markingId,
    notificationMarkingId,
    unreadCount,
    load,
    markRead,
    markNotificationRead,
  } = useBroadcastFeed();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        aria-expanded={open}
        className="btn btn-secondary relative h-9 w-9 p-0"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid min-h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[9px] font-semibold leading-4 text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 cursor-default"
          />
          <div
            role="dialog"
            aria-label="Notifications"
            className="card absolute right-0 top-full z-50 mt-2 w-[min(390px,calc(100vw-2rem))] space-y-4 p-3 shadow-xl"
          >
            <AccountNotificationList
              items={notifications}
              loading={loading}
              error={error}
              markingId={notificationMarkingId}
              onMarkRead={(item) => void markNotificationRead(item)}
              onRefresh={() => void load()}
            />
            <BroadcastList
              items={items}
              loading={loading}
              error={null}
              markingId={markingId}
              onMarkRead={(item) => void markRead(item)}
              onRefresh={() => void load()}
            />
          </div>
        </>
      )}
    </div>
  );
}

export function BroadcastCenter({ className }: { className?: string }) {
  const { access } = useAuth();
  const canSend = canSendBroadcasts(access);
  const {
    items,
    notifications,
    loading,
    error,
    markingId,
    notificationMarkingId,
    load,
    markRead,
    markNotificationRead,
  } = useBroadcastFeed();
  const [sent, setSent] = useState<SentBroadcast[]>([]);
  const [sentLoading, setSentLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<BroadcastAudience>("all");
  const [sendBusy, setSendBusy] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendNotice, setSendNotice] = useState<string | null>(null);

  const loadSent = useCallback(async () => {
    if (!canSend) return;
    setSentLoading(true);
    try {
      setSent(await listSentBroadcasts(25));
    } catch (caught) {
      captureError(caught);
    } finally {
      setSentLoading(false);
    }
  }, [canSend]);

  useEffect(() => {
    if (!canSend) return;
    let active = true;
    queueMicrotask(() => {
      if (active) void loadSent();
    });
    return () => {
      active = false;
    };
  }, [canSend, loadSent]);

  async function handleSend(event: FormEvent) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (trimmedTitle.length < 3 || trimmedTitle.length > 120) {
      setSendError("Title must be 3-120 characters.");
      setSendNotice(null);
      return;
    }
    if (trimmedBody.length < 1 || trimmedBody.length > 2000) {
      setSendError("Message must be 1-2000 characters.");
      setSendNotice(null);
      return;
    }
    setSendBusy(true);
    setSendError(null);
    setSendNotice(null);
    try {
      await sendBroadcast({
        title: trimmedTitle,
        body: trimmedBody,
        audience,
      });
      setTitle("");
      setBody("");
      setSendNotice(
        `Broadcast sent to ${audienceLabel(audience)}.`,
      );
      await Promise.all([loadSent(), load()]);
    } catch (caught) {
      captureError(caught);
      setSendError(friendlyError(caught));
    } finally {
      setSendBusy(false);
    }
  }

  return (
    <section className={cn("card p-5 sm:p-6", className)}>
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
          <Megaphone className="h-[18px] w-[18px]" />
        </span>
        <div>
          <p className="eyebrow">Broadcasts</p>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Notifications & announcements
          </h2>
        </div>
      </div>
      <div
        className={cn(
          "mt-4 grid gap-5",
          canSend && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]",
        )}
      >
        <div className="space-y-5">
          <AccountNotificationList
            items={notifications}
            loading={loading}
            error={null}
            markingId={notificationMarkingId}
            onMarkRead={(item) => void markNotificationRead(item)}
            onRefresh={() => void load()}
          />
          <BroadcastList
            items={items}
            loading={loading}
            error={error}
            markingId={markingId}
            onMarkRead={(item) => void markRead(item)}
            onRefresh={() => void load()}
          />
        </div>
        {canSend && (
          <div className="space-y-4">
            <form
              onSubmit={handleSend}
              className="rounded-xl border border-line bg-surface-2/60 p-3.5"
            >
              <p className="text-xs font-semibold text-ink">
                Send a broadcast
              </p>
              <p className="mt-1 text-[11px] leading-5 text-muted">
                Choose exactly who receives this message. Recipients see it in
                their notification bell and mark it read when opened.
              </p>
              <label className="mt-3 block text-[11px] text-muted">
                Recipients
                <select
                  className="input mt-1 h-9 text-xs"
                  value={audience}
                  onChange={(event) => {
                    setAudience(event.target.value as BroadcastAudience);
                    setSendError(null);
                    setSendNotice(null);
                  }}
                >
                  {BROADCAST_AUDIENCES.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label} — {option.description}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mt-3 block text-[11px] text-muted">
                Title
                <input
                  className="input mt-1 h-9 text-xs"
                  value={title}
                  maxLength={120}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setSendError(null);
                    setSendNotice(null);
                  }}
                  placeholder="Short announcement title"
                />
              </label>
              <label className="mt-3 block text-[11px] text-muted">
                Message
                <textarea
                  className="input mt-1 min-h-24 py-2 text-xs"
                  value={body}
                  maxLength={2000}
                  onChange={(event) => {
                    setBody(event.target.value);
                    setSendError(null);
                    setSendNotice(null);
                  }}
                  placeholder="Write the broadcast message..."
                />
              </label>
              {sendError && (
                <p role="alert" className="mt-2 text-[11px] text-danger">
                  {sendError}
                </p>
              )}
              {sendNotice && (
                <p role="status" className="mt-2 text-[11px] text-success">
                  {sendNotice}
                </p>
              )}
              <button
                type="submit"
                disabled={sendBusy}
                className="btn btn-primary mt-3 h-9 px-3 text-xs"
              >
                <Send className="h-3.5 w-3.5" />
                {sendBusy ? "Sending..." : "Send broadcast"}
              </button>
            </form>

            <div>
              <p className="text-xs font-semibold text-ink">
                Sent by you {sent.length > 0 ? `(${sent.length})` : ""}
              </p>
              {sentLoading && sent.length === 0 ? (
                <LoadingRow label="Loading sent broadcasts..." />
              ) : sent.length === 0 ? (
                <p className="mt-2 text-[11px] text-muted">
                  You have not sent any broadcasts yet.
                </p>
              ) : (
                <ul className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1">
                  {sent.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl border border-line bg-surface-2/40 p-2.5 text-[11px]"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-ink">
                          {item.title}
                        </span>
                        <span className="badge px-1.5 py-0 text-[9px]">
                          {audienceLabel(item.audience)}
                        </span>
                        <span className="ml-auto text-[10px] text-muted">
                          {item.read_count} read
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-line leading-5 text-ink-2">
                        {item.body}
                      </p>
                      <p className="mt-1 text-[10px] text-muted">
                        {formatCommunityDate(item.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
