"use client";

import { Download, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ThemeSegmented } from "@/components/theme";
import {
  STORAGE_KEYS,
  clearAllAppData,
  readStorage,
} from "@/lib/storage";
import { DEFAULT_ATTENDANCE, DEFAULT_COURSES } from "@/lib/sample-data";
import type { AttendanceRecord } from "@/lib/attendance";
import type { CourseRecord } from "@/lib/grades";
import type { FeedbackEntry } from "@/lib/feedback";
import { OWNER_PORTFOLIO_URL } from "@/lib/site";

const PRIVACY_POINTS = [
  "The IUB Genex web app never receives IRAS passwords, cookies, or tokens. The optional local extension can sign in to IRAS for your own account from its popup; credentials and tokens stay in extension memory only for that request, are never stored or logged, and go only to iras.iub.edu.bd.",
  "Never fetch another student's data.",
  "Do not collect NID, family, address, income, or payment data.",
  "Use made-up data in code, tests, demos, and Git.",
  "CGPA and other academic math stays deterministic, never AI-generated.",
  "Unofficial and unapproved by IUB: live IRAS sync is at your own risk. Written IUB IT permission was requested but not received.",
];

export default function SettingsPage() {
  function exportData() {
    const payload = {
      exportedAt: new Date().toISOString(),
      note: "IUB Genex local export (unofficial, sample/local data only)",
      grades: readStorage<CourseRecord[]>(
        STORAGE_KEYS.grades,
        DEFAULT_COURSES,
      ),
      attendance: readStorage<AttendanceRecord[]>(
        STORAGE_KEYS.attendance,
        DEFAULT_ATTENDANCE,
      ),
      cgpaCalculator: readStorage(STORAGE_KEYS.calc, []),
      feedback: readStorage<FeedbackEntry[]>(STORAGE_KEYS.feedback, []),
      irasImport: readStorage(STORAGE_KEYS.irasBundle, null),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "iub-genex-local-data.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function resetData() {
    const requestId = `clear-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await new Promise<void>((resolve) => {
      const timeout = window.setTimeout(resolve, 750);
      function onMessage(event: MessageEvent) {
        if (
          event.source !== window ||
          event.origin !== window.location.origin ||
          event.data?.source !== "iub-genex-bridge" ||
          event.data?.type !== "iras-bridge-cleared" ||
          event.data?.requestId !== requestId
        ) return;
        window.clearTimeout(timeout);
        window.removeEventListener("message", onMessage);
        resolve();
      }
      window.addEventListener("message", onMessage);
      window.postMessage(
        { source: "iub-genex-app", type: "iras-bridge-clear", requestId },
        window.location.origin,
      );
    });
    clearAllAppData();
    window.location.reload();
  }

  return (
    <div>
      <PageHeader
        eyebrow="Preferences"
        title="Settings"
        description="Appearance, local data controls, and privacy information."
      />

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="card animate-in p-5 sm:p-6">
          <p className="eyebrow">Appearance</p>
          <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
            Theme
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            System follows your device preference automatically. Your choice is
            saved in this browser.
          </p>
          <div className="mt-4">
            <ThemeSegmented />
          </div>
        </section>

        <section className="card animate-in p-5 sm:p-6">
          <p className="eyebrow">Local-first data</p>
          <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
            Your data stays on this device
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            Grades, attendance, calculator rows, feedback, and the IRAS bridge
            snapshot are stored only in this browser. There
            is no account or server sync yet.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={exportData} className="btn btn-secondary">
              <Download className="h-4 w-4" /> Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    "Clear saved grades, attendance, calculator, feedback, and IRAS sync data from this device? This cannot be undone.",
                  )
                ) {
                  resetData();
                }
              }}
              className="btn btn-danger"
            >
              <Trash2 className="h-4 w-4" /> Clear local data
            </button>
          </div>
          <p className="mt-3 flex items-start gap-2 text-[11px] leading-5 text-muted">
            <RotateCcw className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Clearing data removes this app&apos;s saved records from this
            browser. Theme preference is kept. This does not clear data from
            other devices.
          </p>
        </section>

        <section className="card animate-in p-5 sm:p-6 lg:col-span-2">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
              <ShieldCheck className="h-[18px] w-[18px]" />
            </span>
            <div>
              <p className="eyebrow">Privacy rules</p>
              <h2 className="text-base font-semibold tracking-tight text-ink">
                What this project promises
              </h2>
            </div>
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {PRIVACY_POINTS.map((point) => (
              <li
                key={point}
                className="card-soft flex items-start gap-2.5 px-3.5 py-2.5 text-xs leading-5 text-ink-2"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-success" />
                {point}
              </li>
            ))}
          </ul>
        </section>

        <section className="card animate-in p-5 sm:p-6 lg:col-span-2">
          <p className="eyebrow">About</p>
          <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
            IUB Genex · local-first prototype
          </h2>
          <p className="mt-2 max-w-3xl text-xs leading-5 text-muted">
            Created by{" "}
            <a
              href={OWNER_PORTFOLIO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring rounded font-semibold text-ink underline-offset-2 transition hover:text-brand hover:underline"
            >
              S. M. S. Morsalin
            </a>
            . Unofficial student project, not affiliated with or endorsed by
            Independent University, Bangladesh. The app stores user-entered or
            synced data in local browser storage; it does not fetch from IRAS
            directly.
          </p>
          <a
            href={OWNER_PORTFOLIO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary mt-4 px-3 py-2 text-xs"
          >
            Portfolio
          </a>
        </section>
      </div>
    </div>
  );
}
