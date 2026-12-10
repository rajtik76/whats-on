import { describe, expect, it } from "vite-plus/test";
import {
  type Calendar,
  type Day,
  addDays,
  createCalendar,
  daysBetween,
  fromRules,
  toDay,
} from "../../src/index.ts";
import { entry, sweep } from "./helpers.ts";

const usHolidays = fromRules("us-holidays", [
  { id: "new-year", title: "New Year's Day", on: "01-01" },
  { id: "mlk-day", title: "Martin Luther King Jr. Day", on: { nth: 3, weekday: "mon", month: 1 } },
  { id: "presidents-day", title: "Presidents' Day", on: { nth: 3, weekday: "mon", month: 2 } },
  { id: "memorial-day", title: "Memorial Day", on: { nth: -1, weekday: "mon", month: 5 } },
  { id: "juneteenth", title: "Juneteenth", on: "06-19", since: 2021 },
  { id: "independence-day", title: "Independence Day", on: "07-04" },
  { id: "labor-day", title: "Labor Day", on: { nth: 1, weekday: "mon", month: 9 } },
  { id: "columbus-day", title: "Columbus Day", on: { nth: 2, weekday: "mon", month: 10 } },
  { id: "veterans-day", title: "Veterans Day", on: "11-11" },
  { id: "thanksgiving", title: "Thanksgiving", on: { nth: 4, weekday: "thu", month: 11 } },
  { id: "christmas", title: "Christmas Day", on: "12-25" },
]);

const church = fromRules("church", [
  { id: "ash-wednesday", title: "Ash Wednesday", on: { easter: -46 } },
  { id: "lent", title: "Lent", from: { easter: -46 }, to: { easter: -1 } },
  { id: "palm-sunday", title: "Palm Sunday", on: { easter: -7 } },
  { id: "good-friday", title: "Good Friday", on: { easter: -2 } },
  { id: "easter", title: "Easter Sunday", on: { easter: 0 } },
  { id: "ascension", title: "Ascension Day", on: { easter: 39 } },
  { id: "pentecost", title: "Pentecost", on: { easter: 49 } },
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
  { id: "school-year", title: "School year", from: "09-01", to: "06-30" },
  { id: "winter-break", title: "Winter break", from: "12-21", to: "01-01" },
  { id: "spring-break", title: "Spring break", from: "2027-03-15", to: "2027-03-19" },
]);

const family = fromRules("family", [
  { id: "mothers-day", title: "Mother's Day", on: { nth: 2, weekday: "sun", month: 5 } },
  { id: "fathers-day", title: "Father's Day", on: { nth: 3, weekday: "sun", month: 6 } },
  { id: "leo", title: "Leo's birthday", on: "02-29" },
]);

function datesOf(calendar: Calendar, year: number): string[] {
  const found: string[] = [];
  for (let day: Day = `${year}-01-01`; day <= `${year}-12-31`; day = addDays(day, 1)) {
    found.push(...calendar.on(day).map((one) => `${day} ${one.id}`));
  }

  return found;
}

describe("US federal holidays", () => {
  it("lists the eleven holidays of 2026 on their dates", () => {
    expect(datesOf(usHolidays, 2026)).toStrictEqual([
      "2026-01-01 new-year",
      "2026-01-19 mlk-day",
      "2026-02-16 presidents-day",
      "2026-05-25 memorial-day",
      "2026-06-19 juneteenth",
      "2026-07-04 independence-day",
      "2026-09-07 labor-day",
      "2026-10-12 columbus-day",
      "2026-11-11 veterans-day",
      "2026-11-26 thanksgiving",
      "2026-12-25 christmas",
    ]);
  });

  it("moves the weekday holidays in 2027", () => {
    expect(datesOf(usHolidays, 2027)).toStrictEqual([
      "2027-01-01 new-year",
      "2027-01-18 mlk-day",
      "2027-02-15 presidents-day",
      "2027-05-31 memorial-day",
      "2027-06-19 juneteenth",
      "2027-07-04 independence-day",
      "2027-09-06 labor-day",
      "2027-10-11 columbus-day",
      "2027-11-11 veterans-day",
      "2027-11-25 thanksgiving",
      "2027-12-25 christmas",
    ]);
  });

  it("has no Juneteenth before it became a holiday in 2021", () => {
    expect(usHolidays.on("2020-06-19")).toStrictEqual([]);
    expect(usHolidays.on("2021-06-19")).toStrictEqual([
      { id: "juneteenth", title: "Juneteenth", start: "2021-06-19", end: "2021-06-19" },
    ]);
  });
});

describe("church year", () => {
  it("follows Easter through 2026", () => {
    expect(
      datesOf(church, 2026).filter((line) => !/advent|lent|christmastide/.test(line)),
    ).toStrictEqual([
      "2026-01-06 epiphany",
      "2026-02-18 ash-wednesday",
      "2026-03-29 palm-sunday",
      "2026-04-03 good-friday",
      "2026-04-05 easter",
      "2026-05-14 ascension",
      "2026-05-24 pentecost",
    ]);
  });

  it("follows an early Easter in 2027 and a late one in 2038", () => {
    expect(church.on("2027-03-28").map((one) => one.id)).toStrictEqual(["easter"]);
    expect(church.on("2027-02-10").map((one) => one.id)).toStrictEqual(["ash-wednesday", "lent"]);
    expect(church.on("2038-04-25").map((one) => one.id)).toStrictEqual(["easter"]);
    expect(church.on("2038-03-10").map((one) => one.id)).toStrictEqual(["ash-wednesday", "lent"]);
  });

  it("runs Lent from Ash Wednesday to Holy Saturday, with Palm Sunday and Good Friday inside", () => {
    const lent = entry("church", "lent", "Lent", "2026-02-18", "2026-04-04");
    const calendar = createCalendar([church]);

    expect(calendar.on("2026-02-17")).toStrictEqual([]);
    expect(calendar.on("2026-02-18")).toStrictEqual([
      entry("church", "ash-wednesday", "Ash Wednesday", "2026-02-18"),
      lent,
    ]);
    expect(calendar.on("2026-03-29")).toStrictEqual([
      lent,
      entry("church", "palm-sunday", "Palm Sunday", "2026-03-29"),
    ]);
    expect(calendar.on("2026-04-03")).toStrictEqual([
      lent,
      entry("church", "good-friday", "Good Friday", "2026-04-03"),
    ]);
    expect(calendar.on("2026-04-04")).toStrictEqual([lent]);
    expect(calendar.on("2026-04-05")).toStrictEqual([
      entry("church", "easter", "Easter Sunday", "2026-04-05"),
    ]);
  });

  it("goes from Advent through Christmastide to Epiphany", () => {
    const calendar = createCalendar([church]);
    const advent = entry("church", "advent", "Advent", "2026-11-29", "2026-12-24");
    const christmastide = entry(
      "church",
      "christmastide",
      "Christmastide",
      "2026-12-25",
      "2027-01-05",
    );

    expect(sweep(calendar, "2026-12-24", "2026-12-25")).toStrictEqual({
      "2026-12-24": [advent],
      "2026-12-25": [christmastide],
    });
    expect(sweep(calendar, "2027-01-05", "2027-01-07")).toStrictEqual({
      "2027-01-05": [christmastide],
      "2027-01-06": [entry("church", "epiphany", "Epiphany", "2027-01-06")],
      "2027-01-07": [],
    });
  });

  it("counts the candles on the Advent wreath through December 2026", () => {
    const candles = (day: Day) => {
      const advent = church.on(day).find((one) => one.id === "advent");

      return advent ? Math.floor(daysBetween(advent.start, day) / 7) + 1 : 0;
    };

    expect(
      [
        "2026-11-28",
        "2026-11-29",
        "2026-12-06",
        "2026-12-10",
        "2026-12-13",
        "2026-12-20",
        "2026-12-24",
        "2026-12-25",
      ].map(candles),
    ).toStrictEqual([0, 1, 2, 2, 3, 4, 4, 0]);
  });
});

describe("daylight saving time", () => {
  const clocks = fromRules("clocks", [
    {
      id: "us-dst",
      title: "US daylight saving time",
      from: { nth: 2, weekday: "sun", month: 3 },
      to: { nth: 1, weekday: "sun", month: 11 },
    },
    {
      id: "eu-summer-time",
      title: "EU summer time",
      from: { nth: -1, weekday: "sun", month: 3 },
      to: { nth: -1, weekday: "sun", month: 10 },
    },
  ]);
  const us = entry("clocks", "us-dst", "US daylight saving time", "2026-03-08", "2026-11-01");
  const eu = entry("clocks", "eu-summer-time", "EU summer time", "2026-03-29", "2026-10-25");

  it("overlaps the US and EU periods with their own bounds", () => {
    const calendar = createCalendar([clocks]);

    expect(calendar.on("2026-03-07")).toStrictEqual([]);
    expect(calendar.on("2026-03-08")).toStrictEqual([us]);
    expect(calendar.on("2026-03-29")).toStrictEqual([us, eu]);
    expect(calendar.on("2026-10-25")).toStrictEqual([us, eu]);
    expect(calendar.on("2026-10-26")).toStrictEqual([us]);
    expect(calendar.on("2026-11-01")).toStrictEqual([us]);
    expect(calendar.on("2026-11-02")).toStrictEqual([]);
  });
});

describe("a family app", () => {
  const app = createCalendar([usHolidays, church, school, family]);
  const schoolYear = entry("school", "school-year", "School year", "2026-09-01", "2027-06-30");
  const winterBreak = entry("school", "winter-break", "Winter break", "2026-12-21", "2027-01-01");
  const christmastide = entry(
    "church",
    "christmastide",
    "Christmastide",
    "2026-12-25",
    "2027-01-05",
  );

  it("shows everything on Christmas Eve, Christmas Day and New Year's Day", () => {
    expect(app.on("2026-12-24")).toStrictEqual([
      entry("church", "advent", "Advent", "2026-11-29", "2026-12-24"),
      schoolYear,
      winterBreak,
    ]);
    expect(app.on("2026-12-25")).toStrictEqual([
      entry("us-holidays", "christmas", "Christmas Day", "2026-12-25"),
      christmastide,
      schoolYear,
      winterBreak,
    ]);
    expect(app.on("2027-01-01")).toStrictEqual([
      entry("us-holidays", "new-year", "New Year's Day", "2027-01-01"),
      christmastide,
      schoolYear,
      winterBreak,
    ]);
    expect(app.on("2027-01-02")).toStrictEqual([christmastide, schoolYear]);
  });

  it("shows Thanksgiving during school and Mother's Day near the end of the school year", () => {
    expect(app.on("2026-11-26")).toStrictEqual([
      entry("us-holidays", "thanksgiving", "Thanksgiving", "2026-11-26"),
      schoolYear,
    ]);
    expect(app.on("2026-05-10")).toStrictEqual([
      entry("school", "school-year", "School year", "2025-09-01", "2026-06-30"),
      entry("family", "mothers-day", "Mother's Day", "2026-05-10"),
    ]);
  });

  it("shows nothing school-related in the summer holidays", () => {
    expect(app.on("2026-07-04")).toStrictEqual([
      entry("us-holidays", "independence-day", "Independence Day", "2026-07-04"),
    ]);
    expect(app.on("2026-08-31")).toStrictEqual([]);
    expect(app.on("2026-09-01")).toStrictEqual([schoolYear]);
  });

  it("puts the one-off spring break inside the school year once", () => {
    const springBreak = entry("school", "spring-break", "Spring break", "2027-03-15", "2027-03-19");

    const lent = entry("church", "lent", "Lent", "2027-02-10", "2027-03-27");

    expect(app.on("2027-03-15")).toStrictEqual([lent, schoolYear, springBreak]);
    expect(app.on("2027-03-20")).toStrictEqual([lent, schoolYear]);
    expect(app.on("2028-03-15")).toStrictEqual([
      entry("church", "lent", "Lent", "2028-03-01", "2028-04-15"),
      entry("school", "school-year", "School year", "2027-09-01", "2028-06-30"),
    ]);
  });

  it("celebrates a leap-day birthday only in leap years", () => {
    expect(app.on("2027-02-28").map((one) => one.id)).toStrictEqual(["lent", "school-year"]);
    expect(app.on("2028-02-29").map((one) => one.id)).toStrictEqual(["school-year", "leo"]);
  });

  it("answers by the local day of the user, not the server", () => {
    const lateEveningInNewYork = Date.UTC(2026, 11, 25, 4, 30);
    const ids = (zone: string) => app.on(toDay(lateEveningInNewYork, zone)).map((one) => one.id);

    expect(toDay(lateEveningInNewYork, "America/New_York")).toBe("2026-12-24");
    expect(ids("America/New_York")).toStrictEqual(["advent", "school-year", "winter-break"]);
    expect(toDay(lateEveningInNewYork, "Europe/Prague")).toBe("2026-12-25");
    expect(ids("Europe/Prague")).toStrictEqual([
      "christmas",
      "christmastide",
      "school-year",
      "winter-break",
    ]);
  });

  it("loads the same app from JSON rules", () => {
    const json = JSON.stringify([
      { id: "anniversary", title: "Anniversary", on: "09-12", data: { years: 10 } },
    ]);
    const fromJson = createCalendar([app, fromRules("json", JSON.parse(json))]);

    expect(fromJson.on("2026-09-12")).toStrictEqual([
      schoolYear,
      { ...entry("json", "anniversary", "Anniversary", "2026-09-12"), data: { years: 10 } },
    ]);
  });
});

describe("clock changes", () => {
  const clocks = fromRules("clocks", [
    {
      id: "eu-summer-time",
      title: "EU summer time",
      from: { nth: -1, weekday: "sun", month: 3 },
      to: { nth: -1, weekday: "sun", month: 10 },
    },
    {
      id: "us-dst",
      title: "US daylight saving time",
      from: { nth: 2, weekday: "sun", month: 3 },
      to: { nth: 1, weekday: "sun", month: 11 },
    },
    {
      id: "au-dst",
      title: "Sydney daylight saving time",
      from: { nth: 1, weekday: "sun", month: 10 },
      to: { nth: 1, weekday: "sun", month: 4 },
    },
  ]);

  const at = (iso: string) => Date.parse(iso);

  it("reads the right Prague day around the spring change, when 02:00 jumps to 03:00", () => {
    expect(toDay(at("2026-03-28T22:59Z"), "Europe/Prague")).toBe("2026-03-28");
    expect(toDay(at("2026-03-28T23:00Z"), "Europe/Prague")).toBe("2026-03-29");
    expect(toDay(at("2026-03-29T00:59Z"), "Europe/Prague")).toBe("2026-03-29");
    expect(toDay(at("2026-03-29T01:00Z"), "Europe/Prague")).toBe("2026-03-29");
    expect(toDay(at("2026-03-29T21:59Z"), "Europe/Prague")).toBe("2026-03-29");
    expect(toDay(at("2026-03-29T22:00Z"), "Europe/Prague")).toBe("2026-03-30");
  });

  it("reads the right Prague day around the autumn change, when 03:00 falls back to 02:00", () => {
    expect(toDay(at("2026-10-24T21:59Z"), "Europe/Prague")).toBe("2026-10-24");
    expect(toDay(at("2026-10-24T22:00Z"), "Europe/Prague")).toBe("2026-10-25");
    expect(toDay(at("2026-10-25T00:30Z"), "Europe/Prague")).toBe("2026-10-25");
    expect(toDay(at("2026-10-25T01:30Z"), "Europe/Prague")).toBe("2026-10-25");
    expect(toDay(at("2026-10-25T22:59Z"), "Europe/Prague")).toBe("2026-10-25");
    expect(toDay(at("2026-10-25T23:00Z"), "Europe/Prague")).toBe("2026-10-26");
  });

  it("reads the right New York day around both changes", () => {
    expect(toDay(at("2026-03-08T04:59Z"), "America/New_York")).toBe("2026-03-07");
    expect(toDay(at("2026-03-08T05:00Z"), "America/New_York")).toBe("2026-03-08");
    expect(toDay(at("2026-03-09T03:59Z"), "America/New_York")).toBe("2026-03-08");
    expect(toDay(at("2026-03-09T04:00Z"), "America/New_York")).toBe("2026-03-09");
    expect(toDay(at("2026-11-01T03:59Z"), "America/New_York")).toBe("2026-10-31");
    expect(toDay(at("2026-11-01T04:00Z"), "America/New_York")).toBe("2026-11-01");
    expect(toDay(at("2026-11-02T04:59Z"), "America/New_York")).toBe("2026-11-01");
    expect(toDay(at("2026-11-02T05:00Z"), "America/New_York")).toBe("2026-11-02");
  });

  it("tells the app when the clocks change today, from start and end", () => {
    const change = (moment: number, zone: string, id: string) => {
      const day = toDay(moment, zone);
      const period = clocks.on(day).find((one) => one.id === id);

      if (period?.start === day) {
        return "forward";
      }

      return period?.end === day ? "back" : "none";
    };

    expect(change(at("2026-03-29T10:00Z"), "Europe/Prague", "eu-summer-time")).toBe("forward");
    expect(change(at("2026-03-30T10:00Z"), "Europe/Prague", "eu-summer-time")).toBe("none");
    expect(change(at("2026-10-25T10:00Z"), "Europe/Prague", "eu-summer-time")).toBe("back");
    expect(change(at("2026-03-08T15:00Z"), "America/New_York", "us-dst")).toBe("forward");
    expect(change(at("2026-11-01T15:00Z"), "America/New_York", "us-dst")).toBe("back");
  });

  it("runs Sydney's summer time over New Year, with both ends moving", () => {
    const sydney2025 = entry(
      "clocks",
      "au-dst",
      "Sydney daylight saving time",
      "2025-10-05",
      "2026-04-05",
    );
    const sydney2026 = entry(
      "clocks",
      "au-dst",
      "Sydney daylight saving time",
      "2026-10-04",
      "2027-04-04",
    );
    const calendar = createCalendar([clocks]);
    const sydney = (day: Day) => calendar.on(day).filter((one) => one.id === "au-dst");

    expect(sydney("2026-03-01")).toStrictEqual([sydney2025]);
    expect(sydney("2026-04-05")).toStrictEqual([sydney2025]);
    expect(sydney("2026-04-06")).toStrictEqual([]);
    expect(sydney("2026-10-03")).toStrictEqual([]);
    expect(sydney("2026-10-04")).toStrictEqual([sydney2026]);
    expect(sydney("2027-01-15")).toStrictEqual([sydney2026]);
    expect(toDay(at("2026-10-03T14:00Z"), "Australia/Sydney")).toBe("2026-10-04");
  });
});

describe("leap years", () => {
  const plans = fromRules("plans", [
    { id: "february", title: "February", from: "02-01", to: "03-01" },
    { id: "ski-trip", title: "Ski trip", from: "02-25", to: "03-03" },
    {
      id: "last-sunday",
      title: "Last Sunday of February",
      on: { nth: -1, weekday: "sun", month: 2 },
    },
  ]);
  const length = (day: Day, id: string) => {
    const found = plans.on(day).find((one) => one.id === id)!;

    return daysBetween(found.start, found.end) + 1;
  };

  it("makes a period over February a day longer in a leap year", () => {
    expect(length("2027-02-10", "february")).toBe(29);
    expect(length("2028-02-10", "february")).toBe(30);
    expect(length("2027-02-26", "ski-trip")).toBe(7);
    expect(length("2028-02-26", "ski-trip")).toBe(8);
  });

  it("includes 29 February in a period only when it exists", () => {
    expect(plans.on("2028-02-29").map((one) => one.id)).toStrictEqual(["february", "ski-trip"]);
    expect(plans.on("2027-02-28").map((one) => one.id)).toStrictEqual([
      "february",
      "ski-trip",
      "last-sunday",
    ]);
    expect(plans.on("2027-03-01").map((one) => one.id)).toStrictEqual(["february", "ski-trip"]);
  });

  it("knows 2000 was a leap year and 2100 will not be", () => {
    expect(length("2000-02-10", "february")).toBe(30);
    expect(length("2100-02-10", "february")).toBe(29);
  });

  it("lands the last Sunday of February on 29 February when the leap year allows", () => {
    expect(plans.on("2026-02-22").map((one) => one.id)).toContain("last-sunday");
    expect(plans.on("2027-02-28").map((one) => one.id)).toContain("last-sunday");
    expect(plans.on("2032-02-29").map((one) => one.id)).toContain("last-sunday");
    expect(plans.on("2032-02-22").map((one) => one.id)).not.toContain("last-sunday");
  });
});
