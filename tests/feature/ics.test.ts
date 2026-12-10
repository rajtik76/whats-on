import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { type IcsData, fromIcs } from "../../src/ics/index.ts";
import { type Day, addDays, createCalendar, daysBetween, fromRules } from "../../src/index.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");

const google = fromIcs("holidays", fixture("google-cz-holidays-2026.ics"));
const family = fromIcs("family", fixture("apple-family.ics"));
const work = fromIcs("work", fixture("outlook-work.ics"));

const titles = (calendar: { on(day: Day): { title: string }[] }, day: Day) =>
  calendar.on(day).map((entry) => entry.title);

function startsOf(
  calendar: { on(day: Day): { id: string; start: Day }[] },
  id: string,
  from: Day,
  to: Day,
) {
  const starts = new Set<Day>();
  for (let day = from; day <= to; day = addDays(day, 1)) {
    calendar.on(day).forEach((entry) => entry.id === id && starts.add(entry.start));
  }

  return [...starts];
}

describe("a Google public holiday calendar", () => {
  it("lists the Czech holidays and observances of 2026 on their days", () => {
    expect(titles(google, "2026-12-24")).toStrictEqual(["Štědrý den"]);
    expect(titles(google, "2026-04-03")).toStrictEqual(["Velký pátek"]);
    expect(titles(google, "2026-05-10")).toStrictEqual(["Den matek"]);
    expect(titles(google, "2026-01-01").sort()).toStrictEqual([
      "Den obnovy samostatného českého státu",
      "Nový rok",
    ]);
    expect(titles(google, "2026-12-10")).toStrictEqual([]);
  });

  it("reads folded, escaped descriptions and marks the entries as all-day", () => {
    const [childrensDay] = google.on("2026-06-01");

    expect(childrensDay).toStrictEqual({
      id: childrensDay!.id,
      title: "Mezinárodní den dětí",
      start: "2026-06-01",
      end: "2026-06-01",
      data: {
        uid: childrensDay!.id,
        allDay: true,
        description:
          "Významný den\nPokud chcete skrýt významné dny, přejděte do nastavení Kalendáře Google > České státní svátky",
      },
    });
    expect(childrensDay!.id).toMatch(/@google\.com$/);
  });

  it("lists the December holidays with between()", () => {
    const december = createCalendar([google]).between("2026-12-01", "2026-12-31");

    expect(december.map((entry) => `${entry.start} ${entry.title}`)).toStrictEqual([
      "2026-12-24 Štědrý den",
      "2026-12-25 1. svátek vánoční",
      "2026-12-26 2. svátek vánoční",
    ]);
  });
});

describe("an Apple family calendar", () => {
  it("repeats the swimming lessons on Mondays and Wednesdays until mid-December", () => {
    expect(startsOf(family, "swimming-7F3A@family", "2026-09-01", "2026-12-31")).toStrictEqual([
      "2026-09-07",
      "2026-09-09",
      "2026-09-14",
      "2026-09-16",
      "2026-09-21",
      "2026-09-23",
      "2026-09-28",
      "2026-09-30",
      "2026-10-05",
      "2026-10-07",
      "2026-10-12",
      "2026-10-14",
      "2026-10-19",
      "2026-10-21",
      "2026-10-26",
      "2026-11-02",
      "2026-11-05",
      "2026-11-09",
      "2026-11-11",
      "2026-11-16",
      "2026-11-18",
      "2026-11-23",
      "2026-11-25",
      "2026-11-30",
      "2026-12-02",
      "2026-12-07",
      "2026-12-14",
      "2026-12-16",
    ]);
  });

  it("skips the excluded holiday, moves one lesson and drops the cancelled one", () => {
    expect(titles(family, "2026-10-28")).toStrictEqual([]);
    expect(titles(family, "2026-11-04")).toStrictEqual([]);
    expect(titles(family, "2026-11-05")).toStrictEqual(["Swimming lessons (moved)"]);
    expect(titles(family, "2026-12-09")).toStrictEqual([]);
    expect(titles(family, "2026-12-16")).toStrictEqual(["Swimming lessons"]);
    expect(titles(family, "2026-12-23")).toStrictEqual([]);
  });

  it("carries location, description and categories, unescaped", () => {
    expect(family.on("2026-09-07")).toStrictEqual([
      {
        id: "swimming-7F3A@family",
        title: "Swimming lessons",
        start: "2026-09-07",
        end: "2026-09-07",
        data: {
          uid: "swimming-7F3A@family",
          allDay: false,
          description: "Bring a towel\nand goggles",
          location: "Aquapark, Plzeň",
          categories: ["Kids", "Sport"],
        } satisfies IcsData,
      },
    ]);
  });

  it("repeats a birthday every year since 1990", () => {
    expect(family.on("2026-03-15")).toStrictEqual([
      {
        id: "birthday-anna@family",
        title: "Anna's birthday",
        start: "2026-03-15",
        end: "2026-03-15",
        data: { uid: "birthday-anna@family", allDay: true },
      },
    ]);
    expect(titles(family, "1989-03-15")).toStrictEqual([]);
    expect(titles(family, "2050-03-15")).toStrictEqual(["Anna's birthday"]);
  });

  it("puts the rent on the last day of every month", () => {
    expect(startsOf(family, "rent@family", "2025-12-01", "2026-05-31")).toStrictEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
    ]);
    expect(startsOf(family, "rent@family", "2028-02-01", "2028-02-29")).toStrictEqual([
      "2028-02-29",
    ]);
  });

  it("runs a trip over New Year, its DTEND being the day after", () => {
    const trip = {
      id: "mountains@family",
      title: "Mountains",
      start: "2026-12-27",
      end: "2027-01-02",
      data: {
        uid: "mountains@family",
        allDay: true,
        location: "Špindlerův Mlýn",
        url: "https://example.com/cabin?id=42",
      },
    };

    expect(family.on("2026-12-27")).toStrictEqual([trip]);
    expect(family.on("2027-01-02")).toStrictEqual([trip]);
    expect(titles(family, "2027-01-03")).toStrictEqual([]);
  });

  it("puts a party past midnight on both days in its own time zone", () => {
    expect(
      family.on("2027-01-01").map((entry) => [entry.title, entry.start, entry.end]),
    ).toStrictEqual([
      ["Mountains", "2026-12-27", "2027-01-02"],
      ["New Year's Eve party", "2026-12-31", "2027-01-01"],
    ]);
  });
});

describe("time zones", () => {
  const flight = (timeZone: string) =>
    fromIcs("family", fixture("apple-family.ics"), { timeZone })
      .on("2026-12-21")
      .concat(fromIcs("family", fixture("apple-family.ics"), { timeZone }).on("2026-12-20"))
      .filter((entry) => entry.title === "Flight to New York")
      .map((entry) => [entry.start, entry.end]);

  it("reads a UTC flight on the days it spans in the asked zone", () => {
    expect(flight("Europe/Prague")).toStrictEqual([["2026-12-21", "2026-12-21"]]);
    expect(flight("America/New_York")).toStrictEqual([
      ["2026-12-20", "2026-12-21"],
      ["2026-12-20", "2026-12-21"],
    ]);
    expect(flight("UTC")).toStrictEqual([
      ["2026-12-20", "2026-12-21"],
      ["2026-12-20", "2026-12-21"],
    ]);
  });

  it("moves a Prague party to New York's day when asked", () => {
    const newYork = fromIcs("family", fixture("apple-family.ics"), {
      timeZone: "America/New_York",
    });
    const party = (day: Day) => newYork.on(day).filter((entry) => entry.id === "party@family");

    expect(party("2026-12-31").map((entry) => [entry.start, entry.end])).toStrictEqual([
      ["2026-12-31", "2026-12-31"],
    ]);
    expect(party("2027-01-01")).toStrictEqual([]);
  });

  it("keeps all-day events on their dates in any zone", () => {
    const tokyo = fromIcs("family", fixture("apple-family.ics"), { timeZone: "Asia/Tokyo" });

    expect(titles(tokyo, "2026-03-15")).toStrictEqual(["Anna's birthday"]);
  });

  it("rejects an unknown time zone", () => {
    expect(() => fromIcs("x", "", { timeZone: "Mars/Olympus" })).toThrow(RangeError);
  });
});

describe("an Outlook work calendar", () => {
  it("reads a Windows time zone as local time and repeats Patch Tuesday monthly", () => {
    expect(startsOf(work, work.on("2026-01-13")[0]!.id, "2026-01-01", "2026-12-31")).toStrictEqual([
      "2026-01-13",
      "2026-02-10",
      "2026-03-10",
      "2026-04-14",
      "2026-05-12",
      "2026-06-09",
      "2026-07-14",
      "2026-08-11",
      "2026-09-08",
      "2026-10-13",
      "2026-11-10",
      "2026-12-08",
    ]);
  });

  it("stops a course after ten lessons", () => {
    const course = startsOf(work, work.on("2026-09-15")[0]!.id, "2026-09-01", "2026-12-31");

    expect(course).toHaveLength(10);
    expect(course.at(-1)).toBe("2026-11-17");
  });

  it("runs the stand-up on weekdays up to its UTC end, read as the whole local day", () => {
    const standup = work.on("2026-11-30")[0]!.id;
    const days = startsOf(work, standup, "2026-11-28", "2026-12-31");

    expect(days).toHaveLength(15);
    expect(days.at(-1)).toBe("2026-12-18");
  });

  it("keeps a multi-day offsite as one entry", () => {
    expect(
      work.on("2026-10-14").map((entry) => [entry.title, entry.start, entry.end]),
    ).toStrictEqual([["Team offsite", "2026-10-12", "2026-10-14"]]);
  });
});

describe("ICS calendars next to rules", () => {
  const app = createCalendar([
    google,
    family,
    fromRules("church", [
      {
        id: "advent",
        title: "Advent",
        from: { nth: 4, weekday: "sun", before: "12-25" },
        to: "12-24",
      },
    ]),
  ]);

  it("answers what is on Christmas Eve across feeds and rules", () => {
    expect(app.on("2026-12-24").map((entry) => `${entry.calendar}: ${entry.title}`)).toStrictEqual([
      "holidays: Štědrý den",
      "church: Advent",
    ]);
  });

  it("counts Advent candles while the swimming lessons go on", () => {
    const day = "2026-12-14";
    const advent = app.on(day).find((entry) => entry.id === "advent")!;

    expect(Math.floor(daysBetween(advent.start, day) / 7) + 1).toBe(3);
    expect(titles(app, day)).toContain("Swimming lessons");
  });

  it("agrees between on() and between() for every day of 2026", () => {
    const listed = app.between("2026-01-01", "2026-12-31");
    const key = (entry: { calendar: string; id: string; start: Day; end: Day }) =>
      `${entry.calendar}/${entry.id}/${entry.start}/${entry.end}`;

    for (let day = "2026-01-01"; day <= "2026-12-31"; day = addDays(day, 1)) {
      const expected = listed.filter((entry) => entry.start <= day && day <= entry.end).map(key);

      expect(app.on(day).map(key).sort(), day).toStrictEqual(expected.sort());
    }
  });
});
