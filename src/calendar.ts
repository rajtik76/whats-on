import { type Day, addDays, rangeOf, serial } from "./day.ts";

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
  between?(from: Day, to: Day): Entry<D>[];
}

export interface CalendarHub<D = unknown> extends Calendar<D> {
  on(day: Day): Occurrence<D>[];
  between(from: Day, to: Day): Occurrence<D>[];
  readonly calendars: readonly Calendar<D>[];
}

export function byStart<E extends { start: Day }>(entries: E[]): E[] {
  return entries.sort((one, other) => one.start.localeCompare(other.start));
}

function isCalendar(value: unknown): value is Calendar {
  const candidate = value as Partial<Calendar> | null;

  return typeof candidate?.id === "string" && typeof candidate.on === "function";
}

// A calendar without its own between() is asked day by day. Identical-looking entries of one
// day are told apart by their order on that day, so none is lost and none is counted twice.
function walk<D>(calendar: Calendar<D>, from: Day, length: number): Entry<D>[] {
  const found = new Map<string, Entry<D>>();
  for (let offset = 0; offset <= length; offset += 1) {
    const seenToday = new Map<string, number>();
    for (const entry of calendar.on(addDays(from, offset))) {
      const same = JSON.stringify([entry.calendar, entry.id, entry.start, entry.end]);
      const nth = seenToday.get(same) ?? 0;
      seenToday.set(same, nth + 1);
      if (!found.has(`${same}#${nth}`)) {
        found.set(`${same}#${nth}`, entry);
      }
    }
  }

  return [...found.values()];
}

export function createCalendar<D = unknown>(
  calendars: readonly Calendar<D>[],
  options: { id?: string } = {},
): CalendarHub<D> {
  if (!calendars.every(isCalendar)) {
    throw new TypeError("whats-on: a calendar needs an id and an on(day) method");
  }
  const list = [...calendars];
  const named = (calendar: Calendar<D>) => (entry: Entry<D>) => ({
    ...entry,
    calendar: entry.calendar ?? calendar.id,
  });

  function on(day: Day): Occurrence<D>[] {
    serial(day);

    return list.flatMap((calendar) => calendar.on(day).map(named(calendar)));
  }

  function between(from: Day, to: Day): Occurrence<D>[] {
    const [first, last] = rangeOf(from, to);

    return byStart(
      list.flatMap((calendar) =>
        (calendar.between?.(from, to) ?? walk(calendar, from, last - first)).map(named(calendar)),
      ),
    );
  }

  return { id: options.id ?? "whats-on", calendars: list, on, between };
}
