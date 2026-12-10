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
