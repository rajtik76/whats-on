import { monthOf, serialFrom, weekdayOf, yearOf } from "../day.ts";
import { nthFrom } from "../expr.ts";

const SECONDS_PER_DAY = 86_400;
const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"] as const;
const SUPPORTED = ["FREQ", "INTERVAL", "COUNT", "UNTIL", "BYDAY", "BYMONTHDAY", "BYMONTH", "WKST"];
const NOT_SUPPORTED = [
  "BYSETPOS",
  "BYWEEKNO",
  "BYYEARDAY",
  "BYHOUR",
  "BYMINUTE",
  "BYSECOND",
  "RSCALE",
  "SKIP",
];
const BY_DAY = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/;

type Frequency = (typeof FREQUENCIES)[number];

interface ByDay {
  nth: number | null;
  weekday: number;
}

export interface Recurrence {
  freq: Frequency;
  interval: number;
  count: number | null;
  until: number | null;
  byDay: ByDay[] | null;
  byMonthDay: number[] | null;
  byMonth: number[] | null;
  wkst: number;
}

type Fail = (message: string) => never;

function numbers(parts: Record<string, string>, key: string, min: number, max: number, fail: Fail) {
  if (parts[key] === undefined) {
    return null;
  }

  return parts[key].split(",").map((text) => {
    const value = Number(text);
    if (!Number.isInteger(value) || value === 0 || value < min || value > max) {
      fail(`has an invalid RRULE ${key} "${parts[key]}"`);
    }

    return value;
  });
}

function positive(parts: Record<string, string>, key: string, fail: Fail): number | null {
  const value = numbers(parts, key, 1, Number.MAX_SAFE_INTEGER, fail);
  if (value !== null && value.length !== 1) {
    fail(`has an invalid RRULE ${key} "${parts[key]}"`);
  }

  return value?.[0] ?? null;
}

function weekdays(text: string, fail: Fail): ByDay[] {
  return text.split(",").map((item) => {
    const match = BY_DAY.exec(item.toUpperCase());
    const nth = match?.[1] === undefined ? null : Number(match[1]);
    if (match === null || nth === 0 || Math.abs(nth ?? 0) > 53) {
      fail(`has an invalid RRULE BYDAY "${text}"`);
    }

    return { nth, weekday: WEEKDAYS.indexOf(match[2]!) };
  });
}

// `until` turns the UNTIL text into seconds on the wall clock of the event's own frame.
export function parseRule(value: string, until: (text: string) => number, fail: Fail): Recurrence {
  const parts = Object.fromEntries(
    value
      .split(";")
      .filter((part) => part !== "")
      .map((part) => {
        const [key, text = ""] = part.split("=");

        return [key!.toUpperCase(), text];
      }),
  );
  for (const key of Object.keys(parts)) {
    if (NOT_SUPPORTED.includes(key)) {
      fail(`uses RRULE ${key}, which is not supported`);
    }
    if (!SUPPORTED.includes(key)) {
      fail(`has an unknown RRULE part ${key}`);
    }
  }
  const freq = parts.FREQ?.toUpperCase() as Frequency | undefined;
  if (freq === undefined || !FREQUENCIES.includes(freq)) {
    fail(
      freq === undefined
        ? "has an RRULE without FREQ"
        : `uses RRULE FREQ=${freq}, which is not supported`,
    );
  }
  const count = positive(parts, "COUNT", fail);
  if (count !== null && parts.UNTIL !== undefined) {
    fail("has an RRULE with both COUNT and UNTIL");
  }
  const byDay = parts.BYDAY === undefined ? null : weekdays(parts.BYDAY, fail);
  if (byDay?.some((day) => day.nth !== null) && (freq === "DAILY" || freq === "WEEKLY")) {
    fail("has a numbered RRULE BYDAY, which needs FREQ=MONTHLY or YEARLY");
  }
  const wkst = WEEKDAYS.indexOf((parts.WKST ?? "MO").toUpperCase());
  if (wkst < 0) {
    fail(`has an invalid RRULE WKST "${parts.WKST}"`);
  }

  return {
    freq,
    interval: positive(parts, "INTERVAL", fail) ?? 1,
    count,
    until: parts.UNTIL === undefined ? null : until(parts.UNTIL),
    byDay,
    byMonthDay: numbers(parts, "BYMONTHDAY", -31, 31, fail),
    byMonth: numbers(parts, "BYMONTH", 1, 12, fail),
    wkst,
  };
}

function monthBounds(year: number, month: number): [first: number, last: number] {
  const first = serialFrom(year, month, 1)!;
  const next = month === 12 ? serialFrom(year + 1, 1, 1)! : serialFrom(year, month + 1, 1)!;

  return [first, next - 1];
}

function byDayIn(first: number, last: number, byDay: ByDay[]): number[] {
  return byDay.flatMap(({ nth, weekday }) => {
    if (nth === null) {
      const every: number[] = [];
      for (let day = nthFrom(first - 1, weekday, 1, 1); day <= last; day += 7) {
        every.push(day);
      }

      return every;
    }
    const day =
      nth > 0 ? nthFrom(first - 1, weekday, nth, 1) : nthFrom(last + 1, weekday, -nth, -1);

    return day >= first && day <= last ? [day] : [];
  });
}

function dayOfMonth(day: number): number {
  return day - serialFrom(yearOf(day), monthOf(day), 1)! + 1;
}

function monthDays(rule: Recurrence, year: number, month: number, start: number): number[] {
  const [first, last] = monthBounds(year, month);
  const byMonthDay =
    rule.byMonthDay
      ?.map((day) => (day > 0 ? first + day - 1 : last + day + 1))
      .filter((day) => day >= first && day <= last) ?? null;
  const byDay = rule.byDay === null ? null : byDayIn(first, last, rule.byDay);
  if (byMonthDay !== null && byDay !== null) {
    return byMonthDay.filter((day) => byDay.includes(day));
  }
  const fallback = first + dayOfMonth(start) - 1;

  return byMonthDay ?? byDay ?? (fallback <= last ? [fallback] : []);
}

const ALL_MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

// BYMONTH or BYMONTHDAY spread a yearly rule over months; a BYDAY alone counts within the year.
function yearDays(rule: Recurrence, year: number, start: number): number[] {
  const numbered = rule.byDay?.some(({ nth }) => nth !== null) ?? false;
  const months = rule.byMonth ?? (rule.byMonthDay === null || numbered ? null : ALL_MONTHS);
  if (months !== null) {
    return months.flatMap((month) => monthDays(rule, year, month, start));
  }
  if (rule.byDay !== null) {
    const days = byDayIn(serialFrom(year, 1, 1)!, serialFrom(year, 12, 31)!, rule.byDay);

    return rule.byMonthDay === null
      ? days
      : days.filter((day) => matchesMonthDay(day, rule.byMonthDay!));
  }

  return monthDays(rule, year, monthOf(start), start);
}

function matchesMonthDay(day: number, byMonthDay: number[]): boolean {
  const [first, last] = monthBounds(yearOf(day), monthOf(day));

  return byMonthDay.some((wanted) => (wanted > 0 ? first + wanted - 1 : last + wanted + 1) === day);
}

// BY parts that do not spread a daily or weekly rule narrow it instead.
function narrowed(rule: Recurrence, days: number[]): number[] {
  return days.filter(
    (day) =>
      (rule.byMonth === null || rule.byMonth.includes(monthOf(day))) &&
      (rule.byMonthDay === null || matchesMonthDay(day, rule.byMonthDay)) &&
      (rule.freq !== "DAILY" ||
        rule.byDay === null ||
        rule.byDay.some(({ weekday }) => weekday === weekdayOf(day))),
  );
}

function weekStart(rule: Recurrence, day: number): number {
  return day - ((weekdayOf(day) - rule.wkst + 7) % 7);
}

function monthIndex(day: number): number {
  return yearOf(day) * 12 + monthOf(day) - 1;
}

function periodOf(rule: Recurrence, start: number, day: number): number {
  switch (rule.freq) {
    case "DAILY":
      return day - start;
    case "WEEKLY":
      return (weekStart(rule, day) - weekStart(rule, start)) / 7;
    case "MONTHLY":
      return monthIndex(day) - monthIndex(start);
    case "YEARLY":
      return yearOf(day) - yearOf(start);
  }
}

function period(
  rule: Recurrence,
  start: number,
  offset: number,
): { first: number; days: number[] } {
  switch (rule.freq) {
    case "DAILY":
      return { first: start + offset, days: narrowed(rule, [start + offset]) };
    case "WEEKLY": {
      const first = weekStart(rule, start) + offset * 7;
      const wanted = rule.byDay?.map(({ weekday }) => weekday) ?? [weekdayOf(start)];

      return {
        first,
        days: narrowed(
          rule,
          wanted.map((weekday) => first + ((weekday - rule.wkst + 7) % 7)),
        ),
      };
    }
    case "MONTHLY": {
      const index = monthIndex(start) + offset;
      const [year, month] = [Math.floor(index / 12), (index % 12) + 1];
      const days =
        rule.byMonth === null || rule.byMonth.includes(month)
          ? monthDays(rule, year, month, start)
          : [];

      return { first: serialFrom(year, month, 1)!, days };
    }
    case "YEARLY": {
      const year = yearOf(start) + offset;

      return { first: serialFrom(year, 1, 1)!, days: yearDays(rule, year, start) };
    }
  }
}

// Start days of the occurrences between `from` and `to`. DTSTART is always the first one, as
// RFC 5545 counts it; without COUNT the periods wholly before `from` are skipped, not walked.
export function recurrences(
  rule: Recurrence,
  start: number,
  startSeconds: number,
  from: number,
  to: number,
): number[] {
  const found: number[] = [];
  let counted = 0;
  const skipped = rule.count === null ? Math.floor(periodOf(rule, start, from) / rule.interval) : 0;
  for (let offset = Math.max(skipped, 0) * rule.interval; ; offset += rule.interval) {
    const { first, days } = period(rule, start, offset);
    if (first > to) {
      return found;
    }
    const unique = [...new Set(offset === 0 ? [start, ...days] : days)];
    for (const day of unique.sort((one, other) => one - other)) {
      if (day < start) {
        continue;
      }
      if (rule.until !== null && day * SECONDS_PER_DAY + startSeconds > rule.until) {
        return found;
      }
      counted += 1;
      if (rule.count !== null && counted > rule.count) {
        return found;
      }
      if (day >= from && day <= to) {
        found.push(day);
      }
    }
  }
}
