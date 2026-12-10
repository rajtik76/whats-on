import { expect, it } from "vite-plus/test";
import { type Day, daysBetween, easterSunday, fromRules } from "../../src/index.ts";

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
