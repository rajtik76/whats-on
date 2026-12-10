import { type Day, serial } from "./day.ts";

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

  return {
    id: options.id ?? "whats-on",
    calendars: list,
    on(day: Day): Occurrence<D>[] {
      serial(day);

      return list.flatMap((calendar) =>
        calendar.on(day).map((entry) => ({ ...entry, calendar: entry.calendar ?? calendar.id })),
      );
    },
  };
}
