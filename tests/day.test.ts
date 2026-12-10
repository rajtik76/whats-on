import { expect, it } from "vite-plus/test";
import { addDays, dayOfWeek, daysBetween, isDay, toDay } from "../src/index.ts";

it("moves across months, years and leap days", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  expect(addDays("2025-03-01", -1)).toBe("2025-02-28");
  expect(daysBetween("2026-12-24", "2027-01-06")).toBe(13);
  expect(daysBetween("2027-01-06", "2026-12-24")).toBe(-13);
});

it("knows the day of the week", () => {
  expect(dayOfWeek("2026-12-24")).toBe(4);
  expect(dayOfWeek("2023-12-24")).toBe(0);
  expect(dayOfWeek("1969-12-31")).toBe(3);
});

it("accepts only days that exist", () => {
  expect(isDay("2024-02-29")).toBe(true);
  expect(isDay("2025-02-29")).toBe(false);
  expect(isDay("2026-13-01")).toBe(false);
  expect(isDay("2026-1-1")).toBe(false);
  expect(isDay(20261224)).toBe(false);
  expect(() => addDays("2026-02-30", 1)).toThrow(TypeError);
});

it("reads the day of a moment in a time zone", () => {
  const lastMinuteOf23rd = Date.UTC(2026, 11, 23, 22, 59);
  const firstMinuteOf24th = Date.UTC(2026, 11, 23, 23, 0);

  expect(toDay(lastMinuteOf23rd, "Europe/Prague")).toBe("2026-12-23");
  expect(toDay(new Date(firstMinuteOf24th), "Europe/Prague")).toBe("2026-12-24");
  expect(toDay(firstMinuteOf24th, "UTC")).toBe("2026-12-23");
  expect(toDay(firstMinuteOf24th, "America/New_York")).toBe("2026-12-23");
  expect(toDay(Date.UTC(2026, 2, 28, 23, 0), "Europe/Prague")).toBe("2026-03-29");
  expect(toDay(Date.UTC(2026, 6, 31, 22, 0), "Europe/Prague")).toBe("2026-08-01");
});

it("falls back to the runtime time zone", () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const moment = Date.UTC(2026, 11, 24, 12);

  expect(toDay(moment)).toBe(toDay(moment, zone));
});
