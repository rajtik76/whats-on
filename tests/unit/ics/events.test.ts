import { describe, expect, it } from "vite-plus/test";
import { fromIcs } from "../../../src/ics/index.ts";
import { toDay } from "../../../src/index.ts";
import { calendarOf, starts } from "./helpers.ts";

const span = (event: string[], day: string) =>
  calendarOf(event)
    .on(day)
    .map((entry) => [entry.start, entry.end]);

describe("lengths", () => {
  it("ends an all-day event the day before DTEND, and lasts a day without one", () => {
    expect(
      span(["DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261227"], "2026-12-26"),
    ).toStrictEqual([["2026-12-24", "2026-12-26"]]);
    expect(
      span(["DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261224"], "2026-12-24"),
    ).toStrictEqual([["2026-12-24", "2026-12-24"]]);
    expect(span(["DTSTART;VALUE=DATE:20261224"], "2026-12-24")).toStrictEqual([
      ["2026-12-24", "2026-12-24"],
    ]);
  });

  it("rounds an all-day DURATION up to whole days", () => {
    expect(span(["DTSTART;VALUE=DATE:20261224", "DURATION:P2D"], "2026-12-25")).toStrictEqual([
      ["2026-12-24", "2026-12-25"],
    ]);
    expect(span(["DTSTART;VALUE=DATE:20261224", "DURATION:PT12H"], "2026-12-24")).toStrictEqual([
      ["2026-12-24", "2026-12-24"],
    ]);
  });

  it("keeps a timed event without an end, or ending at midnight, on its day", () => {
    expect(span(["DTSTART;TZID=Europe/Prague:20261224T180000"], "2026-12-24")).toStrictEqual([
      ["2026-12-24", "2026-12-24"],
    ]);
    expect(
      span(
        ["DTSTART;TZID=Europe/Prague:20261224T220000", "DTEND;TZID=Europe/Prague:20261225T000000"],
        "2026-12-24",
      ),
    ).toStrictEqual([["2026-12-24", "2026-12-24"]]);
    expect(
      span(
        ["DTSTART;TZID=Europe/Prague:20261224T220000", "DTEND;TZID=Europe/Prague:20261225T000001"],
        "2026-12-25",
      ),
    ).toStrictEqual([["2026-12-24", "2026-12-25"]]);
    expect(
      span(["DTSTART;TZID=Europe/Prague:20261224T220000", "DURATION:PT3H"], "2026-12-25"),
    ).toStrictEqual([["2026-12-24", "2026-12-25"]]);
  });

  it("keeps a week-long timed event whole", () => {
    expect(span(["DTSTART:20261201T080000Z", "DURATION:P1W"], "2026-12-08")).toStrictEqual([
      ["2026-12-01", "2026-12-08"],
    ]);
  });

  it("handles an event at a wall time skipped by the spring clock change", () => {
    expect(
      span(["DTSTART;TZID=Europe/Prague:20260329T023000", "DURATION:PT1H"], "2026-03-29"),
    ).toStrictEqual([["2026-03-29", "2026-03-29"]]);
  });
});

describe("extra, excluded and replaced occurrences", () => {
  it("adds RDATE days and drops EXDATE days, also given as lists", () => {
    expect(
      starts(
        [
          "DTSTART;VALUE=DATE:20261201",
          "RDATE;VALUE=DATE:20261224,20261231",
          "EXDATE;VALUE=DATE:20261224",
        ],
        "2026-11-01",
        "2027-01-31",
      ),
    ).toStrictEqual(["2026-12-01", "2026-12-31"]);
    expect(
      starts(
        [
          "DTSTART;VALUE=DATE:20261201",
          "RRULE:FREQ=WEEKLY;COUNT=4",
          "EXDATE;VALUE=DATE:20261208,20261215",
        ],
        "2026-11-01",
        "2027-01-31",
      ),
    ).toStrictEqual(["2026-12-01", "2026-12-22"]);
  });

  it("replaces an occurrence named in UTC within a zoned series", () => {
    const lines = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:series",
      "SUMMARY:Series",
      "DTSTART;TZID=Europe/Prague:20261207T170000",
      "RRULE:FREQ=DAILY;COUNT=3",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:series",
      "RECURRENCE-ID:20261208T160000Z",
      "SUMMARY:Moved",
      "DTSTART;TZID=Europe/Prague:20261210T170000",
      "END:VEVENT",
      "END:VCALENDAR",
    ];
    const moved = fromIcs("t", lines.join("\n"), { timeZone: "Europe/Prague" });
    const days = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"];

    expect(days.map((day) => moved.on(day).map((entry) => entry.title))).toStrictEqual([
      ["Series"],
      [],
      ["Series"],
      ["Moved"],
    ]);
  });

  it("shows a change whose series is missing, and hides cancelled events", () => {
    const calendar = calendarOf(
      ["RECURRENCE-ID;VALUE=DATE:20261201", "DTSTART;VALUE=DATE:20261202", "SUMMARY:Orphan"],
      ["DTSTART;VALUE=DATE:20261202", "STATUS:cancelled", "SUMMARY:Gone"],
    );

    expect(calendar.on("2026-12-02").map((entry) => entry.title)).toStrictEqual(["Orphan"]);
  });
});

describe("files as they come", () => {
  it("names events without a UID by position and gives them an empty title", () => {
    const calendar = fromIcs(
      "t",
      "BEGIN:VEVENT\nDTSTART;VALUE=DATE:20261224\nEND:VEVENT\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:20261224\nEND:VEVENT",
    );

    expect(calendar.on("2026-12-24").map((entry) => [entry.id, entry.title])).toStrictEqual([
      ["event-1", ""],
      ["event-2", ""],
    ]);
  });

  it("reads lower-case names, ignores other components and an empty file", () => {
    const calendar = fromIcs(
      "t",
      "begin:vcalendar\nbegin:vtodo\ndtstart;value=date:20261224\nend:vtodo\nbegin:vevent\nuid:x\ndtstart;value=date:20261224\nsummary:Eve\nend:vevent\nend:vcalendar",
    );

    expect(calendar.on("2026-12-24").map((entry) => entry.title)).toStrictEqual(["Eve"]);
    expect(fromIcs("t", "").on("2026-12-24")).toStrictEqual([]);
  });

  it("puts UTC times on the runtime's day when no zone is asked", () => {
    const calendar = fromIcs("t", "BEGIN:VEVENT\nUID:u\nDTSTART:20261224T233000Z\nEND:VEVENT");
    const day = toDay(Date.UTC(2026, 11, 24, 23, 30));

    expect(calendar.on(day).map((entry) => entry.start)).toStrictEqual([day]);
  });

  it("refuses broken events, naming them", () => {
    const cases: [string[], string][] = [
      [["SUMMARY:No start"], 'ICS event "e1" has no DTSTART'],
      [
        ["DTSTART;VALUE=DATE:20261224", "DTEND:20261225T100000Z"],
        "mixes a date and a date-time in DTSTART and DTEND",
      ],
      [
        ["DTSTART:20261224T100000Z", "DTEND:20261224T090000Z"],
        'ICS event "e1" ends before it starts',
      ],
      [["DTSTART:20261224T100000Z", "DURATION:-PT1H"], "ends before it starts"],
      [["DTSTART:20261224T100000Z", "DURATION:1 hour"], 'ICS DURATION "1 hour" is not a duration'],
      [["DTSTART:20261324"], 'ICS DTSTART has an invalid date "20261324"'],
      [
        ["DTSTART;VALUE=DATE:20261224", "RECURRENCE-ID;RANGE=THISANDFUTURE;VALUE=DATE:20261224"],
        "uses RECURRENCE-ID with RANGE=THISANDFUTURE, which is not supported",
      ],
      [
        ["DTSTART;VALUE=DATE:20261224", "RDATE;VALUE=PERIOD:20261225T100000Z/PT1H"],
        "VALUE=PERIOD is not supported",
      ],
    ];

    for (const [event, message] of cases) {
      expect(() => calendarOf(event), message).toThrow(message);
    }
  });
});
