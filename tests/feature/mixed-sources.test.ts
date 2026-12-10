import { describe, expect, it } from "vite-plus/test";
import { type Calendar, createCalendar, fromRules } from "../../src/index.ts";
import { entry } from "./helpers.ts";

describe("mixed sources", () => {
  const paydays: Calendar<{ amount: number }> = {
    id: "paydays",
    on: (day) =>
      day.endsWith("-15")
        ? [{ id: "payday", title: "Payday", data: { amount: 100 }, start: day, end: day }]
        : [],
  };
  const holidays = fromRules("holidays", [
    { id: "ides", title: "Ides of March", on: "03-15", data: { amount: 0 } },
  ]);
  const seasons = fromRules("seasons", [
    { id: "spring", title: "Spring", from: "03-01", to: "05-31", data: { amount: -1 } },
  ]);

  it("combines rules, a function and a nested calendar", () => {
    const calendar = createCalendar([
      paydays,
      holidays,
      createCalendar([seasons], { id: "inner" }),
    ]);

    expect(calendar.on("2026-03-15")).toStrictEqual([
      { ...entry("paydays", "payday", "Payday", "2026-03-15"), data: { amount: 100 } },
      { ...entry("holidays", "ides", "Ides of March", "2026-03-15"), data: { amount: 0 } },
      { ...entry("seasons", "spring", "Spring", "2026-03-01", "2026-05-31"), data: { amount: -1 } },
    ]);
    expect(calendar.on("2026-04-15")).toStrictEqual([
      { ...entry("paydays", "payday", "Payday", "2026-04-15"), data: { amount: 100 } },
      { ...entry("seasons", "spring", "Spring", "2026-03-01", "2026-05-31"), data: { amount: -1 } },
    ]);
    expect(calendar.on("2026-06-01")).toStrictEqual([]);
  });

  it("returns nothing from no calendars", () => {
    expect(createCalendar([]).on("2026-12-24")).toStrictEqual([]);
  });
});
