import { expect, it } from "vite-plus/test";
import { czPublicHolidays } from "../src/cz.ts";
import { addDays, createCalendar } from "../src/index.ts";

function holidaysIn(year: number): string[] {
  const calendar = createCalendar([czPublicHolidays]);
  const found: string[] = [];
  for (let day = `${year}-01-01`; day.startsWith(String(year)); day = addDays(day, 1)) {
    found.push(...calendar.on(day).map((entry) => `${day} ${entry.id}`));
  }

  return found;
}

it("lists the 13 Czech public holidays of 2026", () => {
  expect(holidaysIn(2026)).toEqual([
    "2026-01-01 new-year",
    "2026-04-03 good-friday",
    "2026-04-06 easter-monday",
    "2026-05-01 labour-day",
    "2026-05-08 victory-day",
    "2026-07-05 cyril-methodius",
    "2026-07-06 jan-hus",
    "2026-09-28 statehood",
    "2026-10-28 independence",
    "2026-11-17 freedom",
    "2026-12-24 christmas-eve",
    "2026-12-25 christmas-day",
    "2026-12-26 st-stephen",
  ]);
});

it("has no Good Friday before 2016", () => {
  expect(holidaysIn(2015)).not.toContain("2015-04-03 good-friday");
  expect(holidaysIn(2016)).toContain("2016-03-25 good-friday");
});

it("returns the full entry", () => {
  expect(createCalendar([czPublicHolidays]).on("2026-12-24")).toEqual([
    {
      id: "christmas-eve",
      calendar: "cz-public-holidays",
      title: "Štědrý den",
      data: { en: "Christmas Eve", kind: "other" },
      start: "2026-12-24",
      end: "2026-12-24",
    },
  ]);
});
