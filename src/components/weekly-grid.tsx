import type { CSSProperties } from "react";
import {
  getSectionHourBounds,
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

function hourLabel(hour24: number) {
  const normalizedHour = hour24 % 24;
  const suffix = normalizedHour >= 12 ? "PM" : "AM";
  const hour12 =
    normalizedHour % 12 === 0 ? 12 : normalizedHour % 12;
  return `${hour12} ${suffix}`;
}

function formatMinutes(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const HOUR_HEIGHT = 56;

export function WeeklyGrid({ sections }: { sections: Section[] }) {
  const parsed = sections
    .map((section) => ({ section, time: parseTime(section.time) }))
    .filter((item): item is { section: Section; time: NonNullable<ReturnType<typeof parseTime>> } => item.time !== null);

  const { startHour, endHour } = getSectionHourBounds(sections);
  const hourCount = endHour - startHour;
  const totalHeight = hourCount * HOUR_HEIGHT;
  const hours = Array.from({ length: hourCount + 1 }, (_, i) => startHour + i);

  return (
    <div className="overflow-x-auto pb-1">
      <div className="min-w-[740px]">
        <div className="grid grid-cols-[56px_repeat(6,minmax(0,1fr))] gap-x-1 pb-2">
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

        <div className="grid grid-cols-[56px_repeat(6,minmax(0,1fr))] gap-x-1">
          <div className="relative" style={{ height: totalHeight }}>
            {hours.map((hour, index) => (
              <span
                key={hour}
                className="absolute right-2 text-[10px] font-medium text-muted"
                style={{
                  top: index * HOUR_HEIGHT,
                  transform:
                    index === 0
                      ? "translateY(0)"
                      : index === hourCount
                        ? "translateY(-100%)"
                        : "translateY(-50%)",
                }}
              >
                {hourLabel(hour)}
              </span>
            ))}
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
                {hours.slice(1).map((hour, index) => (
                  <div
                    key={hour}
                    className="absolute inset-x-0 border-t border-dashed border-line"
                    style={{ top: (index + 1) * HOUR_HEIGHT }}
                  />
                ))}

                {blocks.map(({ section, time }) => {
                  const top =
                    ((time.start - startHour * 60) / 60) * HOUR_HEIGHT;
                  const height = Math.max(
                    34,
                    ((time.end - time.start) / 60) * HOUR_HEIGHT,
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
                      className="absolute inset-x-1 overflow-hidden rounded-lg border border-line border-l-[3px] px-1.5 py-1 shadow-sm"
                      title={`${section.courseId} · ${section.courseName} · Section ${section.section} · ${section.time}`}
                    >
                      <p className="truncate text-[10.5px] font-semibold leading-tight text-ink">
                        {section.courseId}
                      </p>
                      <p className="truncate text-[9.5px] leading-tight text-muted">
                        Sec {section.section} · {formatMinutes(time.start)}
                      </p>
                      {height >= 60 && (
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
