import type { Entry } from "../calendar.ts";
import { daySerial } from "../day.ts";
import { type Component, propertiesOf, propertyOf } from "./components.ts";
import { splitText, unescapeText } from "./lines.ts";
import { type Recurrence, parseRule, recurrences } from "./rrule.ts";
import {
  type Stamp,
  dateIn,
  dayOfMoment,
  momentOf,
  parseDuration,
  parseStamp,
  parseStamps,
  wallSecondsIn,
} from "./time.ts";

const SECONDS_PER_DAY = 86_400;
const MS_PER_DAY = 86_400_000;

export interface IcsData {
  uid: string;
  allDay: boolean;
  description?: string;
  location?: string;
  url?: string;
  categories?: string[];
}

export interface IcsEvent {
  uid: string;
  title: string;
  data: IcsData;
  start: Stamp;
  days: number | null;
  ms: number;
  rule: Recurrence | null;
  extra: number[];
  excluded: Set<number>;
  replaces: Stamp | null;
  cancelled: boolean;
}

function length(component: Component, start: Stamp, fail: (message: string) => never) {
  const allDay = start.frame.kind === "date";
  const dtend = propertyOf(component, "DTEND");
  const duration = propertyOf(component, "DURATION");
  let seconds = allDay ? SECONDS_PER_DAY : 0;
  if (dtend !== undefined) {
    const end = parseStamp(dtend);
    if ((end.frame.kind === "date") !== allDay) {
      fail("mixes a date and a date-time in DTSTART and DTEND");
    }
    seconds = (momentOf(end) - momentOf(start)) / 1000;
  } else if (duration !== undefined) {
    seconds = parseDuration(duration.value);
  }
  if (seconds < 0) {
    fail("ends before it starts");
  }

  return allDay
    ? { days: Math.max(Math.ceil(seconds / SECONDS_PER_DAY), 1), ms: 0 }
    : { days: null, ms: seconds * 1000 };
}

function dataOf(component: Component, uid: string, allDay: boolean): IcsData {
  const text = (name: string) => {
    const property = propertyOf(component, name);

    return property === undefined ? {} : { [name.toLowerCase()]: unescapeText(property.value) };
  };
  const url = propertyOf(component, "URL");
  const categories = propertiesOf(component, "CATEGORIES").flatMap((property) =>
    splitText(property.value),
  );

  return {
    uid,
    allDay,
    ...text("DESCRIPTION"),
    ...text("LOCATION"),
    ...(url === undefined ? {} : { url: url.value }),
    ...(categories.length === 0 ? {} : { categories }),
  };
}

// An UNTIL given as a date ends the series with that whole day, and so does an exact UNTIL for
// a floating series (Outlook's Windows zones), whose clock cannot be lined up with it.
function untilIn(start: Stamp, rule: Component["properties"][number]) {
  return (text: string) => {
    const until = parseStamp(rule, text);
    const loose =
      until.frame.kind === "date" ||
      (start.frame.kind === "floating" && until.frame.kind !== "floating");

    return loose ? (until.date + 1) * SECONDS_PER_DAY - 1 : wallSecondsIn(until, start.frame);
  };
}

export function eventOf(component: Component, index: number): IcsEvent {
  const uid = propertyOf(component, "UID")?.value ?? `event-${index + 1}`;
  const fail = (message: string): never => {
    throw new TypeError(`whats-on: ICS event "${uid}" ${message}`);
  };
  const dtstart = propertyOf(component, "DTSTART") ?? fail("has no DTSTART");
  const start = parseStamp(dtstart);
  const rrule = propertyOf(component, "RRULE");
  const recurrenceId = propertyOf(component, "RECURRENCE-ID");
  if (recurrenceId?.params.RANGE?.toUpperCase() === "THISANDFUTURE") {
    fail("uses RECURRENCE-ID with RANGE=THISANDFUTURE, which is not supported");
  }
  const datesOf = (name: string) =>
    propertiesOf(component, name).flatMap((property) =>
      parseStamps(property).map((stamp) => dateIn(stamp, start.frame)),
    );
  const summary = propertyOf(component, "SUMMARY");

  return {
    uid,
    title: summary === undefined ? "" : unescapeText(summary.value),
    data: dataOf(component, uid, start.frame.kind === "date"),
    start,
    ...length(component, start, fail),
    rule: rrule === undefined ? null : parseRule(rrule.value, untilIn(start, rrule), fail),
    extra: datesOf("RDATE"),
    excluded: new Set(datesOf("EXDATE")),
    replaces: recurrenceId === undefined ? null : parseStamp(recurrenceId),
    cancelled: propertyOf(component, "STATUS")?.value.toUpperCase() === "CANCELLED",
  };
}

function startsBetween(event: IcsEvent, from: number, to: number): number[] {
  const series =
    event.rule === null
      ? [event.start.date]
      : recurrences(event.rule, event.start.date, event.start.seconds, from, to);

  return [...new Set([...series, ...event.extra])].filter(
    (date) => date >= from && date <= to && !event.excluded.has(date),
  );
}

function entryAt(event: IcsEvent, date: number, timeZone: string | undefined): Entry<IcsData> {
  const base = { id: event.uid, title: event.title, data: event.data };
  if (event.days !== null) {
    return { ...base, start: daySerial(date), end: daySerial(date + event.days - 1) };
  }
  const moment = momentOf({ ...event.start, date });
  const last = moment + Math.max(event.ms - 1000, 0);

  return {
    ...base,
    start: daySerial(dayOfMoment(moment, event.start.frame, timeZone)),
    end: daySerial(dayOfMoment(last, event.start.frame, timeZone)),
  };
}

// An occurrence that reaches `first` starts at most its own length before it; reading it in
// another time zone moves it by a day at most either way.
export function entriesIn(
  event: IcsEvent,
  first: number,
  last: number,
  timeZone: string | undefined,
) {
  const span = event.days ?? Math.ceil(event.ms / MS_PER_DAY) + 1;

  return startsBetween(event, first - span - 1, last + 1)
    .map((date) => entryAt(event, date, timeZone))
    .filter((entry) => entry.start <= daySerial(last) && daySerial(first) <= entry.end);
}
