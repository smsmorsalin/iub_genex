type SentryModule = typeof import("@sentry/browser");
type SentryEvent = Parameters<
  NonNullable<NonNullable<Parameters<SentryModule["init"]>[0]>["beforeSend"]>
>[0];

let monitoringStarted = false;
let sentryModule: SentryModule | null = null;

const SENSITIVE_KEY_PATTERN =
  /token|password|secret|authorization|cookie|email|review|body|message|subject|draft|form/i;

const EMAIL_PATTERN = /[^\s@<>()[\]{}"']+@[^\s@<>()[\]{}"']+/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const SUPABASE_KEY_PATTERN = /\bsb_(?:secret|publishable)_[A-Za-z0-9._-]+/gi;
const KEY_VALUE_SECRET_PATTERN =
  /\b(access_token|refresh_token|id_token|password|api[_-]?key|secret)=([^&\s]+)/gi;

export function scrubSensitiveText(input: string): string {
  return input
    .replace(BEARER_PATTERN, "Bearer [redacted]")
    .replace(JWT_PATTERN, "[redacted-jwt]")
    .replace(SUPABASE_KEY_PATTERN, "[redacted-key]")
    .replace(EMAIL_PATTERN, "[redacted-email]")
    .replace(KEY_VALUE_SECRET_PATTERN, "$1=[redacted]");
}

function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[redacted]";
  if (typeof value === "string") return scrubSensitiveText(value);
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => scrubValue(item, depth + 1));
  }
  const result: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      result[key] = "[redacted]";
    } else {
      result[key] = scrubValue(entry, depth + 1);
    }
  }
  return result;
}

/**
 * Redact PII/secrets from a Sentry event before it leaves the browser.
 * Request bodies, cookies, headers, emails, tokens, and user-written content
 * must never reach monitoring logs.
 */
export function scrubMonitoringEvent<T extends SentryEvent>(event: T): T {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.query_string;
    if (event.request.url) {
      event.request.url = scrubSensitiveText(event.request.url);
    }
  }
  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
    delete event.user.username;
    if (event.user.id) {
      event.user.id = scrubSensitiveText(String(event.user.id));
    }
  }
  if (event.message) {
    event.message = scrubSensitiveText(event.message);
  }
  if (event.logentry?.message) {
    event.logentry.message = scrubSensitiveText(event.logentry.message);
  }
  if (event.exception?.values) {
    event.exception.values = event.exception.values.map((exception) => ({
      ...exception,
      value: exception.value
        ? scrubSensitiveText(exception.value)
        : exception.value,
    }));
  }
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => ({
      ...crumb,
      message: crumb.message
        ? scrubSensitiveText(crumb.message)
        : crumb.message,
      data: crumb.data
        ? (scrubValue(crumb.data) as Record<string, unknown>)
        : undefined,
    }));
  }
  if (event.extra) {
    event.extra = scrubValue(event.extra) as Record<string, unknown>;
  }
  if (event.contexts) {
    event.contexts = scrubValue(event.contexts) as typeof event.contexts;
  }
  if (event.tags) {
    event.tags = scrubValue(event.tags) as typeof event.tags;
  }
  return event;
}

/**
 * Optional Sentry browser integration. Disabled unless NEXT_PUBLIC_SENTRY_DSN is set.
 * Configured to avoid sending cookies, request bodies, auth tokens, or user emails.
 */
export function initMonitoring(): void {
  if (monitoringStarted || typeof window === "undefined") return;
  monitoringStarted = true;
  const dsn = (process.env.NEXT_PUBLIC_SENTRY_DSN ?? "").trim();
  if (!dsn) return;

  void import("@sentry/browser")
    .then((Sentry) => {
      Sentry.init({
        dsn,
        tracesSampleRate: 0,
        beforeSend(event) {
          return scrubMonitoringEvent(event);
        },
      });
      sentryModule = Sentry;
      window.addEventListener("error", (event) => {
        if (event.error instanceof Error) {
          Sentry.captureException(event.error);
        }
      });
      window.addEventListener("unhandledrejection", (event) => {
        Sentry.captureException(event.reason);
      });
    })
    .catch(() => {
      // Monitoring is optional; never break the app or log the DSN.
    });
}

export function captureError(error: unknown): void {
  if (!sentryModule) return;
  sentryModule.captureException(error);
}
