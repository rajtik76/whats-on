import { type Day, daySerial, monthOf, serialFrom, serialOf, weekdayOf } from "./day.ts";

export type Weekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

export const WEEKDAYS: readonly Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export const MONTH_DAY = /^(\d{2})-(\d{2})$/;

type Shifted<T> = T & { days?: number };

export type DateExpr =
  | string
  | Shifted<{ date: DateExpr }>
  | Shifted<{ easter: number }>
  | Shifted<{ nth: number; weekday: Weekday; month: number }>
  | Shifted<{ nth: number; weekday: Weekday; before: DateExpr }>
  | Shifted<{ nth: number; weekday: Weekday; after: DateExpr }>;

type ObjectExpr = Exclude<DateExpr, string>;

const mod = (value: number, by: number) => ((value % by) + by) % by;

// Anonymous Gregorian computus (Meeus/Jones/Butcher), with a floored modulo so that the
// proleptic years before 0 work too.
function easterSerial(year: number): number {
  const a = mod(year, 19);
  const b = Math.floor(year / 100);
  const c = mod(year, 100);
  const d = Math.floor(b / 4);
  const e = mod(b, 4);
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = mod(19 * a + b - d - g + 15, 30);
  const i = Math.floor(c / 4);
  const k = mod(c, 4);
  const l = mod(32 + 2 * e + 2 * i - h - k, 7);
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;

  return serialFrom(year, Math.floor(n / 31), (n % 31) + 1)!;
}

export function easterSunday(year: number): Day {
  if (!Number.isInteger(year)) {
    throw new RangeError(`whats-on: easterSunday() needs a whole year, got ${year}`);
  }

  return daySerial(easterSerial(year));
}

export function monthDayOf(expr: string): [number, number] | null {
  const match = MONTH_DAY.exec(expr);

  return match === null ? null : [Number(match[1]), Number(match[2])];
}

function fixed(expr: string, year: number): number | null {
  const monthDay = monthDayOf(expr);

  return monthDay === null ? serialOf(expr) : serialFrom(year, ...monthDay);
}

// The nth weekday strictly after (direction 1) or before (direction -1) the anchor:
// step once off the anchor, walk to the first matching weekday, then whole weeks.
export function nthFrom(anchor: number, weekday: number, nth: number, direction: 1 | -1): number {
  const first = anchor + direction;
  const toWeekday = ((((weekday - weekdayOf(first)) * direction) % 7) + 7) % 7;

  return first + direction * (toWeekday + (nth - 1) * 7);
}

function nthInMonth(year: number, month: number, weekday: number, nth: number): number | null {
  const result =
    nth > 0
      ? nthFrom(serialFrom(year, month, 1)! - 1, weekday, nth, 1)
      : nthFrom(serialFrom(year + Math.floor(month / 12), (month % 12) + 1, 1)!, weekday, -nth, -1);

  return monthOf(result) === month ? result : null;
}

// How many days an expression can land away from its own year: offsets plus the weeks
// walked from an anchor.
export function reach(expr: DateExpr): number {
  if (typeof expr === "string") {
    return 0;
  }
  const shift = Math.abs(expr.days ?? 0);
  if ("date" in expr) {
    return reach(expr.date) + shift;
  }
  if ("easter" in expr) {
    return Math.abs(expr.easter) + shift;
  }
  if ("month" in expr) {
    return shift;
  }

  return reach("before" in expr ? expr.before : expr.after) + expr.nth * 7 + shift;
}

export function isAbsolute(expr: DateExpr): boolean {
  if (typeof expr === "string") {
    return monthDayOf(expr) === null;
  }

  if ("date" in expr) {
    return isAbsolute(expr.date);
  }
  if ("before" in expr) {
    return isAbsolute(expr.before);
  }

  return "after" in expr && isAbsolute(expr.after);
}

export function resolve(expr: DateExpr, year: number): number | null {
  if (typeof expr === "string") {
    return fixed(expr, year);
  }
  const base = unshifted(expr, year);

  return base === null ? null : base + (expr.days ?? 0);
}

function unshifted(expr: ObjectExpr, year: number): number | null {
  if ("date" in expr) {
    return resolve(expr.date, year);
  }
  if ("easter" in expr) {
    return easterSerial(year) + expr.easter;
  }
  const weekday = WEEKDAYS.indexOf(expr.weekday);
  if ("month" in expr) {
    return nthInMonth(year, expr.month, weekday, expr.nth);
  }
  const before = "before" in expr;
  const anchor = resolve(before ? expr.before : expr.after, year);

  return anchor === null ? null : nthFrom(anchor, weekday, expr.nth, before ? -1 : 1);
}
