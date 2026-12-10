import { expect, it } from "vite-plus/test";
import { type Property } from "../../../src/ics/lines.ts";
import {
  dateIn,
  dayOfMoment,
  momentOf,
  parseDuration,
  parseStamp,
  parseStamps,
  wallSecondsIn,
} from "../../../src/ics/time.ts";
import { isTimeZone, wallClock, zonedMoment } from "../../../src/zone.ts";

const property = (value: string, params: Record<string, string> = {}): Property => ({
  name: "DTSTART",
  params,
  value,
});
const prague = { kind: "zone", zone: "Europe/Prague" } as const;

it("reads dates, UTC, zoned, floating and Windows-zoned times", () => {
  expect(parseStamp(property("20261224")).frame).toStrictEqual({ kind: "date" });
  expect(parseStamp(property("20261224T180000Z"))).toMatchObject({
    seconds: 64_800,
    frame: { kind: "utc" },
  });
  expect(parseStamp(property("20261224T180000", { TZID: "Europe/Prague" })).frame).toStrictEqual(
    prague,
  );
  expect(parseStamp(property("20261224T180000")).frame).toStrictEqual({ kind: "floating" });
  expect(
    parseStamp(property("20261224T180000", { TZID: "W. Europe Standard Time" })).frame,
  ).toStrictEqual({
    kind: "floating",
  });
  expect(parseStamp(property("20261231T235960Z")).seconds).toBe(86_399);
});

it("refuses dates and times that do not exist", () => {
  for (const value of [
    "20261332",
    "20260230",
    "2026-12-24",
    "20261224T250000",
    "20261224T236000",
    "20261224T235961",
    "",
  ]) {
    expect(() => parseStamp(property(value)), value).toThrow(
      `ICS DTSTART has an invalid date "${value}"`,
    );
  }
});

it("reads lists of dates and refuses periods", () => {
  expect(parseStamps(property("20261224,20261231")).map((stamp) => stamp.date)).toHaveLength(2);
  expect(() => parseStamps(property("20261224T100000Z/PT1H", { VALUE: "PERIOD" }))).toThrow(
    "VALUE=PERIOD is not supported",
  );
});

it("reads durations and refuses what is not one", () => {
  expect(parseDuration("P1W")).toStrictEqual({ days: 7, seconds: 0 });
  expect(parseDuration("P1DT2H3M4S")).toStrictEqual({ days: 1, seconds: 7384 });
  expect(parseDuration("+PT90M")).toStrictEqual({ days: 0, seconds: 5400 });
  expect(parseDuration("-P1DT15M")).toStrictEqual({ days: -1, seconds: -900 });
  expect(parseDuration("PT0S")).toStrictEqual({ days: 0, seconds: 0 });
  for (const value of ["P", "PT", "P1DT", "1D", "P1H", "PT1D"]) {
    expect(() => parseDuration(value), value).toThrow(`ICS DURATION "${value}" is not a duration`);
  }
});

it("turns zoned wall times into moments across clock changes", () => {
  const at = (value: string) =>
    new Date(momentOf(parseStamp(property(value, { TZID: "Europe/Prague" })))).toISOString();

  expect(at("20260115T120000")).toBe("2026-01-15T11:00:00.000Z");
  expect(at("20260715T120000")).toBe("2026-07-15T10:00:00.000Z");
  expect(at("20260329T023000")).toBe("2026-03-29T01:30:00.000Z");
  expect(at("20261025T023000")).toBe("2026-10-25T01:30:00.000Z");
});

it("compares stamps on the wall clock of another frame", () => {
  const utc = parseStamp(property("20261224T230000Z"));
  const zoned = parseStamp(property("20261225T000000", { TZID: "Europe/Prague" }));
  const days = (stamp: typeof utc, frame: Parameters<typeof dateIn>[1]) =>
    dateIn(stamp, frame) - zoned.date;

  expect(days(utc, prague)).toBe(0);
  expect(days(zoned, { kind: "utc" })).toBe(-1);
  expect(days(zoned, { kind: "zone", zone: "America/New_York" })).toBe(-1);
  expect(days(utc, { kind: "floating" })).toBe(-1);
  expect(wallSecondsIn(zoned, prague) % 86_400).toBe(0);
});

it("reads the day of a moment in the asked zone, or the event's own", () => {
  const moment = Date.UTC(2026, 11, 24, 23, 30);
  const day = (frame: Parameters<typeof dayOfMoment>[1], zone?: string) =>
    new Date(dayOfMoment(moment, frame, zone) * 86_400_000).toISOString().slice(0, 10);

  expect(day({ kind: "floating" }, "Asia/Tokyo")).toBe("2026-12-24");
  expect(day(prague)).toBe("2026-12-25");
  expect(day(prague, "UTC")).toBe("2026-12-24");
  expect(day({ kind: "utc" }, "Asia/Tokyo")).toBe("2026-12-25");
});

it("knows time zones and wall clocks", () => {
  expect(isTimeZone("Europe/Prague")).toBe(true);
  expect(isTimeZone("Central Europe Standard Time")).toBe(false);
  expect(wallClock(Date.UTC(2026, 6, 1, 22, 0, 5), "Europe/Prague")).toStrictEqual({
    year: 2026,
    month: 7,
    day: 2,
    hour: 0,
    minute: 0,
    second: 5,
  });
  expect(
    zonedMoment(
      { year: 2026, month: 3, day: 29, hour: 2, minute: 30, second: 0 },
      "America/New_York",
    ),
  ).toBe(Date.UTC(2026, 2, 29, 6, 30));
});
