import type { Calendar, Entry } from "./calendar.ts";
import { type Day, daySerial, isSupported, serial, yearOf } from "./day.ts";
import { type DateExpr, isAbsolute, reach, resolve } from "./expr.ts";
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
const FIRST_ANCHOR = 0;
const LAST_ANCHOR = 10_000;

function yearsAround(year: number, expr: DateExpr): number[] {
  const spread = Math.ceil(reach(expr) / MAX_SPAN) + 1;
  const first = Math.max(year - spread, FIRST_ANCHOR);
  const last = Math.min(year + spread, LAST_ANCHOR);

  return Array.from({ length: Math.max(last - first + 1, 0) }, (_, index) => first + index);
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
  const ends = yearsAround(yearOf(start), rule.to)
    .map((anchor) => resolve(rule.to, anchor))
    .filter((end): end is number => end !== null && start <= end && end - start <= MAX_SPAN);

  return ends.length === 0 ? null : [start, Math.min(...ends)];
}

// A rule anchored in one year can land in another (an interval over New Year, the Sunday
// before 2 January, a shift by days), so the day is looked up in every year the rule can reach.
// One-off dates resolve the same from every anchor; the map keeps each start once.
// Occurrences reaching past 0000-01-01 or 9999-12-31 cannot be written as days and are left out.
function spansAround(rule: Rule, today: number, year: number): Span[] {
  const spans = new Map<number, Span>();
  for (const anchor of yearsAround(year, "on" in rule ? rule.on : rule.from)) {
    const found = span(rule, anchor);
    if (
      found !== null &&
      found[0] <= today &&
      today <= found[1] &&
      isSupported(found[0]) &&
      isSupported(found[1]) &&
      appliesIn(rule, yearOf(found[0]))
    ) {
      spans.set(found[0], found);
    }
  }

  return [...spans.values()];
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

  return {
    id,
    on(day: Day): Entry<D>[] {
      const today = serial(day);
      const year = Number(day.slice(0, 4));

      return list.flatMap((rule) =>
        spansAround(rule, today, year).map((found) => entry(rule, found)),
      );
    },
  };
}
