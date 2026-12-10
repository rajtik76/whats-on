import { describe, expect, it } from "vite-plus/test";
import { addDays, daysBetween } from "../../../src/index.ts";
import { calendarOf, starts } from "./helpers.ts";

const ny = (date: string, rule: string, ...more: string[]) => [
  `DTSTART;TZID=America/New_York:${date}T090000`,
  `RRULE:${rule}`,
  ...more,
];

describe("RFC 5545 examples", () => {
  it("repeats daily for 10 occurrences, every other day and every 10 days", () => {
    expect(starts(ny("19970902", "FREQ=DAILY;COUNT=10"), "1997-08-01", "1997-12-31")).toStrictEqual(
      Array.from({ length: 10 }, (_, index) => addDays("1997-09-02", index)),
    );
    expect(
      starts(ny("19970902", "FREQ=DAILY;INTERVAL=10;COUNT=5"), "1997-09-01", "1997-12-31"),
    ).toStrictEqual(["1997-09-02", "1997-09-12", "1997-09-22", "1997-10-02", "1997-10-12"]);
    expect(
      starts(ny("19970902", "FREQ=DAILY;INTERVAL=2"), "1997-11-29", "1997-12-03"),
    ).toStrictEqual(["1997-11-29", "1997-12-01", "1997-12-03"]);
  });

  it("repeats every day in January for 3 years, yearly or daily", () => {
    const yearly = starts(
      ny("19980101", "FREQ=YEARLY;UNTIL=20000131T140000Z;BYMONTH=1;BYDAY=SU,MO,TU,WE,TH,FR,SA"),
      "1997-12-01",
      "2001-02-28",
    );
    const daily = starts(
      ny("19980101", "FREQ=DAILY;UNTIL=20000131T140000Z;BYMONTH=1"),
      "1997-12-01",
      "2001-02-28",
    );

    expect(yearly).toHaveLength(93);
    expect(daily).toStrictEqual(yearly);
    expect(yearly.at(-1)).toBe("2000-01-31");
  });

  it("repeats weekly, on Tuesday and Thursday, and every other week", () => {
    expect(
      starts(ny("19970902", "FREQ=WEEKLY;COUNT=10"), "1997-09-01", "1997-12-31"),
    ).toStrictEqual(Array.from({ length: 10 }, (_, index) => addDays("1997-09-02", index * 7)));
    expect(
      starts(
        ny("19970902", "FREQ=WEEKLY;UNTIL=19971007T000000Z;WKST=SU;BYDAY=TU,TH"),
        "1997-09-01",
        "1997-12-31",
      ),
    ).toStrictEqual([
      "1997-09-02",
      "1997-09-04",
      "1997-09-09",
      "1997-09-11",
      "1997-09-16",
      "1997-09-18",
      "1997-09-23",
      "1997-09-25",
      "1997-09-30",
      "1997-10-02",
    ]);
    expect(
      starts(
        ny("19970901", "FREQ=WEEKLY;INTERVAL=2;UNTIL=19971224T000000Z;WKST=SU;BYDAY=MO,WE,FR"),
        "1997-09-01",
        "1997-12-31",
      ),
    ).toStrictEqual([
      "1997-09-01",
      "1997-09-03",
      "1997-09-05",
      "1997-09-15",
      "1997-09-17",
      "1997-09-19",
      "1997-09-29",
      "1997-10-01",
      "1997-10-03",
      "1997-10-13",
      "1997-10-15",
      "1997-10-17",
      "1997-10-27",
      "1997-10-29",
      "1997-10-31",
      "1997-11-10",
      "1997-11-12",
      "1997-11-14",
      "1997-11-24",
      "1997-11-26",
      "1997-11-28",
      "1997-12-08",
      "1997-12-10",
      "1997-12-12",
      "1997-12-22",
    ]);
  });

  it("starts the week on WKST", () => {
    const rule = (wkst: string) => `FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=${wkst}`;

    expect(starts(ny("19970805", rule("MO")), "1997-08-01", "1997-09-30")).toStrictEqual([
      "1997-08-05",
      "1997-08-10",
      "1997-08-19",
      "1997-08-24",
    ]);
    expect(starts(ny("19970805", rule("SU")), "1997-08-01", "1997-09-30")).toStrictEqual([
      "1997-08-05",
      "1997-08-17",
      "1997-08-19",
      "1997-08-31",
    ]);
  });

  it("repeats monthly on the first Friday and the second-to-last Monday", () => {
    expect(
      starts(ny("19970905", "FREQ=MONTHLY;COUNT=10;BYDAY=1FR"), "1997-09-01", "1998-12-31"),
    ).toStrictEqual([
      "1997-09-05",
      "1997-10-03",
      "1997-11-07",
      "1997-12-05",
      "1998-01-02",
      "1998-02-06",
      "1998-03-06",
      "1998-04-03",
      "1998-05-01",
      "1998-06-05",
    ]);
    expect(
      starts(ny("19970922", "FREQ=MONTHLY;COUNT=6;BYDAY=-2MO"), "1997-09-01", "1998-12-31"),
    ).toStrictEqual([
      "1997-09-22",
      "1997-10-20",
      "1997-11-17",
      "1997-12-22",
      "1998-01-19",
      "1998-02-16",
    ]);
  });

  it("repeats monthly on days counted from either end", () => {
    expect(
      starts(ny("19970928", "FREQ=MONTHLY;BYMONTHDAY=-3"), "1997-09-01", "1998-02-28"),
    ).toStrictEqual([
      "1997-09-28",
      "1997-10-29",
      "1997-11-28",
      "1997-12-29",
      "1998-01-29",
      "1998-02-26",
    ]);
    expect(
      starts(ny("19970902", "FREQ=MONTHLY;COUNT=10;BYMONTHDAY=2,15"), "1997-09-01", "1998-12-31"),
    ).toStrictEqual([
      "1997-09-02",
      "1997-09-15",
      "1997-10-02",
      "1997-10-15",
      "1997-11-02",
      "1997-11-15",
      "1997-12-02",
      "1997-12-15",
      "1998-01-02",
      "1998-01-15",
    ]);
  });

  it("finds every Friday the 13th, leaving out an excluded start", () => {
    const fridays = starts(
      ny(
        "19970902",
        "FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13",
        "EXDATE;TZID=America/New_York:19970902T090000",
      ),
      "1997-09-01",
      "2000-12-31",
    );

    expect(fridays).toStrictEqual([
      "1998-02-13",
      "1998-03-13",
      "1998-11-13",
      "1999-08-13",
      "2000-10-13",
    ]);
  });

  it("repeats yearly in June and July, on the 20th Monday and on every Thursday in March", () => {
    expect(
      starts(ny("19970610", "FREQ=YEARLY;COUNT=10;BYMONTH=6,7"), "1997-01-01", "2002-12-31"),
    ).toStrictEqual([
      "1997-06-10",
      "1997-07-10",
      "1998-06-10",
      "1998-07-10",
      "1999-06-10",
      "1999-07-10",
      "2000-06-10",
      "2000-07-10",
      "2001-06-10",
      "2001-07-10",
    ]);
    expect(
      starts(ny("19970519", "FREQ=YEARLY;BYDAY=20MO"), "1997-01-01", "1999-12-31"),
    ).toStrictEqual(["1997-05-19", "1998-05-18", "1999-05-17"]);
    expect(
      starts(ny("19970313", "FREQ=YEARLY;BYMONTH=3;BYDAY=TH"), "1997-01-01", "1998-12-31"),
    ).toStrictEqual([
      "1997-03-13",
      "1997-03-20",
      "1997-03-27",
      "1998-03-05",
      "1998-03-12",
      "1998-03-19",
      "1998-03-26",
    ]);
  });

  it("finds US election days every four years, decades on", () => {
    const election = ny(
      "19961105",
      "FREQ=YEARLY;INTERVAL=4;BYMONTH=11;BYDAY=TU;BYMONTHDAY=2,3,4,5,6,7,8",
    );

    expect(starts(election, "1996-01-01", "2004-12-31")).toStrictEqual([
      "1996-11-05",
      "2000-11-07",
      "2004-11-02",
    ]);
    expect(starts(election, "2024-01-01", "2028-12-31")).toStrictEqual([
      "2024-11-05",
      "2028-11-07",
    ]);
  });

  it("repeats every 18 months on the 10th to the 15th", () => {
    const found = starts(
      ny("19970910", "FREQ=MONTHLY;INTERVAL=18;COUNT=10;BYMONTHDAY=10,11,12,13,14,15"),
      "1997-09-01",
      "2000-12-31",
    );

    expect(found).toStrictEqual([
      "1997-09-10",
      "1997-09-11",
      "1997-09-12",
      "1997-09-13",
      "1997-09-14",
      "1997-09-15",
      "1999-03-10",
      "1999-03-11",
      "1999-03-12",
      "1999-03-13",
    ]);
  });
});

describe("edges of recurring events", () => {
  const allDay = (date: string, rule: string) => [`DTSTART;VALUE=DATE:${date}`, `RRULE:${rule}`];

  it("keeps a 29 February birthday to leap years and the 31st to long months", () => {
    expect(starts(allDay("20240229", "FREQ=YEARLY"), "2025-01-01", "2028-12-31")).toStrictEqual([
      "2028-02-29",
    ]);
    expect(starts(allDay("20260131", "FREQ=MONTHLY"), "2026-01-01", "2026-12-31")).toStrictEqual([
      "2026-01-31",
      "2026-03-31",
      "2026-05-31",
      "2026-07-31",
      "2026-08-31",
      "2026-10-31",
      "2026-12-31",
    ]);
  });

  it("skips months without a fifth weekday counted from either end", () => {
    expect(
      starts(allDay("20260102", "FREQ=MONTHLY;BYDAY=-5FR"), "2026-01-01", "2026-12-31"),
    ).toStrictEqual(["2026-01-02", "2026-05-01", "2026-07-03", "2026-10-02"]);
    expect(
      starts(allDay("20260130", "FREQ=MONTHLY;BYDAY=5FR"), "2026-01-01", "2026-12-31"),
    ).toStrictEqual(["2026-01-30", "2026-05-29", "2026-07-31", "2026-10-30"]);
  });

  it("counts DTSTART as the first occurrence even off the rule", () => {
    expect(
      starts(allDay("20261202", "FREQ=WEEKLY;BYDAY=MO;COUNT=3"), "2026-11-01", "2027-01-31"),
    ).toStrictEqual(["2026-12-02", "2026-12-07", "2026-12-14"]);
  });

  it("narrows daily rules by weekday, day of month and month, and monthly ones by month", () => {
    expect(
      starts(allDay("20260101", "FREQ=DAILY;BYDAY=SA,SU"), "2026-01-01", "2026-01-11"),
    ).toStrictEqual(["2026-01-01", "2026-01-03", "2026-01-04", "2026-01-10", "2026-01-11"]);
    expect(
      starts(allDay("20260101", "FREQ=DAILY;BYMONTHDAY=1,-1"), "2026-01-01", "2026-02-28"),
    ).toStrictEqual(["2026-01-01", "2026-01-31", "2026-02-01", "2026-02-28"]);
    expect(
      starts(
        allDay("20260101", "FREQ=MONTHLY;BYMONTH=6,12;BYMONTHDAY=1"),
        "2026-01-01",
        "2026-12-31",
      ),
    ).toStrictEqual(["2026-01-01", "2026-06-01", "2026-12-01"]);
    expect(
      starts(allDay("20260105", "FREQ=WEEKLY;BYMONTH=2"), "2026-01-01", "2026-03-31"),
    ).toStrictEqual(["2026-01-05", "2026-02-02", "2026-02-09", "2026-02-16", "2026-02-23"]);
  });

  it("spreads yearly rules over every month or every matching weekday", () => {
    expect(
      starts(allDay("20260101", "FREQ=YEARLY;BYMONTHDAY=1"), "2026-01-01", "2026-12-31"),
    ).toHaveLength(12);
    expect(
      starts(allDay("20260105", "FREQ=YEARLY;BYDAY=MO"), "2026-01-01", "2026-12-31"),
    ).toHaveLength(52);
    expect(
      starts(allDay("20260329", "FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU"), "2027-01-01", "2028-12-31"),
    ).toStrictEqual(["2027-03-28", "2028-03-26"]);
  });

  it("lands on the right occurrence years after the start", () => {
    const every = (rule: string, date: string, day: string) =>
      starts(allDay(date, rule), day, day).length === 1;

    expect(every("FREQ=DAILY;INTERVAL=3", "20000101", "2026-12-10")).toBe(
      daysBetween("2000-01-01", "2026-12-10") % 3 === 0,
    );
    expect(every("FREQ=DAILY;INTERVAL=3", "20000101", "2026-12-11")).toBe(
      daysBetween("2000-01-01", "2026-12-11") % 3 === 0,
    );
    expect(every("FREQ=WEEKLY;INTERVAL=2", "20200106", "2026-12-07")).toBe(
      (daysBetween("2020-01-06", "2026-12-07") / 7) % 2 === 0,
    );
    expect(every("FREQ=WEEKLY;INTERVAL=2", "20200106", "2026-12-14")).toBe(
      (daysBetween("2020-01-06", "2026-12-14") / 7) % 2 === 0,
    );
    expect(every("FREQ=MONTHLY;INTERVAL=3", "20200115", "2026-01-15")).toBe(true);
    expect(every("FREQ=MONTHLY;INTERVAL=3", "20200115", "2026-02-15")).toBe(false);
    expect(every("FREQ=YEARLY;INTERVAL=4", "20000101", "2028-01-01")).toBe(true);
    expect(every("FREQ=YEARLY;INTERVAL=4", "20000101", "2027-01-01")).toBe(false);
    expect(every("FREQ=DAILY", "20300101", "2026-12-10")).toBe(false);
  });

  it("ends with UNTIL given as a date, or at the exact UTC moment for a zoned series", () => {
    const daily = (until: string) => [
      "DTSTART;TZID=Europe/Prague:20261214T170000",
      `RRULE:FREQ=DAILY;UNTIL=${until}`,
    ];

    expect(starts(daily("20261216"), "2026-12-01", "2026-12-31")).toStrictEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
    ]);
    expect(starts(daily("20261216T155959Z"), "2026-12-01", "2026-12-31")).toStrictEqual([
      "2026-12-14",
      "2026-12-15",
    ]);
    expect(starts(daily("20261216T160000Z"), "2026-12-01", "2026-12-31")).toStrictEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
    ]);
  });

  it("refuses rules it cannot follow, naming the event", () => {
    const broken = (rule: string) => () => calendarOf(allDay("20260101", rule));
    const cases: [string, string][] = [
      ["INTERVAL=2", "has an RRULE without FREQ"],
      ["FREQ=HOURLY", "uses RRULE FREQ=HOURLY, which is not supported"],
      [
        "FREQ=MONTHLY;BYSETPOS=-1;BYDAY=MO,TU,WE,TH,FR",
        "uses RRULE BYSETPOS, which is not supported",
      ],
      ["FREQ=YEARLY;BYWEEKNO=20", "uses RRULE BYWEEKNO"],
      ["FREQ=DAILY;X-NAME=1", "has an unknown RRULE part X-NAME"],
      ["FREQ=DAILY;COUNT=2;UNTIL=20261231", "has an RRULE with both COUNT and UNTIL"],
      ["FREQ=DAILY;COUNT=0", 'has an invalid RRULE COUNT "0"'],
      ["FREQ=DAILY;COUNT=1,2", 'has an invalid RRULE COUNT "1,2"'],
      ["FREQ=DAILY;INTERVAL=x", 'has an invalid RRULE INTERVAL "x"'],
      ["FREQ=MONTHLY;BYMONTHDAY=32", 'has an invalid RRULE BYMONTHDAY "32"'],
      ["FREQ=MONTHLY;BYMONTHDAY=0", "has an invalid RRULE BYMONTHDAY"],
      ["FREQ=YEARLY;BYMONTH=13", 'has an invalid RRULE BYMONTH "13"'],
      ["FREQ=WEEKLY;BYDAY=XX", 'has an invalid RRULE BYDAY "XX"'],
      ["FREQ=MONTHLY;BYDAY=0MO", 'has an invalid RRULE BYDAY "0MO"'],
      ["FREQ=YEARLY;BYDAY=54MO", 'has an invalid RRULE BYDAY "54MO"'],
      ["FREQ=WEEKLY;BYDAY=2MO", "has a numbered RRULE BYDAY, which needs FREQ=MONTHLY or YEARLY"],
      ["FREQ=WEEKLY;WKST=XX", 'has an invalid RRULE WKST "XX"'],
    ];

    for (const [rule, message] of cases) {
      expect(broken(rule), rule).toThrow(`ICS event "e1" ${message}`);
    }
    expect(() => calendarOf(allDay("20260101", "freq=daily;;"))).not.toThrow();
  });
});
