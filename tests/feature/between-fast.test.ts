import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { fromIcs } from "../../src/ics/index.ts";
import {
  type Calendar,
  type Day,
  type Occurrence,
  addDays,
  createCalendar,
  daysBetween,
  fromRules,
} from "../../src/index.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");

// The original between(): every day of the range, each occurrence once, sorted by start.
function walked(calendar: { on(day: Day): Occurrence[] }, from: Day, to: Day): Occurrence[] {
  const found = new Map<string, Occurrence>();
  for (let offset = 0; offset <= daysBetween(from, to); offset += 1) {
    const seenToday = new Map<string, number>();
    for (const occurrence of calendar.on(addDays(from, offset))) {
      const same = JSON.stringify([
        occurrence.calendar,
        occurrence.id,
        occurrence.start,
        occurrence.end,
      ]);
      const nth = seenToday.get(same) ?? 0;
      seenToday.set(same, nth + 1);
      if (!found.has(`${same}#${nth}`)) {
        found.set(`${same}#${nth}`, occurrence);
      }
    }
  }

  return [...found.values()].sort((a, b) => a.start.localeCompare(b.start));
}

const rules = fromRules("rules", [
  { id: "new-year", title: "New Year", on: "01-01" },
  { id: "thanksgiving", title: "Thanksgiving", on: { nth: 4, weekday: "thu", month: 11 } },
  { id: "advent", title: "Advent", from: { nth: 4, weekday: "sun", before: "12-25" }, to: "12-24" },
  { id: "break", title: "Winter break", from: "12-20", to: "01-04" },
  { id: "break", title: "Winter break, again", from: "12-20", to: "01-04" },
  { id: "lent", title: "Lent", from: { easter: -46 }, to: { easter: -1 } },
  { id: "leap", title: "Leap day", on: "02-29" },
  {
    id: "late",
    title: "Late start",
    from: { date: "12-31", days: 366 },
    to: { date: "02-29", days: -59 },
  },
  { id: "early", title: "Early start", from: { date: "01-01", days: -366 }, to: "06-30" },
  { id: "one-off", title: "Project", from: "2025-06-01", to: "2027-06-30" },
  { id: "limited", title: "Limited", on: "07-04", since: 2026, until: 2027 },
]);
const daily: Calendar = {
  id: "daily",
  on: (day) => (day.endsWith("5") ? [{ id: "five", title: "Fives", start: day, end: day }] : []),
};
const icsFiles = ["google-cz-holidays-2026.ics", "apple-family.ics", "outlook-work.ics"].map(
  (name) => fromIcs(name, fixture(name), { timeZone: "Europe/Prague" }),
);

describe("between() without walking every day", () => {
  const ranges: [Day, Day][] = [
    ["2026-12-10", "2028-12-09"],
    ["2025-12-25", "2026-01-05"],
    ["2028-02-29", "2028-02-29"],
    ["2026-07-04", "2026-07-04"],
    ["2023-01-01", "2029-12-31"],
  ];

  it("returns exactly what walking every day returns, for rules", () => {
    const calendar = createCalendar([rules]);

    for (const [from, to] of ranges) {
      expect(calendar.between(from, to), `${from}..${to}`).toStrictEqual(
        walked(calendar, from, to),
      );
    }
  });

  it("returns exactly what walking every day returns, for ICS files", () => {
    const calendar = createCalendar(icsFiles);

    for (const [from, to] of [
      ["2026-01-01", "2027-12-31"],
      ["2026-12-20", "2027-01-05"],
    ] as [Day, Day][]) {
      expect(calendar.between(from, to), `${from}..${to}`).toStrictEqual(
        walked(calendar, from, to),
      );
    }
  });

  it("returns exactly what walking every day returns, for mixed and nested calendars", () => {
    const calendar = createCalendar([
      icsFiles[0]!,
      daily,
      createCalendar([rules, icsFiles[1]!], { id: "inner" }),
    ]);

    expect(calendar.between("2026-11-15", "2027-01-15")).toStrictEqual(
      walked(calendar, "2026-11-15", "2027-01-15"),
    );
  });

  it("asks a calendar with its own between() nothing day by day", () => {
    let asked = 0;
    const counted: Calendar = {
      id: "counted",
      on: (day) => {
        asked += 1;
        return rules.on(day);
      },
      between: (from, to) => rules.between!(from, to),
    };

    createCalendar([counted]).between("2026-01-01", "2027-12-31");
    expect(asked).toBe(0);
  });

  it("lists the coming year of twenty rules quickly", () => {
    const many = fromRules(
      "many",
      Array.from({ length: 20 }, (_, index) => ({
        id: `r${index}`,
        title: "R",
        on: { easter: index },
      })),
    );
    const calendar = createCalendar([many]);
    const started = performance.now();
    const found = calendar.between("2026-12-10", "2028-12-09");

    expect(found).toHaveLength(40);
    expect(performance.now() - started).toBeLessThan(15);
  });

  it("refuses a backwards range on every calendar", () => {
    expect(() => rules.between!("2026-12-31", "2026-12-01")).toThrow(RangeError);
    expect(() => icsFiles[0]!.between!("2026-12-31", "2026-12-01")).toThrow(RangeError);
    expect(() => rules.between!("2026-12-01", "tomorrow")).toThrow(TypeError);
  });
});
