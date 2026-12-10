import { expect, it } from "vite-plus/test";
import {
  type Day,
  addDays,
  createCalendar,
  dayOfWeek,
  daysBetween,
  easterSunday,
  fromRules,
} from "../../src/index.ts";

const ids = (calendar: { on(day: Day): { id: string }[] }, day: Day) =>
  calendar.on(day).map((entry) => entry.id);

it("finds Easter Sunday by the Gregorian computus", () => {
  expect(easterSunday(2026)).toBe("2026-04-05");
  expect(easterSunday(2027)).toBe("2027-03-28");
  expect(easterSunday(2038)).toBe("2038-04-25");
  expect(easterSunday(2285)).toBe("2285-03-22");
  expect(easterSunday(1818)).toBe("1818-03-22");
  expect(easterSunday(1943)).toBe("1943-04-25");
  expect(easterSunday(2008)).toBe("2008-03-23");
  expect(easterSunday(2019)).toBe("2019-04-21");
});

it("matches a fixed date every year and a full date once", () => {
  const calendar = fromRules("test", [
    { id: "eve", title: "Štědrý den", on: "12-24" },
    { id: "launch", title: "Launch", on: "2026-12-24" },
  ]);

  expect(ids(calendar, "2026-12-24")).toEqual(["eve", "launch"]);
  expect(ids(calendar, "2030-12-24")).toEqual(["eve"]);
  expect(ids(calendar, "2026-12-25")).toEqual([]);
});

it("skips 29 February in common years", () => {
  const calendar = fromRules("test", [{ id: "leap", title: "Leap", on: "02-29" }]);

  expect(ids(calendar, "2024-02-29")).toEqual(["leap"]);
  expect(ids(calendar, "2025-02-28")).toEqual([]);
  expect(ids(calendar, "2025-03-01")).toEqual([]);
});

it("moves with Easter", () => {
  const calendar = fromRules("test", [
    { id: "good-friday", title: "Velký pátek", on: { easter: -2 } },
    { id: "pentecost", title: "Letnice", on: { easter: 49 } },
  ]);

  expect(ids(calendar, "2027-03-26")).toEqual(["good-friday"]);
  expect(ids(calendar, "2026-05-24")).toEqual(["pentecost"]);
});

it("counts the nth weekday of a month from either end", () => {
  const calendar = fromRules("test", [
    { id: "mothers-day", title: "Den matek", on: { nth: 2, weekday: "sun", month: 5 } },
    { id: "last-friday", title: "Last Friday", on: { nth: -1, weekday: "fri", month: 12 } },
    { id: "fifth-monday", title: "Fifth Monday", on: { nth: 5, weekday: "mon", month: 2 } },
  ]);

  expect(ids(calendar, "2026-05-10")).toEqual(["mothers-day"]);
  expect(ids(calendar, "2026-12-25")).toEqual(["last-friday"]);
  expect(ids(calendar, "2027-12-31")).toEqual(["last-friday"]);
  expect(ids(calendar, "2027-03-01")).toEqual([]);
  expect(ids(calendar, "2027-02-01")).toEqual([]);
  expect(ids(calendar, "2016-02-29")).toEqual(["fifth-monday"]);
});

it("counts weekdays before and after a date, never the date itself", () => {
  const calendar = fromRules("test", [
    {
      id: "advent-1",
      title: "1. neděle adventní",
      on: { nth: 4, weekday: "sun", before: "12-25" },
    },
    {
      id: "advent-4",
      title: "4. neděle adventní",
      on: { nth: 1, weekday: "sun", before: "12-25" },
    },
    {
      id: "after-easter",
      title: "Monday after",
      on: { nth: 1, weekday: "mon", after: { easter: 0 } },
    },
    {
      id: "sunday-after",
      title: "Sunday after",
      on: { nth: 1, weekday: "sun", after: "2026-12-27" },
    },
  ]);

  expect(ids(calendar, "2026-11-29")).toEqual(["advent-1"]);
  expect(ids(calendar, "2026-12-20")).toEqual(["advent-4"]);
  expect(ids(calendar, "2023-12-03")).toEqual(["advent-1"]);
  expect(ids(calendar, "2023-12-24")).toEqual(["advent-4"]);
  expect(ids(calendar, "2026-04-06")).toEqual(["after-easter"]);
  expect(ids(calendar, "2027-01-03")).toEqual(["sunday-after"]);
  expect(ids(calendar, "2026-12-27")).toEqual([]);
});

it("finds a weekday that falls into the previous year", () => {
  const calendar = fromRules("test", [
    {
      id: "sunday-before",
      title: "Sunday before",
      on: { nth: 1, weekday: "sun", before: "01-02" },
    },
  ]);

  expect(ids(calendar, "2027-01-01")).toEqual([]);
  expect(ids(calendar, "2026-12-27")).toEqual(["sunday-before"]);
});

it("keeps an interval over New Year with its start and end", () => {
  const calendar = fromRules("test", [
    { id: "christmas", title: "Vánoce", from: "12-24", to: "01-05" },
  ]);

  expect(calendar.on("2026-12-23")).toEqual([]);
  expect(calendar.on("2026-12-24")).toEqual([
    { id: "christmas", title: "Vánoce", start: "2026-12-24", end: "2027-01-05" },
  ]);
  expect(calendar.on("2027-01-05")[0]).toMatchObject({ start: "2026-12-24", end: "2027-01-05" });
  expect(calendar.on("2027-01-06")).toEqual([]);
});

/** Candles on the Advent wreath: one more from each Advent Sunday. */
function candles(day: Day): number {
  const advent = fromRules("advent", [
    {
      id: "advent",
      title: "Advent",
      from: { nth: 4, weekday: "sun", before: "12-25" },
      to: "12-24",
    },
  ]).on(day)[0];

  return advent === undefined ? 0 : Math.floor(daysBetween(advent.start, day) / 7) + 1;
}

it("lights one more Advent candle each Advent Sunday until Christmas Eve ends", () => {
  expect(candles("2026-11-28")).toBe(0);
  expect(candles("2026-11-29")).toBe(1);
  expect(candles("2026-12-05")).toBe(1);
  expect(candles("2026-12-06")).toBe(2);
  expect(candles("2026-12-13")).toBe(3);
  expect(candles("2026-12-20")).toBe(4);
  expect(candles("2026-12-24")).toBe(4);
  expect(candles("2026-12-25")).toBe(0);
  expect(candles("2026-10-31")).toBe(0);
});

it("makes Christmas Eve the fourth Advent Sunday when it falls on a Sunday", () => {
  expect(candles("2023-12-02")).toBe(0);
  expect(candles("2023-12-03")).toBe(1);
  expect(candles("2023-12-23")).toBe(3);
  expect(candles("2023-12-24")).toBe(4);
});

it("applies a rule only in its years", () => {
  const calendar = fromRules("test", [
    { id: "x", title: "X", on: "06-01", since: 2016, until: 2020 },
  ]);

  expect(ids(calendar, "2015-06-01")).toEqual([]);
  expect(ids(calendar, "2016-06-01")).toEqual(["x"]);
  expect(ids(calendar, "2020-06-01")).toEqual(["x"]);
  expect(ids(calendar, "2021-06-01")).toEqual([]);
});

it("passes data through and loads rules from JSON", () => {
  const json =
    '[{"id":"tree","title":"Stromeček","from":"12-24","to":"01-06","data":{"decor":"christmas"}}]';
  const [entry] = fromRules("decor", JSON.parse(json)).on("2027-01-01");

  expect(entry?.data).toEqual({ decor: "christmas" });
});

it("skips intervals and anchors missing in a year", () => {
  const calendar = fromRules("test", [
    { id: "leap-start", title: "A", from: "02-29", to: "03-05" },
    { id: "leap-end", title: "B", from: "02-20", to: "02-29" },
    { id: "leap-anchor", title: "C", on: { nth: 1, weekday: "sun", after: "02-29" } },
  ]);

  expect(ids(calendar, "2025-03-01")).toEqual([]);
  expect(ids(calendar, "2025-02-25")).toEqual([]);
  expect(ids(calendar, "2024-02-25")).toEqual(["leap-end"]);
  expect(ids(calendar, "2024-03-03")).toEqual(["leap-start", "leap-anchor"]);
});

it("names the broken rule", () => {
  const broken = (rule: unknown) => () => fromRules("test", [rule as never]);
  const weekday = (expr: object) =>
    broken({ id: "w", title: "W", on: { weekday: "sun", nth: 1, ...expr } });

  expect(broken({ id: "a", title: "A", on: "13-01" })).toThrow('rule "a" has on "13-01"');
  expect(broken({ id: "b", title: "B", on: { nth: 0, weekday: "sun", month: 5 } })).toThrow('"b"');
  expect(broken({ id: "c", title: "C", on: { nth: 1, weekday: "sunday", month: 5 } })).toThrow(
    '"c"',
  );
  expect(broken({ id: "d", title: "D", from: "12-24" })).toThrow("needs either on, or from and to");
  expect(broken({ id: "e", title: "E", on: { nth: 1, weekday: "sun", before: "12-32" } })).toThrow(
    "on.before",
  );
  expect(broken({ title: "F", on: "01-01" })).toThrow("rule without id needs an id");
  expect(broken({ id: "", title: "G", on: "01-01" })).toThrow("needs an id");
  expect(broken(null)).toThrow("a rule must be an object");
  expect(broken({ id: "h", on: "01-01" })).toThrow('"h" needs a title');
  expect(broken({ id: "i", title: "I", on: "01-01", since: "2016" })).toThrow(
    "whole year in since",
  );
  expect(broken({ id: "j", title: "J", on: "01-01", until: 2020.5 })).toThrow(
    "whole year in until",
  );
  expect(broken({ id: "k", title: "K", on: "2026-02-30" })).toThrow('"2026-02-30"');
  expect(broken({ id: "l", title: "L", on: 5 })).toThrow("has no valid on");
  expect(broken({ id: "m", title: "M", from: "01-01", to: null })).toThrow("has no valid to");
  expect(broken({ id: "n", title: "N", on: { easter: 1.5 } })).toThrow("on.easter");
  expect(weekday({ month: 13 })).toThrow("on.month from 1 to 12");
  expect(weekday({ month: "5" })).toThrow("on.month from 1 to 12");
  expect(weekday({ month: 0 })).toThrow("on.month from 1 to 12");
  expect(weekday({ month: 5, nth: -6 })).toThrow("beyond the 5 weeks");
  expect(weekday({ before: "12-25", nth: -1 })).toThrow("1 or more with before or after");
  expect(weekday({ nth: 2 })).toThrow("needs exactly one of month, before or after in on");
  expect(weekday({ month: 5, before: "12-25" })).toThrow("exactly one of month, before or after");
  expect(weekday({ before: "12-25", after: "12-01" })).toThrow(
    "exactly one of month, before or after",
  );
  expect(broken({ id: "o", title: "O", on: "01-01", from: "05-01", to: "05-02" })).toThrow(
    '"o" has both on and from/to',
  );
  expect(broken({ id: "p", title: "P", on: "01-01", since: 2027, until: 2026 })).toThrow(
    '"p" has since after until',
  );
  expect(broken({ id: "q", title: "Q", from: "2026-12-24", to: "2026-12-01" })).toThrow(
    '"q" ends before it starts',
  );
  expect(
    broken({ id: "r", title: "R", from: { date: "2026-12-24", days: 10 }, to: "2027-01-02" }),
  ).toThrow('"r" ends before it starts');
  expect(broken({ id: "s", title: "S", from: "12-01", to: "2027-06-30" })).toThrow(
    '"s" has a one-off to, so from must be a one-off date too',
  );
  expect(broken({ id: "t", title: "T", on: { easter: 0, days: 0.5 } })).toThrow("on.days");
  expect(broken({ id: "u", title: "U", on: {} })).toThrow(
    "needs exactly one of date, easter or weekday in on",
  );
  expect(broken({ id: "v", title: "V", on: { easter: 0, date: "01-01" } })).toThrow(
    "needs exactly one of date, easter or weekday in on",
  );
  expect(broken({ id: "w", title: "W", on: { date: "13-01" } })).toThrow('on.date "13-01"');
  expect(weekday({ nth: 1.5, month: 5 })).toThrow("on.nth");
  expect(weekday({ after: { easter: "x" } })).toThrow("on.after.easter");
  expect(() =>
    fromRules("test", [{ id: "ok", title: "OK", on: { nth: -5, weekday: "sun", month: 5 } }]),
  ).not.toThrow();
});

it("ends an interval on the first `to` on or after `from`, within a year", () => {
  const calendar = fromRules("test", [
    { id: "winter", title: "Winter", from: "12-01", to: "02-29" },
  ]);
  const february = fromRules("test", [{ id: "feb", title: "Feb", from: "02-01", to: "02-29" }]);

  expect(calendar.on("2024-01-15")).toEqual([
    { id: "winter", title: "Winter", start: "2023-12-01", end: "2024-02-29" },
  ]);
  expect(calendar.on("2025-01-15")).toEqual([]);
  expect(february.on("2027-06-01")).toEqual([]);
  expect(february.on("2028-02-15")).toEqual([
    { id: "feb", title: "Feb", start: "2028-02-01", end: "2028-02-29" },
  ]);
});

it("covers a whole year without doubling a day", () => {
  const calendar = fromRules("test", [
    { id: "year", title: "Year", from: "01-01", to: "12-31" },
    { id: "rolling", title: "Rolling", from: "12-31", to: "12-30" },
  ]);

  expect(calendar.on("2026-07-01")).toEqual([
    { id: "year", title: "Year", start: "2026-01-01", end: "2026-12-31" },
    { id: "rolling", title: "Rolling", start: "2025-12-31", end: "2026-12-30" },
  ]);
  expect(calendar.on("2026-12-31")).toEqual([
    { id: "year", title: "Year", start: "2026-01-01", end: "2026-12-31" },
    { id: "rolling", title: "Rolling", start: "2026-12-31", end: "2027-12-30" },
  ]);
});

it("reports both occurrences of a movable interval that overlaps its next one", () => {
  const calendar = fromRules("test", [{ id: "x", title: "X", from: { easter: 0 }, to: "04-10" }]);

  expect(calendar.on("2038-04-25")).toEqual([
    { id: "x", title: "X", start: "2038-04-25", end: "2039-04-10" },
  ]);
  expect(calendar.on("2039-04-10")).toEqual([
    { id: "x", title: "X", start: "2038-04-25", end: "2039-04-10" },
    { id: "x", title: "X", start: "2039-04-10", end: "2039-04-10" },
  ]);
});

it("limits an interval over New Year by the year it starts in", () => {
  const until = fromRules("test", [
    { id: "x", title: "X", from: "12-20", to: "01-04", until: 2026 },
  ]);
  const since = fromRules("test", [
    { id: "x", title: "X", from: "12-20", to: "01-04", since: 2027 },
  ]);

  expect(ids(until, "2027-01-02")).toEqual(["x"]);
  expect(ids(until, "2027-12-25")).toEqual([]);
  expect(ids(since, "2027-01-02")).toEqual([]);
  expect(ids(since, "2027-12-25")).toEqual(["x"]);
});

it("runs a full-date interval over New Year once", () => {
  const calendar = fromRules("test", [
    { id: "x", title: "X", from: "2026-12-20", to: "2027-01-10" },
  ]);

  expect(calendar.on("2027-01-10")).toEqual([
    { id: "x", title: "X", start: "2026-12-20", end: "2027-01-10" },
  ]);
  expect(ids(calendar, "2027-12-25")).toEqual([]);
  expect(ids(calendar, "2025-12-25")).toEqual([]);
});

it("leaves out occurrences reaching past the first or last supported day", () => {
  const calendar = fromRules("test", [
    { id: "new-year", title: "New Year", on: "01-01" },
    { id: "eve", title: "Eve", on: "12-31" },
    { id: "easter", title: "Easter", on: { easter: 0 } },
    { id: "break", title: "Break", from: "12-20", to: "01-04" },
  ]);

  expect(ids(calendar, "0000-01-01")).toEqual(["new-year"]);
  expect(ids(calendar, "0000-01-05")).toEqual([]);
  expect(ids(calendar, "0000-12-20")).toEqual(["break"]);
  expect(ids(calendar, "9999-12-19")).toEqual([]);
  expect(ids(calendar, "9999-12-31")).toEqual(["eve"]);
  expect(ids(calendar, "9999-03-28")).toEqual(["easter"]);
});

it("rejects a malformed day", () => {
  expect(() => fromRules("test", []).on("2026-1-1")).toThrow(TypeError);
});

it("shifts any expression by days", () => {
  const calendar = fromRules("test", [
    { id: "feb-end", title: "Last day of February", on: { date: "03-01", days: -1 } },
    {
      id: "after-advent-1",
      title: "Day after the 1st Advent Sunday",
      on: { nth: 4, weekday: "sun", before: "12-25", days: 1 },
    },
    {
      id: "eve-of-mothers-day",
      title: "Eve of Mother's Day",
      on: { nth: 2, weekday: "sun", month: 5, days: -1 },
    },
    { id: "easter-monday", title: "Easter Monday", on: { easter: 0, days: 1 } },
    { id: "st-stephen", title: "St Stephen", on: { date: { date: "12-24", days: 1 }, days: 1 } },
    { id: "new-year", title: "New Year", on: { date: "12-31", days: 1 } },
  ]);

  expect(ids(calendar, "2027-02-28")).toEqual(["feb-end"]);
  expect(ids(calendar, "2028-02-28")).toEqual([]);
  expect(ids(calendar, "2028-02-29")).toEqual(["feb-end"]);
  expect(ids(calendar, "2026-11-30")).toEqual(["after-advent-1"]);
  expect(ids(calendar, "2026-05-09")).toEqual(["eve-of-mothers-day"]);
  expect(ids(calendar, "2026-04-06")).toEqual(["easter-monday"]);
  expect(ids(calendar, "2026-12-26")).toEqual(["st-stephen"]);
  expect(ids(calendar, "2027-01-01")).toEqual(["new-year"]);
  expect(ids(calendar, "2026-12-31")).toEqual([]);
});

it("builds an interval from shifted ends", () => {
  const calendar = fromRules("test", [
    {
      id: "advent-week-2",
      title: "Second week of Advent",
      from: { nth: 3, weekday: "sun", before: "12-25" },
      to: { nth: 3, weekday: "sun", before: "12-25", days: 6 },
    },
  ]);

  expect(calendar.on("2026-12-06")).toEqual([
    { id: "advent-week-2", title: "Second week of Advent", start: "2026-12-06", end: "2026-12-12" },
  ]);
  expect(ids(calendar, "2026-12-13")).toEqual([]);
});

it("keeps a one-off interval of any length", () => {
  const calendar = fromRules("test", [
    { id: "project", title: "Project", from: "2026-01-01", to: "2027-06-30" },
    { id: "decade", title: "Decade", from: "2020-01-01", to: "2030-12-31" },
    { id: "shifted", title: "Shifted", from: { date: "2026-01-01", days: 10 }, to: "2028-01-01" },
  ]);
  const project = { id: "project", title: "Project", start: "2026-01-01", end: "2027-06-30" };

  expect(calendar.on("2026-01-01")).toEqual([
    project,
    { id: "decade", title: "Decade", start: "2020-01-01", end: "2030-12-31" },
  ]);
  expect(calendar.on("2027-06-30")[0]).toEqual(project);
  expect(ids(calendar, "2025-12-31")).toEqual(["decade"]);
  expect(ids(calendar, "2027-07-01")).toEqual(["decade", "shifted"]);
  expect(ids(calendar, "2026-01-10")).toEqual(["project", "decade"]);
  expect(ids(calendar, "2026-01-11")).toEqual(["project", "decade", "shifted"]);
  expect(ids(calendar, "2031-01-01")).toEqual([]);
});

it("runs a one-off start to the next yearly end", () => {
  const calendar = fromRules("test", [{ id: "x", title: "X", from: "2026-03-01", to: "06-30" }]);

  expect(calendar.on("2026-06-30")).toEqual([
    { id: "x", title: "X", start: "2026-03-01", end: "2026-06-30" },
  ]);
  expect(ids(calendar, "2026-07-01")).toEqual([]);
  expect(ids(calendar, "2027-05-01")).toEqual([]);
});

it("counts since and until in the year an occurrence starts", () => {
  const sunday = fromRules("test", [
    { id: "x", title: "X", on: { nth: 1, weekday: "sun", before: "01-02" }, since: 2027 },
  ]);
  const longOneOff = fromRules("test", [
    { id: "y", title: "Y", from: "2025-06-01", to: "2027-06-01", since: 2026 },
  ]);

  expect(ids(sunday, "2026-12-27")).toEqual([]);
  expect(ids(sunday, "2027-12-26")).toEqual(["x"]);
  expect(ids(longOneOff, "2026-06-01")).toEqual([]);
});

it("leaves out a period that starts before 0000-01-01 instead of failing", () => {
  const calendar = fromRules("test", [
    { id: "x", title: "X", from: { date: "01-01", days: -10 }, to: "01-05" },
  ]);

  expect(calendar.on("0000-01-03")).toEqual([]);
  expect(ids(calendar, "0000-12-25")).toEqual(["x"]);
});

it("finds days shifted by up to a year, into the next or previous year", () => {
  const calendar = fromRules("test", [
    { id: "days", title: "Days", on: { date: "01-01", days: 366 } },
    { id: "sundays", title: "Sundays", on: { nth: 52, weekday: "sun", before: "12-25" } },
    { id: "back", title: "Back", on: { date: "01-01", days: -366 } },
  ]);

  expect(ids(calendar, "2026-01-02")).toEqual(["days"]);
  expect(ids(calendar, addDays("2026-12-20", -51 * 7))).toEqual(["sundays"]);
  expect(ids(calendar, addDays("2031-01-01", -366))).toEqual(["back"]);
});

it("ends a period at a shifted end in the next year", () => {
  const calendar = fromRules("test", [
    { id: "x", title: "X", from: "06-01", to: { date: "01-01", days: 366 } },
  ]);

  expect(calendar.on("2026-06-02")).toEqual([
    { id: "x", title: "X", start: "2026-06-01", end: "2027-01-02" },
  ]);
});

it("finds the end of a period that starts in the year after its anchor", () => {
  const calendar = fromRules("test", [
    {
      id: "monday",
      title: "Monday",
      from: { nth: 1, weekday: "mon", after: "12-31" },
      to: "01-02",
    },
    { id: "easter", title: "Easter", from: { easter: 300 }, to: "01-15" },
  ]);

  expect(calendar.on("2026-06-01")).toEqual([
    { id: "monday", title: "Monday", start: "2026-01-05", end: "2027-01-02" },
    { id: "easter", title: "Easter", start: addDays(easterSunday(2025), 300), end: "2027-01-15" },
  ]);
});

it("rejects shifts of more than a year", () => {
  const broken = (on: unknown) => () => fromRules("test", [{ id: "x", title: "X", on } as never]);

  expect(broken({ date: "01-01", days: 367 })).toThrow('"x" shifts on by more than a year');
  expect(broken({ date: "01-01", days: 1e13 })).toThrow("shifts on by more than a year");
  expect(broken({ easter: 367 })).toThrow("shifts on by more than a year");
  expect(broken({ date: { date: "01-01", days: 200 }, days: 200 })).toThrow("shifts on");
  expect(broken({ nth: 53, weekday: "sun", before: "01-01" })).toThrow("shifts on");
  expect(() =>
    fromRules("test", [{ id: "x", title: "X", from: "01-01", to: { date: "01-01", days: 4e6 } }]),
  ).toThrow("shifts to by more than a year");
  expect(broken({ date: "01-01", days: -366 })).not.toThrow();
});

it("rejects unknown keys in rules and expressions", () => {
  const rule = (extra: object) => () =>
    fromRules("test", [{ id: "x", title: "X", ...extra } as never]);

  expect(rule({ on: { easter: 0, after: "2024-05-01" } })).toThrow('"x" has unknown on.after');
  expect(rule({ on: { date: "01-01", dasy: 1 } })).toThrow("has unknown on.dasy");
  expect(rule({ on: { nth: 2, weekday: "sun", month: 5, before: "12-25" } })).toThrow(
    "exactly one of month, before or after",
  );
  expect(
    rule({ from: "01-01", to: { nth: 1, weekday: "mon", after: "01-01", date: "01-02" } }),
  ).toThrow("exactly one of date, easter or weekday in to");
  expect(rule({ on: "01-01", sinse: 2020 })).toThrow('"x" has unknown sinse');
});

it("finds days of year 0000 and 9999 anchored in the year outside", () => {
  const calendar = fromRules("test", [
    { id: "first", title: "First", on: { date: "12-31", days: 1 } },
    { id: "last", title: "Last", on: { date: "01-01", days: -1 } },
    { id: "late-easter", title: "Late Easter", on: { easter: 300 } },
  ]);

  expect(ids(calendar, "0000-01-01")).toEqual(["first"]);
  expect(ids(calendar, "9999-12-31")).toEqual(["last"]);

  const lateEaster: Day[] = [];
  for (let day = "0000-01-01"; day <= "0000-03-31"; day = addDays(day, 1)) {
    lateEaster.push(
      ...calendar
        .on(day)
        .filter((one) => one.id === "late-easter")
        .map(() => day),
    );
  }
  const SATURDAY = 6;

  expect(lateEaster).toHaveLength(1);
  expect(dayOfWeek(lateEaster[0]!)).toBe(SATURDAY);
});

it("treats a weekday counted from a one-off date as one-off", () => {
  const calendar = fromRules("test", [
    {
      id: "from-weekday",
      title: "From weekday",
      from: { nth: 1, weekday: "mon", after: "2024-01-01" },
      to: "2024-12-31",
    },
    {
      id: "to-weekday",
      title: "To weekday",
      from: "2024-01-01",
      to: { nth: 1, weekday: "mon", before: { date: "2026-06-09" } },
    },
  ]);

  expect(calendar.on("2024-06-01")).toEqual([
    { id: "from-weekday", title: "From weekday", start: "2024-01-08", end: "2024-12-31" },
    { id: "to-weekday", title: "To weekday", start: "2024-01-01", end: "2026-06-08" },
  ]);
  expect(ids(calendar, "2026-06-08")).toEqual(["to-weekday"]);
  expect(ids(calendar, "2025-01-08")).toEqual(["to-weekday"]);
  expect(() =>
    fromRules("test", [
      { id: "y", title: "Y", from: "06-01", to: { nth: 1, weekday: "mon", after: "2026-06-01" } },
    ]),
  ).toThrow("one-off to, so from must be a one-off date too");
});

it("refuses a year that is not whole for Easter", () => {
  expect(() => easterSunday(2026.5)).toThrow(RangeError);
  expect(() => easterSunday(Number.NaN)).toThrow(RangeError);
  expect(() => easterSunday(-5)).toThrow(RangeError);
  expect(easterSunday(0)).toBe("0000-04-09");
});

it("finds a period on its last day when its start was shifted two years past its anchor", () => {
  const calendar = createCalendar([
    fromRules("c", [
      { id: "a", title: "A", from: { date: "12-31", days: 366 }, to: { date: "02-29", days: -59 } },
    ]),
  ]);
  const fromAnchor2021 = {
    id: "a",
    calendar: "c",
    title: "A",
    start: "2023-01-01",
    end: "2024-01-01",
  };

  expect(calendar.on("2024-01-01")).toContainEqual(fromAnchor2021);
  expect(calendar.between("2024-01-01", "2024-01-01")).toStrictEqual(calendar.on("2024-01-01"));
});
