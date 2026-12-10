import { describe, expect, it } from "vite-plus/test";
import { type Calendar, createCalendar, fromRules } from "../../src/index.ts";
import { entry } from "./helpers.ts";

describe("returned data", () => {
  it("carries data exactly, falsy values included, and leaves it out when absent", () => {
    const calendar = createCalendar([
      fromRules<unknown>("data", [
        { id: "zero", title: "Zero", on: "01-01", data: 0 },
        { id: "null", title: "Null", on: "01-01", data: null },
        { id: "false", title: "False", on: "01-01", data: false },
        { id: "empty", title: "Empty", on: "01-01", data: "" },
        { id: "none", title: "None", on: "01-01" },
      ]),
    ]);
    const day = "2026-01-01";

    expect(calendar.on(day)).toStrictEqual([
      { ...entry("data", "zero", "Zero", day), data: 0 },
      { ...entry("data", "null", "Null", day), data: null },
      { ...entry("data", "false", "False", day), data: false },
      { ...entry("data", "empty", "Empty", day), data: "" },
      entry("data", "none", "None", day),
    ]);
    expect(Object.keys(calendar.on(day)[4]!)).toStrictEqual([
      "id",
      "title",
      "start",
      "end",
      "calendar",
    ]);
  });

  it("passes extra fields of a custom calendar through and keeps its own calendar name", () => {
    const custom: Calendar = {
      id: "custom",
      on: (day) => [
        { id: "a", title: "A", start: day, end: day, colour: "red" } as never,
        { id: "b", title: "B", start: day, end: day, calendar: "upstream" },
      ],
    };

    expect(createCalendar([custom]).on("2026-01-01")).toStrictEqual([
      { ...entry("custom", "a", "A", "2026-01-01"), colour: "red" },
      entry("upstream", "b", "B", "2026-01-01"),
    ]);
  });

  it("leaves a custom calendar's entries untouched", () => {
    const own = { id: "a", title: "A", start: "2026-01-01", end: "2026-01-01" };
    const custom: Calendar = { id: "custom", on: () => [own] };
    createCalendar([custom]).on("2026-01-01");

    expect(own).toStrictEqual({ id: "a", title: "A", start: "2026-01-01", end: "2026-01-01" });
  });

  it("returns fresh entries on every call", () => {
    const calendar = createCalendar([fromRules("x", [{ id: "x", title: "X", on: "01-01" }])]);
    calendar.on("2026-01-01")[0]!.title = "changed";

    expect(calendar.on("2026-01-01")).toStrictEqual([entry("x", "x", "X", "2026-01-01")]);
  });

  it("ignores later changes to the rules and calendars it was given", () => {
    const rule = { id: "x", title: "X", on: "01-01" as string };
    const rules = [rule];
    const calendars = [fromRules("x", rules)];
    const calendar = createCalendar(calendars);
    rule.on = "02-02";
    rule.title = "changed";
    rules.push({ id: "y", title: "Y", on: "01-01" });
    calendars.push(fromRules("z", [{ id: "z", title: "Z", on: "01-01" }]));

    expect(calendar.on("2026-01-01")).toStrictEqual([entry("x", "x", "X", "2026-01-01")]);
    expect(calendar.calendars).toHaveLength(1);
  });

  it("asks no calendar about a malformed day", () => {
    let asked = 0;
    const counting: Calendar = {
      id: "counting",
      on: () => {
        asked += 1;
        return [];
      },
    };

    expect(() => createCalendar([counting]).on("2026-02-30")).toThrow(TypeError);
    expect(asked).toBe(0);
  });

  it("lets an error of a calendar through", () => {
    const broken: Calendar = {
      id: "broken",
      on: () => {
        throw new Error("feed down");
      },
    };

    expect(() => createCalendar([broken]).on("2026-01-01")).toThrow("feed down");
  });
});
