import { formatSlotTime, getSlotTicks, parseTime, type Section } from "./routine";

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
  const { startMinute, endMinute, ticks } = getSlotTicks(sections);

  const width = 960;
  const left = 78;
  const top = 120;
  const slotHeight = 76;
  const dayWidth = (width - left - 24) / PLAN_DAYS.length;
  const gridHeight = ((endMinute - startMinute) / 100) * slotHeight;
  const unknownHeight = unknown.length > 0 ? 30 + unknown.length * 22 : 0;
  const sectionsTop = top + gridHeight + unknownHeight + 62;
  const sectionLineHeight = 25;
  const height = sectionsTop + 30 + sections.length * sectionLineHeight + 24;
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

  ticks.forEach((minute) => {
    const y = top + ((minute - startMinute) / 100) * slotHeight;
    lines.push(
      `<line x1="${left}" y1="${y}" x2="${width - 24}" y2="${y}" stroke="#d1d5db" stroke-dasharray="3 4"/>`,
      `<text x="${left - 10}" y="${y + 4}" text-anchor="end" fill="#6b7280" font-family="Arial, sans-serif" font-size="10">${formatSlotTime(minute)}</text>`,
    );
  });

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
      const y = top + ((time.start - startMinute) / 100) * slotHeight + 2;
      const blockHeight = Math.max(
        38,
        ((time.end - time.start) / 100) * slotHeight - 4,
      );
      lines.push(
        `<rect x="${x}" y="${y}" width="${dayWidth - 8}" height="${blockHeight}" rx="7" fill="${color}" fill-opacity="0.15" stroke="${color}"/>`,
        `<text x="${x + 7}" y="${y + 16}" fill="#111827" font-family="Arial, sans-serif" font-size="10" font-weight="700">${escapeXml(section.courseId)}</text>`,
        `<text x="${x + 7}" y="${y + 30}" fill="#374151" font-family="Arial, sans-serif" font-size="9">Sec ${section.section} · ${formatSlotTime(time.start)}–${formatSlotTime(time.end)}</text>`,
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

  const headerY = top + gridHeight + unknownHeight + 32;
  lines.push(
    `<text x="24" y="${headerY}" fill="#111827" font-family="Arial, sans-serif" font-size="14" font-weight="700">Selected sections</text>`,
    `<text x="24" y="${sectionsTop}" fill="#6b7280" font-family="Arial, sans-serif" font-size="10" font-weight="700">COURSE</text>`,
    `<text x="225" y="${sectionsTop}" fill="#6b7280" font-family="Arial, sans-serif" font-size="10" font-weight="700">SECTION</text>`,
    `<text x="330" y="${sectionsTop}" fill="#6b7280" font-family="Arial, sans-serif" font-size="10" font-weight="700">TIME</text>`,
    `<text x="555" y="${sectionsTop}" fill="#6b7280" font-family="Arial, sans-serif" font-size="10" font-weight="700">CREDITS</text>`,
    `<text x="660" y="${sectionsTop}" fill="#6b7280" font-family="Arial, sans-serif" font-size="10" font-weight="700">FACULTY</text>`,
  );

  sections.forEach((section, index) => {
    const y = sectionsTop + 20 + index * sectionLineHeight;
    const time = parseTime(section.time);
    const timeLabel = time
      ? `${time.days
          .map((code) => PLAN_DAYS.find((day) => day.code === code)?.label ?? code)
          .join(", ")} · ${formatSlotTime(time.start)}–${formatSlotTime(time.end)}`
      : "Time TBA";
    lines.push(
      `<line x1="24" y1="${y + 5}" x2="936" y2="${y + 5}" stroke="#e5e7eb"/>`,
      `<text x="24" y="${y - 3}" fill="#111827" font-family="Arial, sans-serif" font-size="11" font-weight="700">${escapeXml(section.courseId)}</text>`,
      `<text x="225" y="${y - 3}" fill="#374151" font-family="Arial, sans-serif" font-size="11">Sec ${escapeXml(String(section.section))}</text>`,
      `<text x="330" y="${y - 3}" fill="#374151" font-family="Arial, sans-serif" font-size="11">${escapeXml(timeLabel)}</text>`,
      `<text x="555" y="${y - 3}" fill="#374151" font-family="Arial, sans-serif" font-size="11">${escapeXml(String(section.credit))} cr</text>`,
      `<text x="660" y="${y - 3}" fill="#374151" font-family="Arial, sans-serif" font-size="11">${escapeXml(section.faculty || "TBA")}</text>`,
    );
  });

  lines.push("</svg>");
  return lines.join("\n");
}

export async function renderCoursePlanJpeg(
  name: string,
  sections: readonly Section[],
  createdAt: string,
  scale = 2,
): Promise<Blob> {
  const svg = buildCoursePlanSvg(name, sections, createdAt);
  const widthMatch = svg.match(/width="(\d+)"/);
  const heightMatch = svg.match(/height="(\d+)"/);
  const width = widthMatch ? Number(widthMatch[1]) : 960;
  const height = heightMatch ? Number(heightMatch[1]) : 600;

  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not render course plan image."));
      img.src = svgUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas context unavailable.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.scale(scale, scale);
    context.drawImage(image, 0, 0, width, height);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Could not encode JPEG image."));
        },
        "image/jpeg",
        0.92,
      );
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
