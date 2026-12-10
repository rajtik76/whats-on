import { describe, expect, it } from "vite-plus/test";
import {
  type Calendar,
  type Day,
  type Occurrence,
  addDays,
  createCalendar,
  dayOfWeek,
  daysBetween,
  fromRules,
  isDay,
} from "../../src/index.ts";

function* days(from: Day, to: Day): Generator<Day> {
  for (let day = from; day <= to; day = addDays(day, 1)) {
    yield day;
  }
}

function hits(calendar: Calendar, from: Day, to: Day, id: string): Day[] {
  return [...days(from, to)].filter((day) => calendar.on(day).some((entry) => entry.id === id));
}

const years = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

const SUNDAY = 0;
const MONDAY = 1;
const FRIDAY = 5;

describe("never fires off its day", () => {
  it("puts a fixed date on exactly one day a year", () => {
    const calendar = fromRules("t", [{ id: "x", title: "X", on: "07-04" }]);

    for (const year of years(2020, 2030)) {
      expect(hits(calendar, `${year}-01-01`, `${year}-12-31`, "x")).toStrictEqual([
        `${year}-07-04`,
      ]);
    }
  });

  it("never puts 29 February into a common year, 1900 and 2100 included", () => {
    const calendar = fromRules("t", [{ id: "leap", title: "Leap", on: "02-29" }]);

    for (const year of years(1896, 2104)) {
      const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      const found = hits(calendar, `${year}-02-27`, `${year}-03-02`, "leap");

      expect(found).toStrictEqual(leap ? [`${year}-02-29`] : []);
    }
  });

  it("puts Good Friday on one Friday a year, two days before Easter Sunday", () => {
    const calendar = fromRules("t", [
      { id: "good-friday", title: "Good Friday", on: { easter: -2 } },
      { id: "easter", title: "Easter", on: { easter: 0 } },
    ]);

    for (const year of years(1900, 2100)) {
      const [friday, ...more] = hits(calendar, `${year}-03-20`, `${year}-04-23`, "good-friday");
      const [sunday] = hits(calendar, `${year}-03-22`, `${year}-04-25`, "easter");

      expect(more).toStrictEqual([]);
      expect(dayOfWeek(friday!)).toBe(FRIDAY);
      expect(dayOfWeek(sunday!)).toBe(SUNDAY);
      expect(daysBetween(friday!, sunday!)).toBe(2);
    }
  });

  it("puts the nth weekday of a month in that month, on that weekday, once", () => {
    const calendar = fromRules("t", [
      { id: "second-sunday", title: "2nd Sunday of May", on: { nth: 2, weekday: "sun", month: 5 } },
      { id: "last-monday", title: "Last Monday of May", on: { nth: -1, weekday: "mon", month: 5 } },
    ]);

    for (const year of years(2000, 2040)) {
      const [sunday, ...moreSundays] = hits(
        calendar,
        `${year}-04-25`,
        `${year}-06-07`,
        "second-sunday",
      );
      const [monday, ...moreMondays] = hits(
        calendar,
        `${year}-04-25`,
        `${year}-06-07`,
        "last-monday",
      );

      expect([moreSundays, moreMondays]).toStrictEqual([[], []]);
      expect([dayOfWeek(sunday!), dayOfWeek(monday!)]).toStrictEqual([SUNDAY, MONDAY]);
      expect(Number(sunday!.slice(8))).toBeGreaterThanOrEqual(8);
      expect(Number(sunday!.slice(8))).toBeLessThanOrEqual(14);
      expect(Number(monday!.slice(8))).toBeGreaterThanOrEqual(25);
    }
  });

  it("finds a 5th Monday of February only in a leap year starting February on a Monday", () => {
    const calendar = fromRules("t", [
      { id: "fifth", title: "5th Monday", on: { nth: 5, weekday: "mon", month: 2 } },
    ]);

    for (const year of years(2000, 2100)) {
      const expected = isDay(`${year}-02-29`) && dayOfWeek(`${year}-02-01`) === MONDAY;

      expect(hits(calendar, `${year}-02-01`, `${year}-03-07`, "fifth")).toStrictEqual(
        expected ? [`${year}-02-29`] : [],
      );
    }
  });

  it("starts Advent on a Sunday from 27 November to 3 December with four Sundays inside", () => {
    const calendar = fromRules("t", [
      {
        id: "advent",
        title: "Advent",
        from: { nth: 4, weekday: "sun", before: "12-25" },
        to: "12-24",
      },
    ]);

    for (const year of years(1900, 2100)) {
      const advent = hits(calendar, `${year}-11-20`, `${year}-12-31`, "advent");
      const sundays = advent.filter((day) => dayOfWeek(day) === SUNDAY);

      expect(dayOfWeek(advent[0]!)).toBe(SUNDAY);
      expect(advent[0]! >= `${year}-11-27` && advent[0]! <= `${year}-12-03`).toBe(true);
      expect(advent.at(-1)).toBe(`${year}-12-24`);
      expect(sundays).toHaveLength(4);
    }
  });

  it("returns a one-off date once in a lifetime", () => {
    const calendar = fromRules("t", [{ id: "launch", title: "Launch", on: "2026-06-15" }]);

    expect(hits(calendar, "2024-01-01", "2028-12-31", "launch")).toStrictEqual(["2026-06-15"]);
  });

  it("never fires outside since and until", () => {
    const calendar = fromRules("t", [
      { id: "x", title: "X", on: "06-01", since: 2024, until: 2025 },
    ]);

    expect(hits(calendar, "2022-01-01", "2027-12-31", "x")).toStrictEqual([
      "2024-06-01",
      "2025-06-01",
    ]);
  });
});

describe("intervals never leak", () => {
  it("covers exactly the days of the interval, over New Year too", () => {
    const calendar = fromRules("t", [{ id: "break", title: "Break", from: "12-20", to: "01-04" }]);

    expect(hits(calendar, "2026-01-05", "2026-12-19", "break")).toStrictEqual([]);
    expect(hits(calendar, "2026-12-01", "2027-01-31", "break")).toStrictEqual([
      ...days("2026-12-20", "2027-01-04"),
    ]);
  });

  it("never reports the same occurrence twice on a day", () => {
    const calendar = fromRules("t", [
      { id: "break", title: "Break", from: "12-20", to: "01-04" },
      { id: "year", title: "Year", from: "01-01", to: "12-31" },
    ]);

    for (const day of days("2025-12-01", "2027-01-31")) {
      const ids = calendar.on(day).map((entry) => entry.id);

      expect(ids).toStrictEqual([...new Set(ids)]);
    }
  });

  it("never stretches an interval past a year when its end is missing", () => {
    const calendar = fromRules("t", [{ id: "feb", title: "Feb", from: "02-01", to: "02-29" }]);

    expect(hits(calendar, "2025-01-01", "2027-12-31", "feb")).toStrictEqual([]);
  });
});

describe("calendars never mix", () => {
  const trips = fromRules("trips", [{ id: "trip", title: "Trip", from: "07-01", to: "07-10" }]);
  const work = fromRules("work", [{ id: "launch", title: "Launch", on: "07-20" }]);

  it("never returns an entry of a calendar with nothing on that day", () => {
    const calendar = createCalendar([trips, work]);

    expect(calendar.on("2026-07-05").map((entry) => entry.calendar)).toStrictEqual(["trips"]);
    expect(calendar.on("2026-07-20").map((entry) => entry.calendar)).toStrictEqual(["work"]);
    expect(calendar.on("2026-07-15")).toStrictEqual([]);
  });

  it("never returns a calendar's entries once it is left out", () => {
    const calendar = createCalendar([work]);

    for (const day of days("2026-06-25", "2026-07-15")) {
      expect(calendar.on(day)).toStrictEqual([]);
    }
  });
});

describe("every entry holds its day", () => {
  const calendar = createCalendar([
    fromRules("a", [
      { id: "break", title: "Break", from: "12-20", to: "01-04" },
      {
        id: "advent",
        title: "Advent",
        from: { nth: 4, weekday: "sun", before: "12-25" },
        to: "12-24",
      },
      { id: "easter-week", title: "Easter week", from: { easter: -6 }, to: { easter: 1 } },
      { id: "new-year", title: "New Year", on: "01-01" },
    ]),
    fromRules("b", [
      { id: "summer", title: "Summer", from: { nth: -1, weekday: "mon", month: 5 }, to: "09-01" },
      { id: "leap", title: "Leap", on: "02-29" },
    ]),
  ]);

  it("keeps start <= day <= end, real days only and no duplicates, day after day", () => {
    for (const day of days("2023-01-01", "2028-12-31")) {
      const entries: Occurrence[] = calendar.on(day);
      const keys = entries.map((entry) => `${entry.calendar}/${entry.id}/${entry.start}`);

      expect(keys).toStrictEqual([...new Set(keys)]);
      for (const entry of entries) {
        expect(isDay(entry.start) && isDay(entry.end)).toBe(true);
        expect(entry.start <= day && day <= entry.end).toBe(true);
      }
    }
  });
});

describe("malformed input never slips through", () => {
  it("rejects days that look right but are not", () => {
    const calendar = createCalendar([]);
    const malformed = [
      "2026-02-29",
      "2100-02-29",
      "2026-04-31",
      "2026-00-10",
      "2026-12-00",
      "2026-13-01",
      " 2026-12-24",
      "2026-12-24 ",
      "2026-12-24T00:00",
      "26-12-24",
      "2026/12/24",
      "",
    ];

    for (const day of malformed) {
      expect(() => calendar.on(day), day).toThrow(TypeError);
    }
  });
});

describe("on() and between() never disagree, even at the edge of the allowed shifts", () => {
  const edgy = createCalendar([
    fromRules("edgy", [
      {
        id: "late-start",
        title: "Late start",
        from: { date: "12-31", days: 366 },
        to: { date: "02-29", days: -59 },
      },
      { id: "early-start", title: "Early start", from: { date: "01-01", days: -366 }, to: "06-30" },
      {
        id: "far-sunday",
        title: "Far Sunday",
        from: { nth: 52, weekday: "sun", after: "12-31" },
        to: "12-31",
      },
      { id: "easter-far", title: "Easter far", from: { easter: 300 }, to: { easter: -60 } },
      { id: "long-shifted-end", title: "Long end", from: "07-01", to: { date: "07-01", days: -1 } },
      { id: "single", title: "Single", on: { nth: 52, weekday: "fri", before: "01-01", days: 2 } },
    ]),
  ]);

  it("returns every occurrence on each of its days, and nothing else", () => {
    const listed = edgy.between("2023-01-01", "2026-12-31");
    const key = (one: Occurrence) => `${one.id}/${one.start}/${one.end}`;

    for (const day of days("2023-01-01", "2026-12-31")) {
      const expected = listed.filter((one) => one.start <= day && day <= one.end).map(key);

      expect(edgy.on(day).map(key).sort(), day).toStrictEqual(expected.sort());
    }
  });
});
