"use client";

import { useEffect, useState } from "react";

export const STORAGE_KEYS = {
  grades: "iubgenex-grades-v1",
  attendance: "iubgenex-attendance-v1",
  calc: "iubgenex-calc-v1",
  feedback: "iubgenex-feedback-v1",
  irasBundle: "iubgenex-iras-import-v1",
  irasImportedAt: "iubgenex-iras-imported-at-v1",
  irasOnboarding: "iubgenex-iras-onboarding-v2",
  routinePlans: "iubgenex-course-plans-v1",
  routinePlansInitialized: "iubgenex-course-plans-initialized-v1",
  adviceRetakes: "iubgenex-advice-retake-selections-v1",
  routinePlanNames: "iubgenex-course-plan-names-v1",
  routineSectionChoices: "iubgenex-course-section-choices-v1",
  routineSelectedCourses: "iubgenex-course-planning-selected-courses-v1",
  theme: "iubgenex-theme",
} as const;

const STORAGE_UPDATED_EVENT = "iubgenex:storage-updated";

export function notifyStoredStateUpdated(key: string): void {
  window.dispatchEvent(
    new CustomEvent(STORAGE_UPDATED_EVENT, { detail: { key } }),
  );
}

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function clearAllAppData(): void {
  try {
    for (const key of Object.values(STORAGE_KEYS)) {
      if (key === STORAGE_KEYS.theme) continue;
      window.localStorage.removeItem(key);
    }
  } catch {
    // Storage can be unavailable in private contexts; ignore.
  }
}

export function useStoredState<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(fallback);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = readStorage<T>(key, fallback);
    // Hydration-safe load: server renders fallback, client upgrades to saved data.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValue(stored);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    try {
      const serialized = JSON.stringify(value);
      if (window.localStorage.getItem(key) === serialized) return;
      window.localStorage.setItem(key, serialized);
      notifyStoredStateUpdated(key);
    } catch {
      // Storage full or blocked: the app still works for this tab.
    }
  }, [key, value, ready]);

  useEffect(() => {
    if (!ready) return;

    function syncFromStorage(updatedKey: string | null) {
      if (updatedKey !== key) return;
      setValue(readStorage<T>(key, fallback));
    }

    function handleStorage(event: StorageEvent) {
      syncFromStorage(event.key);
    }

    function handleSameTabUpdate(event: Event) {
      const updatedKey = (event as CustomEvent<{ key?: string }>).detail?.key;
      syncFromStorage(updatedKey ?? null);
    }

    window.addEventListener("storage", handleStorage);
    window.addEventListener(STORAGE_UPDATED_EVENT, handleSameTabUpdate);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(STORAGE_UPDATED_EVENT, handleSameTabUpdate);
    };
  }, [fallback, key, ready]);

  return [value, setValue, ready] as const;
}
