import { type Day, addDays, daysBetween, serial } from "./day.ts";

export interface Entry<D = unknown> {
  id: string;
  title: string;
  data?: D;
  start: Day;
  end: Day;
  calendar?: string;
}

export interface Occurrence<D = unknown> extends Entry<D> {
  calendar: string;
}

export interface Calendar<D = unknown> {
  id: string;
  on(day: Day): Entry<D>[];
}

export interface CalendarHub<D = unknown> extends Calendar<D> {
  on(day: Day): Occurrence<D>[];
  between(from: Day, to: Day): Occurrence<D>[];
  readonly calendars: readonly Calendar<D>[];
}

function isCalendar(value: unknown): value is Calendar {
  const candidate = value as Partial<Calendar> | null;

  return typeof candidate?.id === "string" && typeof candidate.on === "function";
}

export function createCalendar<D = unknown>(
  calendars: readonly Calendar<D>[],
  options: { id?: string } = {},
): CalendarHub<D> {
  if (!calendars.every(isCalendar)) {
    throw new TypeError("whats-on: a calendar needs an id and an on(day) method");
  }
  const list = [...calendars];

  function on(day: Day): Occurrence<D>[] {
    serial(day);

    return list.flatMap((calendar) =>
      calendar.on(day).map((entry) => ({ ...entry, calendar: entry.calendar ?? calendar.id })),
    );
  }

  function between(from: Day, to: Day): Occurrence<D>[] {
    const length = daysBetween(from, to);
    if (length < 0) {
      throw new RangeError(`whats-on: between() needs ${from} on or before ${to}`);
    }
    const found = new Map<string, Occurrence<D>>();
    for (let offset = 0; offset <= length; offset += 1) {
      const seenToday = new Map<string, number>();
      for (const occurrence of on(addDays(from, offset))) {
        const same = JSON.stringify([
          occurrence.calendar,
          occurrence.id,
          occurrence.start,
          occurrence.end,
        ]);
        // Identical-looking entries of one day are told apart by their order on that day.
        const nth = seenToday.get(same) ?? 0;
        seenToday.set(same, nth + 1);
        const key = `${same}#${nth}`;
        if (!found.has(key)) {
          found.set(key, occurrence);
        }
      }
    }

    return [...found.values()].sort((a, b) => a.start.localeCompare(b.start));
  }

  return { id: options.id ?? "whats-on", calendars: list, on, between };
}
