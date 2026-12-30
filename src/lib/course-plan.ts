import { parseTime, type Section } from "./routine";

export function getCoursePlanKey(sections: readonly Section[]): string {
  return sections
    .map((section) => section.id)
    .sort((a, b) => a.localeCompare(b))
    .join("|");
}

function csvCell(value: string | number): string {
  let text = String(value);
  if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildCoursePlanCsv(
  name: string,
  sections: readonly Section[],
  createdAt: string,
): string {
  const rows: Array<Array<string | number>> = [
    ["Plan", name],
    ["Created", createdAt],
    [],
    [
      "Course code",
      "Course name",
      "Section",
      "Time",
      "Faculty",
      "Seats available",
      "Credits",
      "Type",
    ],
    ...sections.map((section) => [
      section.courseId,
      section.courseName,
      section.section,
      section.time,
      section.faculty,
      section.seats,
      section.credit,
      section.kind,
    ]),
  ];

  return `\uFEFF${rows
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n")}`;
}

const PLAN_DAYS = [
  { code: "A", label: "Sat" },
  { code: "S", label: "Sun" },
  { code: "M", label: "Mon" },
  { code: "T", label: "Tue" },
  { code: "W", label: "Wed" },
  { code: "R", label: "Thu" },
];

const PLAN_COLORS = [
  "#6366f1",
  "#8b5cf6",
  "#10b981",
  "#f59e0b",
  "#f43f5e",
  "#06b6d4",
  "#3b82f6",
  "#ec4899",
];

function escapeXml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function svgColorFor(courseId: string): string {
  let hash = 0;
  for (let index = 0; index < courseId.length; index += 1) {
    hash = (hash * 31 + courseId.charCodeAt(index)) >>> 0;
  }
  return PLAN_COLORS[hash % PLAN_COLORS.length];
}

function svgTimeLabel(minutes: number): string {
  const hour24 = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function buildCoursePlanSvg(
  name: string,
  sections: readonly Section[],
  createdAt: string,
): string {
  const parsed = sections.flatMap((section) => {
    const time = parseTime(section.time);
    return time ? [{ section, time }] : [];
  });
  const unknown = sections.filter((section) => parseTime(section.time) === null);
  const startHour = parsed.length
    ? Math.floor(Math.min(...parsed.map(({ time }) => time.start)) / 60)
    : 8;
  const endHour = parsed.length
    ? Math.max(
        startHour + 1,
        Math.ceil(Math.max(...parsed.map(({ time }) => time.end)) / 60),
      )
    : 18;

  const width = 960;
  const left = 72;
  const top = 120;
  const rowHeight = 58;
  const dayWidth = (width - left - 24) / PLAN_DAYS.length;
  const gridHeight = (endHour - startHour) * rowHeight;
  const unknownHeight = unknown.length > 0 ? 30 + unknown.length * 22 : 0;
  const height = top + gridHeight + unknownHeight + 36;
  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#ffffff"/>`,
    `<text x="24" y="40" fill="#111827" font-family="Arial, sans-serif" font-size="24" font-weight="700">${escapeXml(name)}</text>`,
    `<text x="24" y="64" fill="#6b7280" font-family="Arial, sans-serif" font-size="12">Course plan · ${escapeXml(createdAt)}</text>`,
  ];

  PLAN_DAYS.forEach((day, index) => {
    const x = left + index * dayWidth + dayWidth / 2;
    lines.push(
      `<text x="${x}" y="102" text-anchor="middle" fill="#374151" font-family="Arial, sans-serif" font-size="12" font-weight="700">${day.label}</text>`,
    );
  });

  for (let hour = 0; hour <= endHour - startHour; hour += 1) {
    const y = top + hour * rowHeight;
    const labelHour = startHour + hour;
    lines.push(
      `<line x1="${left}" y1="${y}" x2="${width - 24}" y2="${y}" stroke="#d1d5db" stroke-dasharray="3 4"/>`,
      `<text x="${left - 10}" y="${y + 4}" text-anchor="end" fill="#6b7280" font-family="Arial, sans-serif" font-size="10">${svgTimeLabel(labelHour * 60)}</text>`,
    );
  }

  PLAN_DAYS.forEach((day, dayIndex) => {
    const x = left + dayIndex * dayWidth;
    lines.push(
      `<line x1="${x}" y1="${top}" x2="${x}" y2="${top + gridHeight}" stroke="#e5e7eb"/>`,
    );
  });
  lines.push(
    `<line x1="${width - 24}" y1="${top}" x2="${width - 24}" y2="${top + gridHeight}" stroke="#e5e7eb"/>`,
  );

  for (const { section, time } of parsed) {
    for (const dayCode of time.days) {
      const dayIndex = PLAN_DAYS.findIndex((day) => day.code === dayCode);
      if (dayIndex < 0) continue;

      const color = svgColorFor(section.courseId);
      const x = left + dayIndex * dayWidth + 4;
      const y = top + ((time.start - startHour * 60) / 60) * rowHeight + 2;
      const blockHeight = Math.max(
        34,
        ((time.end - time.start) / 60) * rowHeight - 4,
      );
      lines.push(
        `<rect x="${x}" y="${y}" width="${dayWidth - 8}" height="${blockHeight}" rx="7" fill="${color}" fill-opacity="0.15" stroke="${color}"/>`,
        `<text x="${x + 7}" y="${y + 16}" fill="#111827" font-family="Arial, sans-serif" font-size="10" font-weight="700">${escapeXml(section.courseId)}</text>`,
        `<text x="${x + 7}" y="${y + 30}" fill="#374151" font-family="Arial, sans-serif" font-size="9">Sec ${section.section} · ${svgTimeLabel(time.start)}–${svgTimeLabel(time.end)}</text>`,
      );
    }
  }

  if (unknown.length > 0) {
    const noteY = top + gridHeight + 26;
    lines.push(
      `<text x="24" y="${noteY}" fill="#6b7280" font-family="Arial, sans-serif" font-size="10">Time not listed: ${unknown
        .map(
          (section) =>
            `${escapeXml(section.courseId)} Sec ${section.section}`,
        )
        .join(", ")}</text>`,
    );
  }

  lines.push("</svg>");
  return lines.join("\n");
}
