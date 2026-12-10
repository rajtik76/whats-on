import { type Rule, fromRules } from "./rules.ts";

export interface CzHolidayData {
  en: string;
  kind: "state" | "other";
}

export const czPublicHolidayRules: readonly Rule<CzHolidayData>[] = [
  {
    id: "new-year",
    title: "Den obnovy samostatného českého státu, Nový rok",
    on: "01-01",
    data: { en: "Restoration Day of the Independent Czech State, New Year's Day", kind: "state" },
  },
  {
    id: "good-friday",
    title: "Velký pátek",
    on: { easter: -2 },
    since: 2016,
    data: { en: "Good Friday", kind: "other" },
  },
  {
    id: "easter-monday",
    title: "Velikonoční pondělí",
    on: { easter: 1 },
    data: { en: "Easter Monday", kind: "other" },
  },
  {
    id: "labour-day",
    title: "Svátek práce",
    on: "05-01",
    data: { en: "Labour Day", kind: "other" },
  },
  {
    id: "victory-day",
    title: "Den vítězství",
    on: "05-08",
    data: { en: "Victory Day", kind: "state" },
  },
  {
    id: "cyril-methodius",
    title: "Den slovanských věrozvěstů Cyrila a Metoděje",
    on: "07-05",
    data: { en: "Saints Cyril and Methodius Day", kind: "state" },
  },
  {
    id: "jan-hus",
    title: "Den upálení mistra Jana Husa",
    on: "07-06",
    data: { en: "Jan Hus Day", kind: "state" },
  },
  {
    id: "statehood",
    title: "Den české státnosti",
    on: "09-28",
    data: { en: "St. Wenceslas Day, Czech Statehood Day", kind: "state" },
  },
  {
    id: "independence",
    title: "Den vzniku samostatného československého státu",
    on: "10-28",
    data: { en: "Independent Czechoslovak State Day", kind: "state" },
  },
  {
    id: "freedom",
    title: "Den boje za svobodu a demokracii a Mezinárodní den studentstva",
    on: "11-17",
    data: {
      en: "Struggle for Freedom and Democracy Day and International Students' Day",
      kind: "state",
    },
  },
  {
    id: "christmas-eve",
    title: "Štědrý den",
    on: "12-24",
    data: { en: "Christmas Eve", kind: "other" },
  },
  {
    id: "christmas-day",
    title: "1. svátek vánoční",
    on: "12-25",
    data: { en: "Christmas Day", kind: "other" },
  },
  {
    id: "st-stephen",
    title: "2. svátek vánoční",
    on: "12-26",
    data: { en: "St. Stephen's Day", kind: "other" },
  },
];

export const czPublicHolidays = fromRules("cz-public-holidays", czPublicHolidayRules);
