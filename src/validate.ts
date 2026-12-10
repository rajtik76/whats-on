import { serialFrom, serialOf } from "./day.ts";
import { type Weekday, WEEKDAYS, monthDayOf } from "./expr.ts";
import type { Rule } from "./rules.ts";

type Fields = Record<string, unknown>;

const isWholeNumber = (value: unknown): value is number => Number.isInteger(value);

function fail(rule: Fields, message: string): never {
  const id = typeof rule.id === "string" ? `"${rule.id}"` : "without id";

  throw new TypeError(`whats-on: rule ${id} ${message}`);
}

function checkFixed(rule: Fields, expr: string, field: string): void {
  const monthDay = monthDayOf(expr);
  const exists =
    monthDay === null ? serialOf(expr) !== null : serialFrom(2000, ...monthDay) !== null;
  if (!exists) {
    fail(rule, `has ${field} "${expr}", expected MM-DD or YYYY-MM-DD`);
  }
}

function checkWeekday(rule: Fields, expr: Fields, field: string): void {
  if (!WEEKDAYS.includes(expr.weekday as Weekday)) {
    fail(rule, `needs ${field}.weekday, one of ${WEEKDAYS.join(", ")}`);
  }
  if (!isWholeNumber(expr.nth) || expr.nth === 0) {
    fail(rule, `needs ${field}.nth, a whole number other than 0`);
  }
  if ("month" in expr) {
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
  const relation = ["before", "after"].find((key) => key in expr);
  if (relation === undefined) {
    fail(rule, `needs month, before or after in ${field}`);
  }
  checkExpr(rule, expr[relation], `${field}.${relation}`);
}

function checkExpr(rule: Fields, expr: unknown, field: string): void {
  if (typeof expr === "string") {
    checkFixed(rule, expr, field);
  } else if (typeof expr !== "object" || expr === null) {
    fail(rule, `has no valid ${field}`);
  } else if ("easter" in expr) {
    if (!isWholeNumber(expr.easter)) {
      fail(rule, `needs a whole number of days in ${field}.easter`);
    }
  } else {
    checkWeekday(rule, expr as Fields, field);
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
  if (typeof rule.title !== "string") {
    fail(rule, "needs a title");
  }
  for (const field of ["since", "until"]) {
    if (rule[field] !== undefined && !isWholeNumber(rule[field])) {
      fail(rule, `needs a whole year in ${field}`);
    }
  }
  if ("on" in rule) {
    checkExpr(rule, rule.on, "on");
  } else if ("from" in rule && "to" in rule) {
    checkExpr(rule, rule.from, "from");
    checkExpr(rule, rule.to, "to");
  } else {
    fail(rule, "needs either on, or from and to");
  }
}
