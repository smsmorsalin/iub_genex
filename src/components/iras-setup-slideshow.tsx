"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clipboard,
  Globe2,
  LayoutDashboard,
  Puzzle,
  Smartphone,
  X,
} from "lucide-react";
import type { DeviceFamily } from "@/lib/detect-environment";

type SlideVisual = "browser" | "extension" | "iras" | "portal";

type Slide = {
  title: string;
  instruction: string;
  visual: SlideVisual;
};

const SLIDES: Record<DeviceFamily, Slide[]> = {
  desktop: [
    {
      title: "Pick a supported browser",
      instruction: "Use Chrome, Edge, or Brave on your computer.",
      visual: "browser",
    },
    {
      title: "Install the bridge",
      instruction: "Add IUB Genex Bridge from the browser store.",
      visual: "extension",
    },
    {
      title: "Sync from IRAS",
      instruction: "Open IRAS, then use the extension popup to sync your data.",
      visual: "iras",
    },
    {
      title: "Bring it back to Genex",
      instruction: "Keep the IRAS import page open while the extension syncs.",
      visual: "portal",
    },
  ],
  android: [
    {
      title: "Choose an extension browser",
      instruction: "Install Kiwi or Mises Browser from Google Play.",
      visual: "browser",
    },
    {
      title: "Install the bridge",
      instruction: "Open this portal in Kiwi or Mises and install the extension.",
      visual: "extension",
    },
    {
      title: "Sync from IRAS",
      instruction: "Sign in to IRAS in the same browser and sync from the popup.",
      visual: "iras",
    },
    {
      title: "Return to Genex",
      instruction: "Open IRAS import in that browser to receive your data.",
      visual: "portal",
    },
  ],
  ios: [
    {
      title: "Use Safari for IRAS",
      instruction: "iPhone and iPad do not support this browser extension.",
      visual: "browser",
    },
    {
      title: "Use a bridge JSON export",
      instruction: "Get an export from a device where the extension is installed.",
      visual: "extension",
    },
    {
      title: "Import the file",
      instruction: "Return to Genex and upload the bridge JSON on IRAS import.",
      visual: "portal",
    },
  ],
};

function SlideIllustration({ visual }: { visual: SlideVisual }) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex h-44 w-full max-w-sm items-center justify-center overflow-hidden rounded-2xl border border-line bg-[radial-gradient(ellipse_at_top,var(--brand-soft),transparent_72%)] p-4 sm:h-52"
    >
      <div className="w-full max-w-[270px] overflow-hidden rounded-xl border border-line-strong bg-surface shadow-xl">
        <div className="flex h-8 items-center gap-1.5 border-b border-line bg-surface-2 px-3">
          <span className="h-2 w-2 rounded-full bg-danger/60" />
          <span className="h-2 w-2 rounded-full bg-warning/70" />
          <span className="h-2 w-2 rounded-full bg-success/65" />
          <div className="ml-2 flex h-4 flex-1 items-center gap-1 rounded bg-bg px-2 text-[8px] text-muted">
            <Globe2 className="h-2.5 w-2.5" />
            {visual === "iras" ? "iras.iub.edu.bd" : "iub-genex"}
          </div>
        </div>
        {visual === "browser" && (
          <div className="flex items-center gap-3 p-5">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand">
              <Smartphone className="h-5 w-5" />
            </span>
            <div className="flex-1 space-y-2">
              <div className="h-2 w-3/4 rounded-full bg-ink/15" />
              <div className="h-2 w-1/2 rounded-full bg-ink/10" />
              <div className="mt-3 h-6 w-24 rounded-md bg-brand" />
            </div>
          </div>
        )}
        {visual === "extension" && (
          <div className="flex items-center gap-3 p-5">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand">
              <Puzzle className="h-5 w-5" />
            </span>
            <div className="flex-1">
              <div className="text-[10px] font-semibold text-ink">
                IUB Genex Bridge
              </div>
              <div className="mt-1 text-[9px] text-muted">Ready to connect</div>
              <div className="mt-3 inline-flex items-center gap-1 rounded-md bg-brand px-2.5 py-1 text-[8px] font-semibold text-white">
                Install extension <ArrowUpRight className="h-2.5 w-2.5" />
              </div>
            </div>
          </div>
        )}
        {visual === "iras" && (
          <div className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-ink">IRAS</span>
              <span className="rounded-md bg-brand px-2.5 py-1 text-[8px] font-semibold text-white">
                Sync from IRAS
              </span>
            </div>
            <div className="mt-3 space-y-2">
              <div className="h-5 rounded bg-surface-2" />
              <div className="h-5 rounded bg-surface-2" />
              <div className="h-5 rounded bg-surface-2" />
            </div>
          </div>
        )}
        {visual === "portal" && (
          <div className="flex items-center gap-3 p-5">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-success/10 text-success">
              <LayoutDashboard className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[10px] font-semibold text-ink">
                IRAS import
              </div>
              <div className="mt-1 flex items-center gap-1 text-[9px] text-success">
                <CheckCircle2 className="h-3 w-3" />
                Data received
              </div>
              <div className="mt-2 flex items-center gap-1 text-[8px] text-muted">
                <Clipboard className="h-2.5 w-2.5" />
                Saved on this device
              </div>
            </div>
          </div>
        )}
      </div>
      <Circle className="absolute -bottom-3 -right-2 h-16 w-16 text-brand/10" />
    </div>
  );
}

export function IrasSetupSlideshow({
  device,
  onClose,
}: {
  device: DeviceFamily;
  onClose: () => void;
}) {
  const slides = SLIDES[device];
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setActiveIndex((index) => Math.max(0, index - 1));
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setActiveIndex((index) => Math.min(slides.length - 1, index + 1));
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, slides.length]);

  const slide = slides[activeIndex];
  const isLast = activeIndex === slides.length - 1;

  return (
    <div
      className="fixed inset-0 z-[120] grid place-items-center bg-black/70 p-3 backdrop-blur-sm sm:p-5"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="iras-slideshow-title"
        aria-describedby="iras-slideshow-instruction"
        className="card w-full max-w-xl overflow-hidden shadow-2xl"
        onTouchStart={(event) => {
          touchStartX.current = event.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(event) => {
          const startX = touchStartX.current;
          const endX = event.changedTouches[0]?.clientX;
          touchStartX.current = null;
          if (startX === null || endX === undefined) return;
          const delta = endX - startX;
          if (Math.abs(delta) < 48) return;
          setActiveIndex((index) =>
            Math.max(0, Math.min(slides.length - 1, index + (delta < 0 ? 1 : -1))),
          );
        }}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <p className="eyebrow">Visual setup guide</p>
            <p className="mt-1 inline-flex rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand">
              Step {activeIndex + 1} of {slides.length}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close visual guide"
            className="btn btn-ghost h-9 w-9 p-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pb-5 pt-4 sm:px-7">
          {/* Replace each CSS mockup with /onboarding/{device}-step-{n}.webp or .mp4 when screenshots are ready. */}
          <SlideIllustration visual={slide.visual} />
          <div className="mt-5 min-h-16 text-center">
            <h2
              id="iras-slideshow-title"
              className="text-lg font-semibold tracking-tight text-ink"
            >
              {slide.title}
            </h2>
            <p
              id="iras-slideshow-instruction"
              className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted"
            >
              {slide.instruction}
            </p>
          </div>

          <div className="mt-4 flex justify-center gap-2" aria-label="Slide progress">
            {slides.map((item, index) => (
              <button
                key={item.title}
                type="button"
                aria-label={`Go to step ${index + 1}`}
                aria-current={index === activeIndex ? "step" : undefined}
                onClick={() => setActiveIndex(index)}
                className={`h-2 rounded-full transition-all ${
                  index === activeIndex ? "w-7 bg-brand" : "w-2 bg-ink/15"
                }`}
              />
            ))}
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveIndex((index) => Math.max(0, index - 1))}
              disabled={activeIndex === 0}
              className="btn btn-secondary"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>
            {isLast ? (
              <button type="button" onClick={onClose} className="btn btn-primary">
                Got it
                <CheckCircle2 className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((index) => Math.min(slides.length - 1, index + 1))
                }
                className="btn btn-primary"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
