import {
  buildIrasGradeCandidates,
  parseIrasBridgeBundle,
  replaceIrasGrades,
  summarizeIrasBundle,
  type IrasBridgeBundle,
} from "./iras";
import { notifyStoredStateUpdated, STORAGE_KEYS } from "./storage";

export const IRAS_EXTENSION_EMPTY_MESSAGE =
  "The extension is installed, but no IRAS data is synced yet. Open the extension popup and choose Sync from IRAS first.";

export const IRAS_EXTENSION_UNAVAILABLE_MESSAGE =
  "Extension not detected. Install or reload IUB Genex Bridge, refresh this page, then try again.";

export type EvaluatedIrasBundle =
  | {
      status: "ok";
      bundle: IrasBridgeBundle;
      warnings: string[];
      rowCount: number;
    }
  | { status: "empty"; message: string }
  | { status: "invalid"; message: string };

export type ExtensionSyncResponse =
  | { status: "ok"; bundle: IrasBridgeBundle; warnings: string[] }
  | { status: "empty"; message: string }
  | { status: "invalid"; message: string }
  | { status: "unavailable"; message: string };

export type ApplyIrasBundleResult =
  | {
      status: "saved";
      bundle: IrasBridgeBundle;
      importedAt: string;
      warnings: string[];
    }
  | { status: "up-to-date"; bundle: IrasBridgeBundle }
  | { status: "older"; bundle: IrasBridgeBundle }
  | { status: "empty"; message: string }
  | { status: "invalid"; message: string }
  | { status: "storage-error"; message: string };

function countIrasRows(bundle: IrasBridgeBundle): number {
  const summary = summarizeIrasBundle(bundle);
  return (
    summary.offeredSections +
    summary.registeredCourses +
    summary.catalogueRows +
    summary.courseGroupCreditRows +
    summary.prerequisiteRows +
    summary.catalogCourses
  );
}

export function evaluateIrasBridgeBundle(
  input: unknown,
): EvaluatedIrasBundle {
  const result = parseIrasBridgeBundle(input);
  if (!result.ok) {
    return {
      status: "invalid",
      message:
        "The extension returned data that did not pass validation. Try syncing again.",
    };
  }

  const rowCount = countIrasRows(result.bundle);
  if (rowCount === 0) {
    return { status: "empty", message: IRAS_EXTENSION_EMPTY_MESSAGE };
  }

  return {
    status: "ok",
    bundle: result.bundle,
    warnings: result.warnings,
    rowCount,
  };
}

export function compareCapturedAt(
  incoming: string,
  existing: string | null | undefined,
): "newer" | "same" | "older" {
  if (!existing) return "newer";
  if (incoming === existing) return "same";
  const incomingTime = Date.parse(incoming);
  const existingTime = Date.parse(existing);
  if (Number.isFinite(incomingTime) && Number.isFinite(existingTime)) {
    if (incomingTime > existingTime) return "newer";
    if (incomingTime < existingTime) return "older";
    return "same";
  }
  return "newer";
}

/**
 * Save a validated, non-empty extension bundle to this browser only. Existing
 * snapshots are never replaced by an equal or older capture, and empty data
 * never updates the saved bundle or the import timestamp.
 */
export function applyIrasBridgeBundle(
  input: unknown,
  existingCapturedAt?: string | null,
): ApplyIrasBundleResult {
  const evaluated = evaluateIrasBridgeBundle(input);
  if (evaluated.status !== "ok") return evaluated;

  const { bundle, warnings } = evaluated;
  if (existingCapturedAt) {
    const comparison = compareCapturedAt(bundle.capturedAt, existingCapturedAt);
    if (comparison === "same") return { status: "up-to-date", bundle };
    if (comparison === "older") return { status: "older", bundle };
  }

  if (typeof window === "undefined") {
    return {
      status: "storage-error",
      message:
        "This browser could not save the IRAS snapshot. Check that site storage is enabled, then try again.",
    };
  }

  const importedAt = new Date().toISOString();
  try {
    const gradeBuild = buildIrasGradeCandidates(bundle);
    const grades = replaceIrasGrades(gradeBuild.candidates);
    window.localStorage.setItem(
      STORAGE_KEYS.irasBundle,
      JSON.stringify(bundle),
    );
    window.localStorage.setItem(
      STORAGE_KEYS.irasImportedAt,
      JSON.stringify(importedAt),
    );
    window.localStorage.setItem(STORAGE_KEYS.grades, JSON.stringify(grades));
  } catch {
    return {
      status: "storage-error",
      message:
        "This browser could not save the IRAS snapshot. Check that site storage is enabled, then try again.",
    };
  }

  notifyStoredStateUpdated(STORAGE_KEYS.irasBundle);
  notifyStoredStateUpdated(STORAGE_KEYS.irasImportedAt);
  notifyStoredStateUpdated(STORAGE_KEYS.grades);
  return { status: "saved", bundle, importedAt, warnings };
}

function createRequestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Ask the optional Bridge content script for its latest sanitized snapshot.
 * This only uses same-origin window.postMessage; no network request is made.
 */
export function requestIrasBridgeBundle(options?: {
  timeoutMs?: number;
}): Promise<ExtensionSyncResponse> {
  if (typeof window === "undefined") {
    return Promise.resolve({
      status: "unavailable",
      message: IRAS_EXTENSION_UNAVAILABLE_MESSAGE,
    });
  }

  const timeoutMs = options?.timeoutMs ?? 2500;
  const requestId = createRequestId();
  const origin = window.location.origin;

  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;

    function finish(result: ExtensionSyncResponse) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener("message", handleMessage);
      resolve(result);
    }

    function handleMessage(event: MessageEvent) {
      if (event.source !== window || event.origin !== origin) return;
      const data = event.data as
        | {
            source?: string;
            type?: string;
            requestId?: string;
            ok?: boolean;
            empty?: boolean;
            unavailable?: boolean;
            bundle?: unknown;
            error?: string;
          }
        | null;
      if (
        !data ||
        data.source !== "iub-genex-bridge" ||
        data.type !== "iras-bridge-response" ||
        data.requestId !== requestId
      ) {
        return;
      }

      if (data.unavailable) {
        finish({
          status: "unavailable",
          message:
            data.error ??
            "The extension was reloaded or updated. Refresh this page to reconnect, then try again.",
        });
        return;
      }

      if (!data.ok || !data.bundle) {
        if (data.empty) {
          finish({
            status: "empty",
            message: data.error ?? IRAS_EXTENSION_EMPTY_MESSAGE,
          });
        } else {
          finish({
            status: "unavailable",
            message:
              data.error ??
              "The extension did not return IRAS data. Refresh this page and try again.",
          });
        }
        return;
      }

      const evaluated = evaluateIrasBridgeBundle(data.bundle);
      if (evaluated.status === "ok") {
        finish({
          status: "ok",
          bundle: evaluated.bundle,
          warnings: evaluated.warnings,
        });
      } else if (evaluated.status === "empty") {
        finish({ status: "empty", message: evaluated.message });
      } else {
        finish({ status: "invalid", message: evaluated.message });
      }
    }

    window.addEventListener("message", handleMessage);
    timer = window.setTimeout(() => {
      finish({
        status: "unavailable",
        message: IRAS_EXTENSION_UNAVAILABLE_MESSAGE,
      });
    }, timeoutMs);
    window.postMessage(
      {
        source: "iub-genex-app",
        type: "iras-bridge-request",
        requestId,
      },
      origin,
    );
  });
}
