import type { Calendar, Entry } from "./calendar.ts";
import { type Day, daySerial, isSupported, serial, yearOf } from "./day.ts";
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
const FIRST_YEAR = 0;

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
  const end = [resolve(rule.to, year), resolve(rule.to, year + 1)].find(
    (candidate) => candidate !== null && start <= candidate && candidate - start <= MAX_SPAN,
  );

  return end == null ? null : [start, end];
}

// A rule anchored in one year can land in the next (an interval over New Year) or in the
// previous one (the Sunday before 2 January), so the day is looked up one year either side.
// One-off dates resolve the same from every anchor; the map keeps each start once.
// Occurrences reaching past 0000-01-01 or 9999-12-31 cannot be written as days and are left out.
function spansAround(rule: Rule, today: number, year: number): Span[] {
  const spans = new Map<number, Span>();
  for (const anchor of [year - 1, year, year + 1]) {
    const found = anchor >= FIRST_YEAR ? span(rule, anchor) : null;
    if (
      found !== null &&
      found[0] <= today &&
      today <= found[1] &&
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
