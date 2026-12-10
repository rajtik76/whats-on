import { type Calendar, type Entry, byStart } from "./calendar.ts";
import { type Day, daySerial, isSupported, rangeOf, serial, yearOf } from "./day.ts";
import { type DateExpr, isAbsolute, resolve } from "./expr.ts";
import { checkRule } from "./validate.ts";

interface RuleBase<D> {
  id: string;
  title: string;
  data?: D;
  since?: number;
  until?: number;
}

export interface DayRule<D = unknown> extends RuleBase<D> {
  on: DateExpr;
}

export interface IntervalRule<D = unknown> extends RuleBase<D> {
  from: DateExpr;
  to: DateExpr;
}

export type Rule<D = unknown> = DayRule<D> | IntervalRule<D>;

type Span = [start: number, end: number];

const MAX_SPAN = 365;

// Validation keeps an expression within 366 days of its own year, so it can land two calendar
// years from its anchor (12-31 + 366 days). A period then runs up to a year past its start,
// so the anchor of a start, and of the end found from that start, is at most three years away.
function yearsAround(first: number, last = first): number[] {
  return Array.from({ length: last - first + 7 }, (_, index) => first - 3 + index);
}

function appliesIn(rule: Rule, year: number): boolean {
  return (rule.since ?? year) <= year && year <= (rule.until ?? year);
}

function span(rule: Rule, year: number): Span | null {
  if ("on" in rule) {
    const day = resolve(rule.on, year);

    return day === null ? null : [day, day];
  }
  const start = resolve(rule.from, year);
  if (start === null) {
    return null;
  }
  if (isAbsolute(rule.to)) {
    return [start, resolve(rule.to, year)!];
  }
  const ends = yearsAround(yearOf(start))
    .map((anchor) => resolve(rule.to, anchor))
    .filter((end): end is number => end !== null && start <= end && end - start <= MAX_SPAN);

  return ends.length === 0 ? null : [start, Math.min(...ends)];
}

// A rule anchored in one year can land in another (an interval over New Year, the Sunday
// before 2 January, a shift by days), so the range is looked up in the years around it.
// One-off dates resolve the same from every anchor; the map keeps each start once.
// Occurrences reaching past 0000-01-01 or 9999-12-31 cannot be written as days and are left out.
function spansIn(rule: Rule, first: number, last: number): Span[] {
  const spans = new Map<number, Span>();
  for (const anchor of yearsAround(yearOf(first), yearOf(last))) {
    const found = span(rule, anchor);
    if (
      found !== null &&
      found[0] <= last &&
      first <= found[1] &&
      isSupported(found[0]) &&
      isSupported(found[1]) &&
      appliesIn(rule, yearOf(found[0]))
    ) {
      spans.set(found[0], found);
    }
  }

  return [...spans.values()].sort((one, other) => one[0] - other[0]);
}

function entry<D>(rule: Rule<D>, [start, end]: Span): Entry<D> {
  return {
    id: rule.id,
    title: rule.title,
    ...(rule.data === undefined ? {} : { data: rule.data }),
    start: daySerial(start),
    end: daySerial(end),
  };
}

function snapshot<D>({ data, ...timing }: Rule<D>): Rule<D> {
  return { ...structuredClone(timing), ...(data === undefined ? {} : { data }) };
}

export function fromRules<D = unknown>(id: string, rules: readonly Rule<D>[]): Calendar<D> {
  rules.forEach(checkRule);
  const list = rules.map(snapshot);

  const entriesIn = (first: number, last: number) =>
    list.flatMap((rule) => spansIn(rule, first, last).map((found) => entry(rule, found)));

  return {
    id,
    on(day: Day): Entry<D>[] {
      const today = serial(day);

      return entriesIn(today, today);
    },
    between(from: Day, to: Day): Entry<D>[] {
      return byStart(entriesIn(...rangeOf(from, to)));
    },
  };
}
