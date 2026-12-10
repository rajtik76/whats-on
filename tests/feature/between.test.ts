import { describe, expect, it } from "vite-plus/test";
import { type Calendar, addDays, createCalendar, fromRules } from "../../src/index.ts";
import { entry } from "./helpers.ts";

const usHolidays = fromRules("us-holidays", [
  { id: "new-year", title: "New Year's Day", on: "01-01" },
  { id: "mlk-day", title: "Martin Luther King Jr. Day", on: { nth: 3, weekday: "mon", month: 1 } },
  { id: "memorial-day", title: "Memorial Day", on: { nth: -1, weekday: "mon", month: 5 } },
  { id: "independence-day", title: "Independence Day", on: "07-04" },
  { id: "thanksgiving", title: "Thanksgiving", on: { nth: 4, weekday: "thu", month: 11 } },
  { id: "christmas", title: "Christmas Day", on: "12-25" },
]);

const church = fromRules("church", [
  {
    id: "advent",
    title: "Advent",
    from: { nth: 4, weekday: "sun", before: "12-25" },
    to: "12-24",
  },
  { id: "christmastide", title: "Christmastide", from: "12-25", to: "01-05" },
  { id: "epiphany", title: "Epiphany", on: "01-06" },
]);

const school = fromRules("school", [
  { id: "winter-break", title: "Winter break", from: "12-21", to: "01-01" },
]);

const summary = (found: { start: string; end: string; id: string; calendar: string }[]) =>
  found.map((one) => `${one.start}..${one.end} ${one.calendar}/${one.id}`);

describe("between", () => {
  it("lists the US holidays of the coming year once each, in date order", () => {
    const today = "2026-12-10";

    expect(summary(createCalendar([usHolidays]).between(today, addDays(today, 364)))).toStrictEqual(
      [
        "2026-12-25..2026-12-25 us-holidays/christmas",
        "2027-01-01..2027-01-01 us-holidays/new-year",
        "2027-01-18..2027-01-18 us-holidays/mlk-day",
        "2027-05-31..2027-05-31 us-holidays/memorial-day",
        "2027-07-04..2027-07-04 us-holidays/independence-day",
        "2027-11-25..2027-11-25 us-holidays/thanksgiving",
      ],
    );
  });

  it("includes periods already running at the start, once, with their real bounds", () => {
    expect(summary(createCalendar([church]).between("2026-12-10", "2026-12-31"))).toStrictEqual([
      "2026-11-29..2026-12-24 church/advent",
      "2026-12-25..2027-01-05 church/christmastide",
    ]);
  });

  it("orders overlapping periods and days of several calendars by start", () => {
    const calendar = createCalendar([usHolidays, church, school]);

    expect(summary(calendar.between("2026-12-20", "2027-01-06"))).toStrictEqual([
      "2026-11-29..2026-12-24 church/advent",
      "2026-12-21..2027-01-01 school/winter-break",
      "2026-12-25..2026-12-25 us-holidays/christmas",
      "2026-12-25..2027-01-05 church/christmastide",
      "2027-01-01..2027-01-01 us-holidays/new-year",
      "2027-01-06..2027-01-06 church/epiphany",
    ]);
  });

  it("keeps calendar order for entries starting the same day", () => {
    const calendar = createCalendar([church, usHolidays]);

    expect(summary(calendar.between("2026-12-25", "2026-12-25"))).toStrictEqual([
      "2026-12-25..2027-01-05 church/christmastide",
      "2026-12-25..2026-12-25 us-holidays/christmas",
    ]);
  });

  it("returns each yearly occurrence of a period separately", () => {
    expect(summary(createCalendar([school]).between("2025-12-01", "2027-01-31"))).toStrictEqual([
      "2025-12-21..2026-01-01 school/winter-break",
      "2026-12-21..2027-01-01 school/winter-break",
    ]);
  });

  it("returns full entries, the same as on() for a single day", () => {
    const calendar = createCalendar([usHolidays, church]);

    expect(calendar.between("2026-12-25", "2026-12-25")).toStrictEqual(calendar.on("2026-12-25"));
    expect(calendar.between("2027-07-04", "2027-07-04")).toStrictEqual([
      entry("us-holidays", "independence-day", "Independence Day", "2027-07-04"),
    ]);
  });

  it("finds the next upcoming occurrence of each holiday, like a 'coming up' list", () => {
    const today = "2026-12-26";
    const upcoming = createCalendar([usHolidays, church])
      .between(today, addDays(today, 364))
      .filter((one) => one.start >= today);
    const firstOfEach = [
      ...new Map(upcoming.reverse().map((one) => [one.id, one])).values(),
    ].reverse();

    expect(firstOfEach.map((one) => `${one.start} ${one.id}`)).toStrictEqual([
      "2027-01-01 new-year",
      "2027-01-06 epiphany",
      "2027-01-18 mlk-day",
      "2027-05-31 memorial-day",
      "2027-07-04 independence-day",
      "2027-11-25 thanksgiving",
      "2027-11-28 advent",
      "2027-12-25 christmas",
      "2027-12-25 christmastide",
    ]);
  });

  it("finds a leap-day birthday only in the leap year of the range", () => {
    const birthdays = fromRules("birthdays", [{ id: "leo", title: "Leo's birthday", on: "02-29" }]);

    expect(summary(createCalendar([birthdays]).between("2026-01-01", "2028-12-31"))).toStrictEqual([
      "2028-02-29..2028-02-29 birthdays/leo",
    ]);
  });

  it("finds a long one-off project once, however wide the range", () => {
    const work = fromRules("work", [
      { id: "project", title: "Project", from: "2026-01-01", to: "2027-06-30" },
    ]);

    expect(summary(createCalendar([work]).between("2025-06-01", "2028-01-01"))).toStrictEqual([
      "2026-01-01..2027-06-30 work/project",
    ]);
  });

  it("returns a custom calendar's daily entries day by day", () => {
    const daily: Calendar = {
      id: "daily",
      on: (day) => [{ id: "standup", title: "Standup", start: day, end: day }],
    };

    expect(summary(createCalendar([daily]).between("2026-12-30", "2027-01-01"))).toStrictEqual([
      "2026-12-30..2026-12-30 daily/standup",
      "2026-12-31..2026-12-31 daily/standup",
      "2027-01-01..2027-01-01 daily/standup",
    ]);
  });

  it("keeps rules sharing an id and dates apart, as on() does", () => {
    const calendar = createCalendar([
      fromRules("shifts", [
        { id: "shift", title: "Morning shift", on: "01-01", data: { from: 6 } },
        { id: "shift", title: "Night shift", on: "01-01", data: { from: 22 } },
      ]),
    ]);

    expect(calendar.between("2025-12-30", "2026-01-02")).toStrictEqual(calendar.on("2026-01-01"));
    expect(calendar.between("2026-01-01", "2026-01-01").map((one) => one.title)).toStrictEqual([
      "Morning shift",
      "Night shift",
    ]);
  });

  it("returns nothing for a quiet range", () => {
    expect(createCalendar([usHolidays]).between("2026-08-01", "2026-08-31")).toStrictEqual([]);
  });

  it("rejects a range that ends before it starts, or malformed days", () => {
    const calendar = createCalendar([usHolidays]);

    expect(() => calendar.between("2026-12-31", "2026-12-01")).toThrow(RangeError);
    expect(() => calendar.between("2026-12-01", "2026-12-32")).toThrow(TypeError);
    expect(() => calendar.between("tomorrow", "2026-12-01")).toThrow(TypeError);
  });
});
