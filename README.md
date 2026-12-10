# whats-on

Plug in any calendars - holidays, name days, your own rules - and ask what's on for a given day.

Framework agnostic, no runtime dependencies, written in TypeScript and shipped as plain ES modules with type declarations.

```bash
npm install whats-on
```

```js
import { createCalendar, fromRules, toDay } from "whats-on";
import { czPublicHolidays } from "whats-on/cz";

const decor = fromRules("decor", [
  { id: "christmas-tree", title: "Christmas tree", from: "12-24", to: "01-06" },
  { id: "advent", title: "Advent", from: { nth: 4, weekday: "sun", before: "12-25" }, to: "12-24" },
]);

const cal = createCalendar([czPublicHolidays, decor]);

cal.on("2026-12-24");
// [
//   { id: "christmas-eve", calendar: "cz-public-holidays", title: "Štědrý den",
//     data: { en: "Christmas Eve", kind: "other" }, start: "2026-12-24", end: "2026-12-24" },
//   { id: "christmas-tree", calendar: "decor", title: "Christmas tree",
//     start: "2026-12-24", end: "2027-01-06" },
//   { id: "advent", calendar: "decor", title: "Advent", start: "2026-11-29", end: "2026-12-24" },
// ]

cal.on(toDay(new Date(), "Europe/Prague"));
```

## Days, not dates

A day is a `YYYY-MM-DD` string. It has no time and no time zone, so `2026-12-24` means Christmas Eve on any machine. Turn a moment into a day with `toDay`, naming the zone you care about:

```js
toDay(new Date(), "Europe/Prague"); // "2026-12-10"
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

A malformed or impossible day such as `2026-02-30` throws a `TypeError`.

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

There are three ways to make one.

### Rules

`fromRules(id, rules)` builds a calendar from plain data, so the rules can live in a JSON file. Malformed rules throw a `TypeError` naming the rule.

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

A rule has `id`, `title`, optional `data`, and either `on` for a single day or `from` and `to` for a run of days, both ends included. When `to` comes before `from`, the run crosses New Year. Optional `since` and `until` limit the rule to a range of years, both inclusive.

`on`, `from` and `to` take a date expression:

| Expression                                         | Day                                       |
| -------------------------------------------------- | ----------------------------------------- |
| `"12-24"`                                          | 24 December every year                    |
| `"2026-12-24"`                                     | that day only                             |
| `{ easter: -2 }`                                   | 2 days before Easter Sunday (Good Friday) |
| `{ nth: 2, weekday: "sun", month: 5 }`             | 2nd Sunday of May                         |
| `{ nth: -1, weekday: "fri", month: 11 }`           | last Friday of November                   |
| `{ nth: 4, weekday: "sun", before: "12-25" }`      | 4th Sunday before 25 December (Advent)    |
| `{ nth: 1, weekday: "mon", after: { easter: 0 } }` | 1st Monday after Easter Sunday            |

Weekdays are `sun`, `mon`, `tue`, `wed`, `thu`, `fri`, `sat`. `before` and `after` never count the date itself and take any expression. A day that does not exist in a given year (29 February, a 5th Monday) simply has no entry that year.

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

const slovakHolidays = fromDateHolidays("sk-holidays", new Holidays("SK"));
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
      : [{ id: "nameday", title: names.join(" a "), data: names, start: day, end: day }];
  },
};
```

## Using start and end

Entries carry the whole occurrence, so the app can work out where in it a day lies. Candles on an Advent wreath, one more each Advent Sunday:

```js
const advent = cal.on(day).find((entry) => entry.id === "advent");
const candles = advent ? Math.floor(daysBetween(advent.start, day) / 7) + 1 : 0;
```

## Czech public holidays

`whats-on/cz` exports `czPublicHolidays`, the 13 days off under Act No. 245/2000 Coll. (Good Friday from 2016), and `czPublicHolidayRules`, the rules it is built from. Titles are Czech; `data` holds the English name in `en` and `kind`: `state` for a státní svátek, `other` for an ostatní svátek. Name days, Advent and decorations are left to your own rules.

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
