import type { CSSProperties } from "react";
import { X } from "lucide-react";
import {
  formatSlotTime,
  getSlotTicks,
  parseTime,
  type Section,
} from "@/lib/routine";

const DAYS = [
  { code: "A", label: "Sat" },
  { code: "S", label: "Sun" },
  { code: "M", label: "Mon" },
  { code: "T", label: "Tue" },
  { code: "W", label: "Wed" },
  { code: "R", label: "Thu" },
];

const COLORS = [
  "#6366f1",
  "#8b5cf6",
  "#10b981",
  "#f59e0b",
  "#f43f5e",
  "#06b6d4",
  "#3b82f6",
  "#ec4899",
];

function colorFor(courseId: string) {
  let hash = 0;
  for (let i = 0; i < courseId.length; i += 1) {
    hash = (hash * 31 + courseId.charCodeAt(i)) >>> 0;
  }
  return COLORS[hash % COLORS.length];
}

const SLOT_HEIGHT = 76; // height per 100-minute IUB period (8:00, 9:40, 11:20, ...)

export function WeeklyGrid({
  sections,
  onRemoveSection,
}: {
  sections: Section[];
  onRemoveSection?: (section: Section) => void;
}) {
  const parsed = sections
    .map((section) => ({ section, time: parseTime(section.time) }))
    .filter(
      (
        item,
      ): item is {
        section: Section;
        time: NonNullable<ReturnType<typeof parseTime>>;
      } => item.time !== null,
    );

  const { startMinute, endMinute, ticks } = getSlotTicks(sections);
  const totalMinutes = Math.max(100, endMinute - startMinute);
  const totalHeight = (totalMinutes / 100) * SLOT_HEIGHT;

  return (
    <div className="overflow-x-auto pb-1">
      <div style={{ minWidth: 560 }}>
        <div
          className="gap-x-1 pb-2"
          style={{
            display: "grid",
            gridTemplateColumns: "64px repeat(6, minmax(0, 1fr))",
          }}
        >
          <div />
          {DAYS.map((day) => (
            <div
              key={day.code}
              className="rounded-lg py-1.5 text-center text-[11px] font-semibold uppercase tracking-wide text-muted"
            >
              {day.label}
            </div>
          ))}
        </div>

        <div
          className="gap-x-1"
          style={{
            display: "grid",
            gridTemplateColumns: "64px repeat(6, minmax(0, 1fr))",
          }}
        >
          <div className="relative" style={{ height: totalHeight }}>
            {ticks.map((minute, index) => {
              const top = ((minute - startMinute) / 100) * SLOT_HEIGHT;
              return (
                <span
                  key={minute}
                  className="absolute right-2 whitespace-nowrap text-[10px] font-medium text-muted"
                  style={{
                    top,
                    transform:
                      index === 0
                        ? "translateY(0)"
                        : index === ticks.length - 1
                          ? "translateY(-100%)"
                          : "translateY(-50%)",
                  }}
                >
                  {formatSlotTime(minute)}
                </span>
              );
            })}
          </div>

          {DAYS.map((day) => {
            const blocks = parsed.filter((item) =>
              item.time.days.includes(day.code),
            );
            return (
              <div
                key={day.code}
                className="relative rounded-xl border border-line bg-surface-2/60"
                style={{ height: totalHeight }}
              >
                {ticks.slice(1, -1).map((minute) => (
                  <div
                    key={minute}
                    className="absolute inset-x-0 border-t border-dashed border-line"
                    style={{
                      top: ((minute - startMinute) / 100) * SLOT_HEIGHT,
                    }}
                  />
                ))}

                {blocks.map(({ section, time }) => {
                  const top = ((time.start - startMinute) / 100) * SLOT_HEIGHT;
                  const height = Math.max(
                    42,
                    ((time.end - time.start) / 100) * SLOT_HEIGHT,
                  );
                  const color = colorFor(section.courseId);
                  const style: CSSProperties = {
                    top,
                    height,
                    borderLeftColor: color,
                    backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`,
                  };
                  return (
                    <div
                      key={`${day.code}-${section.id}`}
                      style={style}
                      className="group absolute inset-x-1 overflow-hidden rounded-lg border border-line border-l-[3px] px-1.5 py-1 shadow-sm"
                      title={`${section.courseId} · ${section.courseName} · Section ${section.section} · ${formatSlotTime(time.start)}–${formatSlotTime(time.end)}`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <p className="truncate text-[10.5px] font-semibold leading-tight text-ink">
                          {section.courseId}
                        </p>
                        {onRemoveSection && (
                          <button
                            type="button"
                            onClick={() => onRemoveSection(section)}
                            aria-label={`Remove ${section.courseId} Section ${section.section} from plan`}
                            title={`Remove ${section.courseId}`}
                            className="focus-ring -mr-0.5 -mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded text-muted transition hover:bg-danger/15 hover:text-danger"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      <p className="truncate text-[9.5px] leading-tight text-muted">
                        Sec {section.section} · {formatSlotTime(time.start)}
                      </p>
                      {height >= 58 && (
                        <p className="truncate text-[9.5px] leading-tight text-muted">
                          {section.courseName}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
