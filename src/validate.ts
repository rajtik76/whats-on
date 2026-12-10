import { serialFrom, serialOf } from "./day.ts";
import {
  type DateExpr,
  type Weekday,
  WEEKDAYS,
  isAbsolute,
  monthDayOf,
  reach,
  resolve,
} from "./expr.ts";
import type { Rule } from "./rules.ts";

type Fields = Record<string, unknown>;

const MAX_REACH = 366;

const RULE_KEYS = ["id", "title", "data", "since", "until", "on", "from", "to"];

const EXPR_KEYS: Record<string, string[]> = {
  date: ["date", "days"],
  easter: ["easter", "days"],
  weekday: ["weekday", "nth", "month", "before", "after", "days"],
};

const isWholeNumber = (value: unknown): value is number => Number.isInteger(value);

function fail(rule: Fields, message: string): never {
  const id = typeof rule.id === "string" ? `"${rule.id}"` : "without id";

  throw new TypeError(`whats-on: rule ${id} ${message}`);
}

function checkKeys(rule: Fields, value: Fields, allowed: string[], field: string): void {
  const unknown = Object.keys(value).find((key) => !allowed.includes(key));
  if (unknown !== undefined) {
    fail(rule, `has unknown ${field}${unknown}`);
  }
}

function checkFixed(rule: Fields, expr: string, field: string): void {
  const monthDay = monthDayOf(expr);
  const exists =
    monthDay === null ? serialOf(expr) !== null : serialFrom(2000, ...monthDay) !== null;
  if (!exists) {
    fail(rule, `has ${field} "${expr}", expected MM-DD or YYYY-MM-DD`);
  }
}

// A one-off end needs a one-off start: a yearly start would repeat towards a single end.
function checkOneOffEnd(rule: Fields, from: DateExpr, to: DateExpr): void {
  if (!isAbsolute(to)) {
    return;
  }
  if (!isAbsolute(from)) {
    fail(rule, "has a one-off to, so from must be a one-off date too");
  }
  if (resolve(to, 0)! < resolve(from, 0)!) {
    fail(rule, "ends before it starts");
  }
}

function checkWeekday(rule: Fields, expr: Fields, field: string): void {
  if (!WEEKDAYS.includes(expr.weekday as Weekday)) {
    fail(rule, `needs ${field}.weekday, one of ${WEEKDAYS.join(", ")}`);
  }
  if (!isWholeNumber(expr.nth) || expr.nth === 0) {
    fail(rule, `needs ${field}.nth, a whole number other than 0`);
  }
  const relations = ["month", "before", "after"].filter((key) => key in expr);
  if (relations.length !== 1) {
    fail(rule, `needs exactly one of month, before or after in ${field}`);
  }
  const relation = relations[0]!;
  if (relation === "month") {
    if (!isWholeNumber(expr.month) || expr.month < 1 || expr.month > 12) {
      fail(rule, `needs ${field}.month from 1 to 12`);
    }
    if (Math.abs(expr.nth) > 5) {
      fail(rule, `has ${field}.nth beyond the 5 weeks of a month`);
    }

    return;
  }
  if (expr.nth < 0) {
    fail(rule, `needs ${field}.nth of 1 or more with before or after`);
  }
  checkExpr(rule, expr[relation], `${field}.${relation}`);
}

function checkObject(rule: Fields, expr: Fields, field: string): void {
  const kinds = ["date", "easter", "weekday"].filter((key) => key in expr);
  if (kinds.length !== 1) {
    fail(rule, `needs exactly one of date, easter or weekday in ${field}`);
  }
  checkKeys(rule, expr, EXPR_KEYS[kinds[0]!]!, `${field}.`);
  if (expr.days !== undefined && !isWholeNumber(expr.days)) {
    fail(rule, `needs a whole number in ${field}.days`);
  }
  if (kinds[0] === "date") {
    checkExpr(rule, expr.date, `${field}.date`);
  } else if (kinds[0] === "easter") {
    if (!isWholeNumber(expr.easter)) {
      fail(rule, `needs a whole number of days in ${field}.easter`);
    }
  } else {
    checkWeekday(rule, expr, field);
  }
}

function checkExpr(rule: Fields, expr: unknown, field: string): void {
  if (typeof expr === "string") {
    checkFixed(rule, expr, field);
  } else if (typeof expr !== "object" || expr === null) {
    fail(rule, `has no valid ${field}`);
  } else {
    checkObject(rule, expr as Fields, field);
  }
}

function checkTopExpr(rule: Fields, expr: unknown, field: string): void {
  checkExpr(rule, expr, field);
  if (reach(expr as DateExpr) > MAX_REACH) {
    fail(rule, `shifts ${field} by more than a year`);
  }
}

export function checkRule(value: unknown): asserts value is Rule {
  if (typeof value !== "object" || value === null) {
    throw new TypeError("whats-on: a rule must be an object");
  }
  const rule = value as Fields;
  if (typeof rule.id !== "string" || rule.id === "") {
    fail(rule, "needs an id");
  }
  checkKeys(rule, rule, RULE_KEYS, "");
  if (typeof rule.title !== "string") {
    fail(rule, "needs a title");
  }
  for (const field of ["since", "until"]) {
    if (rule[field] !== undefined && !isWholeNumber(rule[field])) {
      fail(rule, `needs a whole year in ${field}`);
    }
  }
  if (isWholeNumber(rule.since) && isWholeNumber(rule.until) && rule.since > rule.until) {
    fail(rule, "has since after until");
  }
  if ("on" in rule && ("from" in rule || "to" in rule)) {
    fail(rule, "has both on and from/to");
  }
  if ("on" in rule) {
    checkTopExpr(rule, rule.on, "on");
  } else if ("from" in rule && "to" in rule) {
    checkTopExpr(rule, rule.from, "from");
    checkTopExpr(rule, rule.to, "to");
    checkOneOffEnd(rule, rule.from as DateExpr, rule.to as DateExpr);
  } else {
    fail(rule, "needs either on, or from and to");
  }
}
