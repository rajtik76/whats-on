import { describe, expect, it } from "vite-plus/test";
import { createCalendar, fromRules } from "../../src/index.ts";
import { entry, sweep } from "./helpers.ts";

describe("one calendar", () => {
  it("returns a single-day event and an interval that covers it", () => {
    const plans = createCalendar([
      fromRules("plans", [
        { id: "meeting", title: "Meeting", on: "01-03" },
        { id: "trip", title: "Trip", from: "01-01", to: "01-04" },
      ]),
    ]);
    const meeting = entry("plans", "meeting", "Meeting", "2027-01-03");
    const trip = entry("plans", "trip", "Trip", "2027-01-01", "2027-01-04");

    expect(sweep(plans, "2026-12-31", "2027-01-05")).toStrictEqual({
      "2026-12-31": [],
      "2027-01-01": [trip],
      "2027-01-02": [trip],
      "2027-01-03": [meeting, trip],
      "2027-01-04": [trip],
      "2027-01-05": [],
    });
  });

  it("returns both intervals where they overlap, each with its own start and end", () => {
    const plans = createCalendar([
      fromRules("plans", [
        { id: "a", title: "A", from: "01-01", to: "01-05" },
        { id: "b", title: "B", from: "01-04", to: "01-08" },
      ]),
    ]);
    const a = entry("plans", "a", "A", "2027-01-01", "2027-01-05");
    const b = entry("plans", "b", "B", "2027-01-04", "2027-01-08");

    expect(sweep(plans, "2027-01-03", "2027-01-09")).toStrictEqual({
      "2027-01-03": [a],
      "2027-01-04": [a, b],
      "2027-01-05": [a, b],
      "2027-01-06": [b],
      "2027-01-07": [b],
      "2027-01-08": [b],
      "2027-01-09": [],
    });
  });

  it("returns an interval nested inside another", () => {
    const plans = createCalendar([
      fromRules("plans", [
        { id: "december", title: "December", from: "12-01", to: "12-31" },
        { id: "holidays", title: "Holidays", from: "12-24", to: "12-26" },
      ]),
    ]);
    const december = entry("plans", "december", "December", "2026-12-01", "2026-12-31");
    const holidays = entry("plans", "holidays", "Holidays", "2026-12-24", "2026-12-26");

    expect(sweep(plans, "2026-12-23", "2026-12-27")).toStrictEqual({
      "2026-12-23": [december],
      "2026-12-24": [december, holidays],
      "2026-12-25": [december, holidays],
      "2026-12-26": [december, holidays],
      "2026-12-27": [december],
    });
  });

  it("hands over between back-to-back intervals without a gap or a shared day", () => {
    const plans = createCalendar([
      fromRules("plans", [
        { id: "first", title: "First", from: "01-01", to: "01-03" },
        { id: "second", title: "Second", from: "01-04", to: "01-06" },
      ]),
    ]);

    expect(sweep(plans, "2027-01-03", "2027-01-04")).toStrictEqual({
      "2027-01-03": [entry("plans", "first", "First", "2027-01-01", "2027-01-03")],
      "2027-01-04": [entry("plans", "second", "Second", "2027-01-04", "2027-01-06")],
    });
  });

  it("keeps two rules with the same days apart", () => {
    const plans = createCalendar([
      fromRules("plans", [
        { id: "a", title: "A", from: "05-01", to: "05-02" },
        { id: "b", title: "B", from: "05-01", to: "05-02" },
      ]),
    ]);

    expect(plans.on("2026-05-02")).toStrictEqual([
      entry("plans", "a", "A", "2026-05-01", "2026-05-02"),
      entry("plans", "b", "B", "2026-05-01", "2026-05-02"),
    ]);
  });

  it("lets one id cover several periods, each reported with its own bounds", () => {
    const school = createCalendar([
      fromRules("school", [
        { id: "break", title: "School break", from: "02-01", to: "02-07" },
        { id: "break", title: "School break", from: "04-01", to: "04-07" },
      ]),
    ]);

    expect(school.on("2026-02-07")).toStrictEqual([
      entry("school", "break", "School break", "2026-02-01", "2026-02-07"),
    ]);
    expect(school.on("2026-03-01")).toStrictEqual([]);
    expect(school.on("2026-04-01")).toStrictEqual([
      entry("school", "break", "School break", "2026-04-01", "2026-04-07"),
    ]);
  });

  it("mixes an interval over New Year, a New Year's Day event and an interval from 1 January", () => {
    const plans = createCalendar([
      fromRules("plans", [
        { id: "winter-break", title: "Winter break", from: "12-20", to: "01-04" },
        { id: "new-year", title: "New Year's Day", on: "01-01" },
        { id: "ski-week", title: "Ski week", from: "01-01", to: "01-07" },
      ]),
    ]);
    const winterBreak = entry("plans", "winter-break", "Winter break", "2026-12-20", "2027-01-04");
    const skiWeek = entry("plans", "ski-week", "Ski week", "2027-01-01", "2027-01-07");

    expect(sweep(plans, "2026-12-30", "2027-01-05")).toStrictEqual({
      "2026-12-30": [winterBreak],
      "2026-12-31": [winterBreak],
      "2027-01-01": [
        winterBreak,
        entry("plans", "new-year", "New Year's Day", "2027-01-01"),
        skiWeek,
      ],
      "2027-01-02": [winterBreak, skiWeek],
      "2027-01-03": [winterBreak, skiWeek],
      "2027-01-04": [winterBreak, skiWeek],
      "2027-01-05": [skiWeek],
    });
  });

  it("tells apart the end of last winter's break from the start of this one", () => {
    const plans = createCalendar([
      fromRules("plans", [
        { id: "winter-break", title: "Winter break", from: "12-20", to: "01-04" },
      ]),
    ]);

    expect(plans.on("2026-01-04")).toStrictEqual([
      entry("plans", "winter-break", "Winter break", "2025-12-20", "2026-01-04"),
    ]);
    expect(plans.on("2026-01-05")).toStrictEqual([]);
    expect(plans.on("2026-12-19")).toStrictEqual([]);
    expect(plans.on("2026-12-20")).toStrictEqual([
      entry("plans", "winter-break", "Winter break", "2026-12-20", "2027-01-04"),
    ]);
  });

  it("treats an interval with the same start and end as one day", () => {
    const plans = createCalendar([
      fromRules("plans", [{ id: "x", title: "X", from: "03-10", to: "03-10" }]),
    ]);

    expect(sweep(plans, "2026-03-09", "2026-03-11")).toStrictEqual({
      "2026-03-09": [],
      "2026-03-10": [entry("plans", "x", "X", "2026-03-10")],
      "2026-03-11": [],
    });
  });

  it("overlaps a movable interval with a fixed one", () => {
    const plans = createCalendar([
      fromRules("plans", [
        { id: "market", title: "Christmas market", from: "11-27", to: "12-23" },
        {
          id: "advent",
          title: "Advent",
          from: { nth: 4, weekday: "sun", before: "12-25" },
          to: "12-24",
        },
      ]),
    ]);
    const market = entry("plans", "market", "Christmas market", "2026-11-27", "2026-12-23");
    const advent = entry("plans", "advent", "Advent", "2026-11-29", "2026-12-24");

    expect(sweep(plans, "2026-11-28", "2026-11-29")).toStrictEqual({
      "2026-11-28": [market],
      "2026-11-29": [market, advent],
    });
    expect(sweep(plans, "2026-12-23", "2026-12-25")).toStrictEqual({
      "2026-12-23": [market, advent],
      "2026-12-24": [advent],
      "2026-12-25": [],
    });
  });

  it("returns nothing from a calendar without rules", () => {
    expect(createCalendar([fromRules("empty", [])]).on("2026-12-24")).toStrictEqual([]);
  });
});
