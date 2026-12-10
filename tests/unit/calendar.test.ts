import { expect, it } from "vite-plus/test";
import { type Calendar, createCalendar, dayOfWeek, fromRules } from "../../src/index.ts";

const decor = fromRules("decor", [
  { id: "christmas", title: "Stromeček", from: "12-24", to: "01-05" },
  { id: "epiphany", title: "Tři králové", on: "01-06" },
]);

const weekend: Calendar = {
  id: "weekend",
  on: (day) =>
    dayOfWeek(day) === 0 || dayOfWeek(day) === 6
      ? [{ id: "weekend", title: "Víkend", start: day, end: day }]
      : [],
};

it("asks every calendar and names where each entry came from", () => {
  const calendar = createCalendar([decor, weekend]);

  expect(calendar.on("2026-12-26").map((entry) => [entry.calendar, entry.id])).toEqual([
    ["decor", "christmas"],
    ["weekend", "weekend"],
  ]);
  expect(calendar.on("2027-01-06").map((entry) => entry.id)).toEqual(["epiphany"]);
  expect(calendar.on("2027-01-07")).toEqual([]);
});

it("nests, keeping the inner calendar names", () => {
  const inner = createCalendar([decor], { id: "inner" });
  const outer = createCalendar([inner, weekend]);

  expect(outer.on("2026-12-24")[0]?.calendar).toBe("decor");
  expect(outer.id).toBe("whats-on");
});

it("rejects a malformed day and a calendar without on()", () => {
  expect(() => createCalendar([decor]).on("24. 12. 2026")).toThrow(TypeError);
  expect(() => createCalendar([{ id: "x" } as never])).toThrow("on(day)");
});

it("walks a calendar without between() day by day, listing each period once", () => {
  const camp: Calendar = {
    id: "camp",
    on: (day) =>
      day >= "2026-07-01" && day <= "2026-07-10"
        ? [
            { id: "camp", title: "Camp", start: "2026-07-01", end: "2026-07-10" },
            { id: "camp", title: "Camp, second group", start: "2026-07-01", end: "2026-07-10" },
          ]
        : [],
  };

  expect(
    createCalendar([camp])
      .between("2026-06-25", "2026-07-15")
      .map((entry) => entry.title),
  ).toEqual(["Camp", "Camp, second group"]);
});
