export type Section = {
  id: string;
  courseId: string;
  courseName: string;
  section: number;
  credit: number;
  time: string;
  faculty: string;
  seats: number;
  kind: "Theory" | "Lab";
};

export type ParsedTime = {
  days: string[];
  start: number;
  end: number;
};

export type RoutinePrefs = {
  earliestStart?: number | null;
  daysOff?: string[];
  limit?: number;
  sectionChoices?: Record<string, string>;
};

const TIME_PATTERN = /^([ASMTWR]+):\s*(\d{2}):?(\d{2})-(\d{2}):?(\d{2})$/;

export function parseTime(slot: string): ParsedTime | null {
  const match = slot.trim().match(TIME_PATTERN);
  if (!match) return null;
  const [, days, h1, m1, h2, m2] = match;
  const sh = Number(h1);
  const sm = Number(m1);
  const eh = Number(h2);
  const em = Number(m2);
  if ([sh, sm, eh, em].some((n) => !Number.isFinite(n))) return null;
  if (sm > 59 || em > 59 || sh > 23 || eh > 23) return null;
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (end <= start) return null;
  return { days: [...new Set(days.split(""))], start, end };
}

export const IUB_SLOT_START = 8 * 60; // 8:00 AM
export const IUB_SLOT_STEP = 100; // 90 min class + 10 min break (8:00, 9:40, 11:20, 1:00, ...)

export function formatSlotTime(minutes: number): string {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export function getSlotTicks(
  sections: readonly Pick<Section, "time">[],
): { startMinute: number; endMinute: number; ticks: number[] } {
  const times = sections
    .map((section) => parseTime(section.time))
    .filter((time): time is ParsedTime => time !== null);

  let minMinute = IUB_SLOT_START;
  let maxMinute = IUB_SLOT_START + IUB_SLOT_STEP * 6; // 6:00 PM

  if (times.length > 0) {
    minMinute = Math.min(...times.map((time) => time.start));
    maxMinute = Math.max(...times.map((time) => time.end));
  }

  const startOffset = Math.floor((minMinute - IUB_SLOT_START) / IUB_SLOT_STEP);
  const endOffset = Math.max(
    startOffset + 1,
    Math.ceil((maxMinute - IUB_SLOT_START) / IUB_SLOT_STEP),
  );

  const ticks: number[] = [];
  for (let step = startOffset; step <= endOffset; step += 1) {
    ticks.push(IUB_SLOT_START + step * IUB_SLOT_STEP);
  }

  return {
    startMinute: ticks[0],
    endMinute: ticks[ticks.length - 1],
    ticks,
  };
}

export function getSectionHourBounds(
  sections: readonly Pick<Section, "time">[],
): { startHour: number; endHour: number } {
  const times = sections
    .map((section) => parseTime(section.time))
    .filter((time): time is ParsedTime => time !== null);
  if (times.length === 0) return { startHour: 8, endHour: 18 };

  const startHour = Math.floor(
    Math.min(...times.map((time) => time.start)) / 60,
  );
  const endHour = Math.max(
    startHour + 1,
    Math.ceil(Math.max(...times.map((time) => time.end)) / 60),
  );
  return { startHour, endHour };
}

export function clashes(
  a: Pick<Section, "time">,
  b: Pick<Section, "time">,
): boolean {
  const x = parseTime(a.time);
  const y = parseTime(b.time);
  if (!x || !y) return false; // unknown times must be flagged, not claimed clash-free
  return (
    x.days.some((day) => y.days.includes(day)) &&
    x.start < y.end &&
    y.start < x.end
  );
}

export function passesPrefs(section: Section, prefs: RoutinePrefs): boolean {
  const parsed = parseTime(section.time);
  if (!parsed) return true; // unknown time: keep, but the UI warns
  if (prefs.earliestStart != null && parsed.start < prefs.earliestStart) {
    return false;
  }
  if (
    prefs.daysOff &&
    prefs.daysOff.length > 0 &&
    parsed.days.some((day) => prefs.daysOff?.includes(day))
  ) {
    return false;
  }
  return true;
}

export function generateRoutines(
  sections: Section[],
  wantedIds: string[],
  prefs: RoutinePrefs = {},
): Section[][] {
  const limit = prefs.limit ?? 12;
  const wanted = [...new Set(wantedIds)];
  if (wanted.length === 0) return [];

  const groups = wanted
    .map((id) =>
      sections.filter(
        (section) =>
          section.courseId === id &&
          section.seats > 0 &&
          (!prefs.sectionChoices?.[id] ||
            prefs.sectionChoices[id] === section.id) &&
          passesPrefs(section, prefs),
      ),
    )
    .sort((a, b) => a.length - b.length);

  if (groups.some((group) => group.length === 0)) return [];

  const results: Section[][] = [];

  function pick(index: number, chosen: Section[]) {
    if (results.length >= limit) return;
    if (index === groups.length) {
      results.push(
        [...chosen].sort((a, b) => a.courseId.localeCompare(b.courseId)),
      );
      return;
    }
    for (const section of groups[index]) {
      if (!chosen.some((chosenSection) => clashes(chosenSection, section))) {
        pick(index + 1, [...chosen, section]);
      }
    }
  }

  pick(0, []);
  return results;
}

export function hasUnknownTimes(routine: Section[]): boolean {
  return routine.some((section) => parseTime(section.time) === null);
}

export type BackupOption = {
  courseId: string;
  courseName: string;
  options: Section[];
};

export function backupSectionsFor(
  routine: Section[],
  allSections: Section[],
  prefs: RoutinePrefs = {},
): BackupOption[] {
  return routine.map((chosen) => {
    const others = routine.filter((section) => section.id !== chosen.id);
    const options = allSections.filter(
      (candidate) =>
        candidate.courseId === chosen.courseId &&
        candidate.id !== chosen.id &&
        candidate.seats > 0 &&
        passesPrefs(candidate, prefs) &&
        !others.some((other) => clashes(other, candidate)),
    );
    return {
      courseId: chosen.courseId,
      courseName: chosen.courseName,
      options,
    };
  });
}
