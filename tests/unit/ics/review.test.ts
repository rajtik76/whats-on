import { expect, it } from "vite-plus/test";
import { fromIcs } from "../../../src/ics/index.ts";
import { unfold } from "../../../src/ics/lines.ts";
import { toDay } from "../../../src/index.ts";
import { isTimeZone } from "../../../src/zone.ts";
import { starts } from "./helpers.ts";

const ics = (...lines: string[]) =>
  ["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:x", ...lines, "END:VEVENT", "END:VCALENDAR"].join(
    "\r\n",
  );

it("reads a file that starts with a byte order mark", () => {
  expect(unfold("﻿BEGIN:VCALENDAR")).toStrictEqual(["BEGIN:VCALENDAR"]);
  expect(fromIcs("b", `﻿${ics("DTSTART;VALUE=DATE:20260101")}`).on("2026-01-01")).toHaveLength(1);
});

it("keeps the time of a date-time RDATE, and the DTSTART time for a date one", () => {
  const tokyo = fromIcs(
    "t",
    ics(
      "DTSTART;TZID=Europe/Prague:20260105T100000",
      "RDATE;TZID=Europe/Prague:20260110T233000",
      "RDATE;VALUE=DATE:20260112",
    ),
    { timeZone: "Asia/Tokyo" },
  );
  const found = (day: string) => tokyo.on(day).map((entry) => entry.start);

  expect(found("2026-01-10")).toStrictEqual([]);
  expect(found("2026-01-11")).toStrictEqual(["2026-01-11"]);
  expect(found("2026-01-12")).toStrictEqual(["2026-01-12"]);
});

it("counts a day produced twice by the BY parts once", () => {
  const allDay = (rule: string) => ["DTSTART;VALUE=DATE:20260101", `RRULE:${rule}`];

  expect(
    starts(allDay("FREQ=MONTHLY;COUNT=4;BYMONTHDAY=1,-31"), "2026-01-01", "2026-12-31"),
  ).toStrictEqual(["2026-01-01", "2026-02-01", "2026-03-01", "2026-04-01"]);
  expect(
    starts(
      ["DTSTART;VALUE=DATE:20260105", "RRULE:FREQ=MONTHLY;COUNT=3;BYDAY=MO,1MO"],
      "2026-01-01",
      "2026-01-31",
    ),
  ).toStrictEqual(["2026-01-05", "2026-01-12", "2026-01-19"]);
});

it("refuses an empty time zone whatever was read before", () => {
  toDay(0);

  expect(isTimeZone("")).toBe(false);
  expect(() => toDay(0, "")).toThrow(RangeError);
  expect(() => fromIcs("t", ics("DTSTART;VALUE=DATE:20260101"), { timeZone: "" })).toThrow(
    RangeError,
  );
});

it("measures a floating start against a zoned end on the start's clock", () => {
  const calendar = fromIcs(
    "t",
    ics("DTSTART:20260105T230000", "DTEND;TZID=Europe/Prague:20260106T010000"),
  );

  expect(calendar.on("2026-01-06").map((entry) => [entry.start, entry.end])).toStrictEqual([
    ["2026-01-05", "2026-01-06"],
  ]);
  expect(() =>
    fromIcs("t", ics("DTSTART:20260105T100000", "DTEND;TZID=Pacific/Kiritimati:20260105T110000")),
  ).not.toThrow();
});

it("finds an event read in a zone more than a day away from its own", () => {
  const samoa = fromIcs("t", ics("DTSTART;TZID=Pacific/Kiritimati:20260110T003000"), {
    timeZone: "Pacific/Pago_Pago",
  });
  const listed = samoa.between!("2026-01-01", "2026-01-20").map((entry) => entry.start);

  expect(listed).toStrictEqual(["2026-01-08"]);
  expect(samoa.on("2026-01-08").map((entry) => entry.start)).toStrictEqual(["2026-01-08"]);
});

it("leaves out occurrences beyond 9999-12-31 or before 0000-01-01 instead of failing", () => {
  const yearly = fromIcs("t", ics("DTSTART;VALUE=DATE:20200101", "RRULE:FREQ=YEARLY"));
  const trip = fromIcs(
    "t",
    ics("DTSTART;VALUE=DATE:99991230", "DTEND;VALUE=DATE:99991231", "RRULE:FREQ=DAILY"),
  );
  const early = fromIcs("t", ics("DTSTART;VALUE=DATE:00000101", "RRULE:FREQ=YEARLY"));

  expect(yearly.on("9999-12-31")).toStrictEqual([]);
  expect(yearly.on("9999-01-01")).toHaveLength(1);
  expect(trip.on("9999-12-31")).toHaveLength(1);
  expect(early.on("0000-01-01")).toHaveLength(1);
  expect(
    fromIcs("t", ics("DTSTART:99991231T233000Z", "DURATION:PT2H"), { timeZone: "UTC" }).on(
      "9999-12-31",
    ),
  ).toStrictEqual([]);
});

it("adds DURATION days on the wall clock and its time exactly, as RFC 5545 says", () => {
  const prague = (...lines: string[]) =>
    fromIcs("t", ics(...lines), { timeZone: "Europe/Prague" }).between!(
      "2026-03-27",
      "2026-04-01",
    ).map((entry) => `${entry.start}..${entry.end}`);

  expect(prague("DTSTART;TZID=Europe/Prague:20260329T000000", "DURATION:P1D")).toStrictEqual([
    "2026-03-29..2026-03-29",
  ]);
  expect(
    prague(
      "DTSTART;TZID=Europe/Prague:20260328T000000",
      "DURATION:P1D",
      "RRULE:FREQ=DAILY;COUNT=3",
    ),
  ).toStrictEqual(["2026-03-28..2026-03-28", "2026-03-29..2026-03-29", "2026-03-30..2026-03-30"]);
  expect(prague("DTSTART;TZID=Europe/Prague:20260329T000000", "DURATION:PT24H")).toStrictEqual([
    "2026-03-29..2026-03-30",
  ]);
  expect(prague("DTSTART;TZID=Europe/Prague:20260328T220000", "DURATION:P1DT3H")).toStrictEqual([
    "2026-03-28..2026-03-30",
  ]);
});

it("keeps the exact length of DTEND for every occurrence, as RFC 5545 says", () => {
  const series = fromIcs(
    "t",
    ics(
      "DTSTART;TZID=Europe/Prague:20260328T000000",
      "DTEND;TZID=Europe/Prague:20260329T000000",
      "RRULE:FREQ=DAILY;COUNT=3",
    ),
    { timeZone: "Europe/Prague" },
  );

  expect(
    series.between!("2026-03-27", "2026-04-01").map((entry) => `${entry.start}..${entry.end}`),
  ).toStrictEqual(["2026-03-28..2026-03-28", "2026-03-29..2026-03-30", "2026-03-30..2026-03-30"]);
});

it("removes only the excluded or replaced start, not the whole day", () => {
  const titles = (...more: string[]) => {
    const lines = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:s",
      "SUMMARY:Series",
      "DTSTART;TZID=Europe/Prague:20260301T100000",
      "RRULE:FREQ=DAILY;COUNT=5",
      "RDATE;TZID=Europe/Prague:20260302T150000",
      ...more,
      "END:VCALENDAR",
    ];
    const calendar = fromIcs("t", lines.join("\r\n"), { timeZone: "Europe/Prague" });

    return calendar.on("2026-03-02").map((entry) => entry.title);
  };

  expect(titles("EXDATE;TZID=Europe/Prague:20260302T100000", "END:VEVENT")).toStrictEqual([
    "Series",
  ]);
  expect(titles("EXDATE;VALUE=DATE:20260302", "END:VEVENT")).toStrictEqual([]);
  expect(titles("EXDATE:20260302T090000Z", "END:VEVENT")).toStrictEqual(["Series"]);
  expect(
    titles(
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:s",
      "SUMMARY:Moved",
      "RECURRENCE-ID;TZID=Europe/Prague:20260302T150000",
      "DTSTART;TZID=Europe/Prague:20260302T170000",
      "END:VEVENT",
    ),
  ).toStrictEqual(["Series", "Moved"]);
});

it("excludes by day when a floating series meets a UTC EXDATE", () => {
  const floating = fromIcs(
    "t",
    ics("DTSTART:20260301T100000", "RRULE:FREQ=DAILY;COUNT=3", "EXDATE:20260302T090000Z"),
  );

  expect(floating.on("2026-03-02")).toStrictEqual([]);
  expect(floating.on("2026-03-03")).toHaveLength(1);
});

it("counts a numbered BYDAY within the year when a yearly rule has BYMONTHDAY but no BYMONTH", () => {
  expect(
    starts(
      ["DTSTART;VALUE=DATE:20260101", "RRULE:FREQ=YEARLY;BYDAY=1MO;BYMONTHDAY=1,2,3,4,5,6,7"],
      "2026-01-01",
      "2027-12-31",
    ),
  ).toStrictEqual(["2026-01-01", "2026-01-05", "2027-01-04"]);
});

it("compares a timed EXDATE, RECURRENCE-ID or UNTIL with an all-day series by its day", () => {
  const daily = (...more: string[]) =>
    fromIcs("t", ics("DTSTART;VALUE=DATE:20261201", ...more)).between!(
      "2026-11-30",
      "2026-12-10",
    ).map((entry) => entry.start);

  expect(daily("RRULE:FREQ=DAILY;COUNT=4", "EXDATE:20261202T090000Z")).toStrictEqual([
    "2026-12-01",
    "2026-12-03",
    "2026-12-04",
  ]);
  expect(
    daily("RRULE:FREQ=DAILY;COUNT=4", "EXDATE;TZID=Europe/Prague:20261203T100000"),
  ).toStrictEqual(["2026-12-01", "2026-12-02", "2026-12-04"]);
  expect(daily("RRULE:FREQ=DAILY;UNTIL=20261203T090000Z")).toStrictEqual([
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
  ]);
});
