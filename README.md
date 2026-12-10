# whats-on

Plug in any calendars - holidays, name days, your own rules - and ask what's on for a given day.

Framework agnostic, no runtime dependencies, written in TypeScript and shipped as plain ES modules with type declarations.

```bash
npm install @rajtik76/whats-on
```

## Examples

### One source

```js
import { createCalendar, fromRules } from "@rajtik76/whats-on";

const holidays = fromRules("holidays", [
  { id: "new-year", title: "New Year's Day", on: "01-01" },
  { id: "thanksgiving", title: "Thanksgiving", on: { nth: 4, weekday: "thu", month: 11 } },
  { id: "christmas", title: "Christmas Day", on: "12-25" },
]);

const cal = createCalendar([holidays]);

cal.on("2026-11-26");
// [{ id: "thanksgiving", calendar: "holidays", title: "Thanksgiving",
//    start: "2026-11-26", end: "2026-11-26" }]

cal.on("2026-11-27"); // []
```

### Two sources

Each entry says which calendar it came from.

```js
const birthdays = fromRules("birthdays", [
  { id: "alice", title: "Alice's birthday", on: "11-26" },
  { id: "bob", title: "Bob's birthday", on: "03-14" },
]);

const cal = createCalendar([holidays, birthdays]);

cal.on("2026-11-26");
// [
//   { id: "thanksgiving", calendar: "holidays", title: "Thanksgiving",
//     start: "2026-11-26", end: "2026-11-26" },
//   { id: "alice", calendar: "birthdays", title: "Alice's birthday",
//     start: "2026-11-26", end: "2026-11-26" },
// ]
```

### A source with periods

A rule with `from` and `to` covers every day in between. Each entry tells where its period starts and ends, so you can work out how far into it a day is.

```js
import { createCalendar, daysBetween, fromRules } from "@rajtik76/whats-on";

const seasons = fromRules("seasons", [
  // Advent starts on the 4th Sunday before Christmas Day
  { id: "advent", title: "Advent", from: { nth: 4, weekday: "sun", before: "12-25" }, to: "12-24" },
  // `to` before `from`: the period runs over New Year
  { id: "winter-break", title: "Winter break", from: "12-20", to: "01-04" },
]);

const cal = createCalendar([seasons]);

cal.on("2026-12-21");
// [
//   { id: "advent", calendar: "seasons", title: "Advent",
//     start: "2026-11-29", end: "2026-12-24" },
//   { id: "winter-break", calendar: "seasons", title: "Winter break",
//     start: "2026-12-20", end: "2027-01-04" },
// ]

cal.on("2027-01-02");
// [{ id: "winter-break", calendar: "seasons", title: "Winter break",
//    start: "2026-12-20", end: "2027-01-04" }]

// Candles lit on an Advent wreath: one more every Sunday of Advent
const day = "2026-12-21";
const advent = cal.on(day).find((entry) => entry.id === "advent");
const candles = advent ? Math.floor(daysBetween(advent.start, day) / 7) + 1 : 0; // 4
```

## Days, not dates

A day is a `YYYY-MM-DD` string. It has no time and no time zone, so `2026-12-24` means Christmas Eve on any machine. Turn a moment into a day with `toDay`, naming the zone you care about:

```js
toDay(new Date(), "America/New_York"); // "2026-12-10"
toDay(Date.now()); // runtime time zone
```

Helpers for day arithmetic:

| Function                | Result                                      |
| ----------------------- | ------------------------------------------- |
| `addDays(day, n)`       | the day `n` days later (negative goes back) |
| `daysBetween(from, to)` | whole days from `from` to `to`              |
| `dayOfWeek(day)`        | 0 Sunday to 6 Saturday, like `Date#getDay`  |
| `isDay(value)`          | `true` for an existing `YYYY-MM-DD` day     |
| `easterSunday(year)`    | Easter Sunday (Gregorian) as a day          |

Days run from `0000-01-01` to `9999-12-31`. A malformed or impossible day such as `2026-02-30` throws a `TypeError`; stepping past either end with `addDays`, or a moment outside them in `toDay`, throws a `RangeError`.

## Calendars

A calendar is any object with an `id` and an `on(day)` method returning entries:

```ts
interface Entry<D = unknown> {
  id: string;
  title: string;
  data?: D;
  start: Day; // first day of the occurrence the asked day belongs to
  end: Day; // last day; equal to start for a single day
}
```

`createCalendar(calendars, { id? })` asks each calendar in turn and adds `calendar`, the id of the calendar each entry came from. The result is a calendar itself, so calendars nest.

There are four ways to make one: rules, an ICS file, your own function, or an adapter to data someone else keeps.

### A range of days

`between(from, to)` on a combined calendar returns every occurrence touching the range, each once and sorted by start. Periods already running on `from` come with their real start.

```js
const cal = createCalendar([holidays, seasons]);

cal.between("2026-12-20", "2027-01-05");
// Advent (from 2026-11-29), Winter break, Christmas Day, New Year's Day

// Coming up next: one entry per holiday, starting today or later
const today = "2026-12-26";
const comingUp = cal.between(today, addDays(today, 364)).filter((entry) => entry.start >= today);
```

### Rules

`fromRules(id, rules)` builds a calendar from plain data, so the rules can live in a JSON file. Malformed rules, including unknown keys such as a misspelt `sinse`, throw a `TypeError` naming the rule.

```js
fromRules("family", [
  { id: "mothers-day", title: "Mother's Day", on: { nth: 2, weekday: "sun", month: 5 } },
  {
    id: "summer-camp",
    title: "Summer camp",
    from: "07-12",
    to: "07-25",
    data: { colour: "green" },
  },
  { id: "old-holiday", title: "Old holiday", on: "05-09", until: 2000 },
]);
```

A rule has `id`, `title`, optional `data`, and either `on` for a single day or `from` and `to` for a period, both ends included. A period ends on the first `to` on or after `from`, at most a year later, so `to` before `from` crosses New Year. A one-off period, with full dates at both ends, can be any length; a one-off `to` needs a one-off `from`. Optional `since` and `until` limit the rule to a range of years, both inclusive; a period counts in the year it starts. Rules with the same `id` are fine, for example one school break split into several periods.

`on`, `from` and `to` take a date expression:

| Expression                                             | Day                                           |
| ------------------------------------------------------ | --------------------------------------------- |
| `"12-24"`                                              | 24 December every year                        |
| `"2026-12-24"`                                         | that day only                                 |
| `{ easter: -2 }`                                       | 2 days before Easter Sunday (Good Friday)     |
| `{ nth: 2, weekday: "sun", month: 5 }`                 | 2nd Sunday of May                             |
| `{ nth: -1, weekday: "fri", month: 11 }`               | last Friday of November                       |
| `{ nth: 4, weekday: "sun", before: "12-25" }`          | 4th Sunday before 25 December (Advent)        |
| `{ nth: 1, weekday: "mon", after: { easter: 0 } }`     | 1st Monday after Easter Sunday                |
| `{ date: "03-01", days: -1 }`                          | the day before 1 March (last day of February) |
| `{ nth: 4, weekday: "sun", before: "12-25", days: 1 }` | the day after the 1st Advent Sunday           |

Every object expression takes an optional `days` to shift the result; `{ date: ... }` wraps a plain date so it can be shifted too. All shifts in an expression together may move it by a year at most. Weekdays are `sun`, `mon`, `tue`, `wed`, `thu`, `fri`, `sat`. `before` and `after` never count the date itself and take any expression. A day that does not exist in a given year (29 February, a 5th Monday) simply has no entry that year. Occurrences reaching past `0000-01-01` or `9999-12-31` are left out.

### ICS files

`@rajtik76/whats-on/ics` turns the text of an `.ics` file, such as a Google, Apple or Outlook calendar export or feed, into a calendar. Fetching the file is up to you.

```js
import { createCalendar } from "@rajtik76/whats-on";
import { fromIcs } from "@rajtik76/whats-on/ics";

const text = await (await fetch("/calendars/family.ics")).text();
const cal = createCalendar([fromIcs("family", text, { timeZone: "Europe/Prague" })]);

cal.on("2026-12-14");
// [{ id: "swimming@family", calendar: "family", title: "Swimming lessons",
//    start: "2026-12-14", end: "2026-12-14",
//    data: { uid: "swimming@family", allDay: false, location: "Aquapark, Plzeň" } }]
```

Each event becomes an entry: `id` is its UID, `title` its SUMMARY, and `data` holds `uid`, `allDay` and, when present, `description`, `location`, `url` and `categories`. All-day events keep their dates. Timed events land on the days they cover in `timeZone`, or in their own zone when none is given; UTC times then use the runtime's zone. A Windows zone name, as Outlook writes it, is read as local time.

Supported: all-day and timed events, `DTEND` or `DURATION`, `RRULE` with `FREQ` `DAILY`, `WEEKLY`, `MONTHLY` or `YEARLY` and `INTERVAL`, `COUNT`, `UNTIL`, `BYDAY` (numbered too, like `2TU` or `-1SU`), `BYMONTHDAY`, `BYMONTH` and `WKST`, then `RDATE`, `EXDATE`, moved or cancelled occurrences (`RECURRENCE-ID`) and `STATUS:CANCELLED`. Anything else in an `RRULE`, such as `BYSETPOS`, `BYWEEKNO` or an hourly rule, throws a `TypeError` naming the event rather than giving wrong days.

### Your own function

```js
const weekend = {
  id: "weekend",
  on: (day) =>
    [0, 6].includes(dayOfWeek(day))
      ? [{ id: "weekend", title: "Weekend", start: day, end: day }]
      : [],
};
```

`between()` on a combined calendar asks a calendar like this one day by day. A calendar can also have its own `between(from, to)`, returning every occurrence touching the range once, sorted by start; `createCalendar` then uses that instead. Rules and ICS calendars have one, so a year of them takes well under a millisecond.

### Adapters to existing data

Data others already maintain is a few lines away. Install the package you need next to `whats-on`.

[date-holidays](https://www.npmjs.com/package/date-holidays) - public holidays of most countries:

```js
import Holidays from "date-holidays";

function fromDateHolidays(id, holidays) {
  const years = new Map();
  const ofYear = (year) => {
    if (!years.has(year)) years.set(year, holidays.getHolidays(year));
    return years.get(year);
  };

  return {
    id,
    on: (day) =>
      ofYear(Number(day.slice(0, 4)))
        .filter((holiday) => holiday.date.slice(0, 10) === day)
        .map((holiday) => ({
          id: holiday.rule,
          title: holiday.name,
          data: holiday,
          start: day,
          end: day,
        })),
  };
}

const usHolidays = fromDateHolidays("us-holidays", new Holidays("US"));
```

[namedays-cs](https://www.npmjs.com/package/namedays-cs) - Czech name days:

```js
import { getNameDay } from "namedays-cs";

const namedays = {
  id: "namedays-cs",
  on(day) {
    const [year, month, date] = day.split("-").map(Number);
    const names = getNameDay(new Date(year, month - 1, date));

    return names.length === 0
      ? []
      : [{ id: "nameday", title: names.join(", "), data: names, start: day, end: day }];
  },
};
```

## Development

```bash
npm install
npm test           # vp test
npm run coverage   # vp test --coverage, 100% required
npm run check      # vp check: format, lint, types
npm run build      # vp pack
```

## License

MIT
