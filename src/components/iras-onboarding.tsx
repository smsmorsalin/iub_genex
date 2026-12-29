"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

export function IrasOnboarding() {
  const router = useRouter();
  const [storedBundle] = useStoredState(STORAGE_KEYS.irasBundle, null);
  const [dismissed, setDismissed, ready] = useStoredState(
    STORAGE_KEYS.irasOnboarding,
    false,
  );
  const [showNoIrasWarning, setShowNoIrasWarning] = useState(false);

  if (!ready || storedBundle || dismissed) return null;

  function startImport() {
    setDismissed(true);
    router.push("/import?start=1");
  }

  function continueWithoutIras() {
    setDismissed(true);
    setShowNoIrasWarning(false);
    router.push("/");
  }

  return (
    <div
      className="fixed inset-0 z-[100] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="iras-welcome-title"
    >
      <section className="card w-full max-w-lg animate-in p-6 shadow-2xl sm:p-7">
        {showNoIrasWarning ? (
          <>
            <p className="eyebrow">Continue without IRAS</p>
            <h2
              id="iras-welcome-title"
              className="mt-1 text-xl font-semibold tracking-tight text-ink"
            >
              What won&apos;t be available
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              You can still enter grades and attendance manually and use the
              CGPA calculator. Without IRAS data, you won&apos;t get live
              offered courses for Routine, imported registered-course
              attendance, or catalogue-based advisor information.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNoIrasWarning(false)}
                className="btn btn-secondary"
              >
                Go back
              </button>
              <button
                type="button"
                onClick={continueWithoutIras}
                className="btn btn-primary"
              >
                Continue to dashboard
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="eyebrow">Welcome to IUB Genex</p>
            <h2
              id="iras-welcome-title"
              className="mt-1 text-xl font-semibold tracking-tight text-ink"
            >
              Start with your IRAS data
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Import your own data for live course planning. Your IRAS password
              is never entered on the IUB Genex website.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={startImport}
                className="btn btn-primary justify-center"
              >
                <Upload className="h-4 w-4" />
                Import IRAS data
              </button>
              <button
                type="button"
                onClick={() => setShowNoIrasWarning(true)}
                className="btn btn-secondary justify-center"
              >
                Continue without IRAS data
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
