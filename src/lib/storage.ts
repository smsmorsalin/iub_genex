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
  irasSetupProgress: "iubgenex-iras-setup-progress-v1",
  routinePlans: "iubgenex-course-plans-v1",
  routinePlansInitialized: "iubgenex-course-plans-initialized-v1",
  adviceRetakes: "iubgenex-advice-retake-selections-v1",
  routinePlanNames: "iubgenex-course-plan-names-v1",
  routineSectionChoices: "iubgenex-course-section-choices-v1",
  routineSelectedCourses: "iubgenex-course-planning-selected-courses-v1",
  theme: "iubgenex-theme",
} as const;

export const IRAS_BUNDLE_UPDATED_EVENT = "iub-genex:iras-bundle-updated";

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
    window.dispatchEvent(
      new CustomEvent(IRAS_BUNDLE_UPDATED_EVENT, { detail: null }),
    );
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
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage full or blocked: the app still works for this tab.
    }
  }, [key, value, ready]);

  return [value, setValue, ready] as const;
}
