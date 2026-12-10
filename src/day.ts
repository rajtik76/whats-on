export type Day = string;

const MS_PER_DAY = 86_400_000;
const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function serialFrom(year: number, month: number, date: number): number | null {
  const moment = new Date(0);
  moment.setUTCFullYear(year, month - 1, date);
  const exists =
    moment.getUTCFullYear() === year &&
    moment.getUTCMonth() === month - 1 &&
    moment.getUTCDate() === date;

  return exists ? moment.getTime() / MS_PER_DAY : null;
}

export function serialOf(day: string): number | null {
  const match = DAY_PATTERN.exec(day);

  return match === null ? null : serialFrom(Number(match[1]), Number(match[2]), Number(match[3]));
}

export function serial(day: string): number {
  const value = serialOf(day);
  if (value === null) {
    throw new TypeError(`whats-on: "${day}" is not a day in the form YYYY-MM-DD`);
  }

  return value;
}

const FIRST_SERIAL = serialFrom(0, 1, 1)!;
const LAST_SERIAL = serialFrom(9999, 12, 31)!;

export const SUPPORTED_DAYS = LAST_SERIAL - FIRST_SERIAL;

export function isSupported(value: number): boolean {
  return Number.isInteger(value) && FIRST_SERIAL <= value && value <= LAST_SERIAL;
}

export function daySerial(value: number): Day {
  if (!isSupported(value)) {
    throw new RangeError("whats-on: days run from 0000-01-01 to 9999-12-31");
  }

  return new Date(value * MS_PER_DAY).toISOString().slice(0, 10);
}

// 1970-01-01, serial 0, was a Thursday.
export function weekdayOf(value: number): number {
  return (((value + 4) % 7) + 7) % 7;
}

export function yearOf(value: number): number {
  return new Date(value * MS_PER_DAY).getUTCFullYear();
}

export function monthOf(value: number): number {
  return new Date(value * MS_PER_DAY).getUTCMonth() + 1;
}

export function isDay(value: unknown): value is Day {
  return typeof value === "string" && serialOf(value) !== null;
}

export function addDays(day: Day, days: number): Day {
  return daySerial(serial(day) + days);
}

export function daysBetween(from: Day, to: Day): number {
  return serial(to) - serial(from);
}

export function dayOfWeek(day: Day): number {
  return weekdayOf(serial(day));
}

const formats = new Map<string, Intl.DateTimeFormat>();

function formatFor(timeZone: string | undefined): Intl.DateTimeFormat {
  const key = timeZone ?? "";
  let format = formats.get(key);
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      era: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formats.set(key, format);
  }

  return format;
}

// Intl counts years before 1 AD by era (1 BC, 2 BC); the astronomical year is 1 - that.
export function toDay(moment: Date | number, timeZone?: string): Day {
  const parts = Object.fromEntries(
    formatFor(timeZone)
      .formatToParts(moment)
      .map((part) => [part.type, part.value]),
  );
  const eraYear = Number(parts.year);
  const year = parts.era === "BC" ? 1 - eraYear : eraYear;

  return daySerial(serialFrom(year, Number(parts.month), Number(parts.day))!);
}
