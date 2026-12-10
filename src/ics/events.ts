import type { Entry } from "../calendar.ts";
import { daySerial, isSupported } from "../day.ts";
import { type Component, propertiesOf, propertyOf } from "./components.ts";
import { splitText, unescapeText } from "./lines.ts";
import { type Recurrence, parseRule, recurrences } from "./rrule.ts";
import {
  type Stamp,
  dateIn,
  isLoose,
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
  nominalDays: number;
  rule: Recurrence | null;
  extra: number[];
  excludedDays: Set<number>;
  excludedTimes: Set<number>;
  replaces: Stamp | null;
  cancelled: boolean;
}

function length(component: Component, start: Stamp, fail: (message: string) => never) {
  const allDay = start.frame.kind === "date";
  const dtend = propertyOf(component, "DTEND");
  const duration = propertyOf(component, "DURATION");
  let days = 0;
  let seconds = allDay ? SECONDS_PER_DAY : 0;
  if (dtend !== undefined) {
    const end = parseStamp(dtend);
    if ((end.frame.kind === "date") !== allDay) {
      fail("mixes a date and a date-time in DTSTART and DTEND");
    }
    const absolute = (stamp: Stamp) => stamp.frame.kind === "utc" || stamp.frame.kind === "zone";
    seconds =
      absolute(start) && absolute(end)
        ? (momentOf(end) - momentOf(start)) / 1000
        : wallSecondsIn(end, start.frame) - wallSecondsIn(start, start.frame);
  } else if (duration !== undefined) {
    ({ days, seconds } = parseDuration(duration.value));
  }
  const total = days * SECONDS_PER_DAY + seconds;
  if (total < 0) {
    fail("ends before it starts");
  }

  return allDay
    ? { days: Math.max(Math.ceil(total / SECONDS_PER_DAY), 1), ms: 0, nominalDays: 0 }
    : { days: null, ms: seconds * 1000, nominalDays: days };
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
    return isLoose(until, start.frame)
      ? (until.date + 1) * SECONDS_PER_DAY - 1
      : wallSecondsIn(until, start.frame);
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
  const stampsOf = (name: string) => propertiesOf(component, name).flatMap(parseStamps);
  // An RDATE with its own time keeps it; one given as a date takes the time of DTSTART.
  const rdateWall = (stamp: Stamp) =>
    stamp.frame.kind === "date"
      ? stamp.date * SECONDS_PER_DAY + start.seconds
      : wallSecondsIn(stamp, start.frame);
  const summary = propertyOf(component, "SUMMARY");

  const event: IcsEvent = {
    uid,
    title: summary === undefined ? "" : unescapeText(summary.value),
    data: dataOf(component, uid, start.frame.kind === "date"),
    start,
    ...length(component, start, fail),
    rule: rrule === undefined ? null : parseRule(rrule.value, untilIn(start, rrule), fail),
    extra: stampsOf("RDATE").map(rdateWall),
    excludedDays: new Set(),
    excludedTimes: new Set(),
    replaces: recurrenceId === undefined ? null : parseStamp(recurrenceId),
    cancelled: propertyOf(component, "STATUS")?.value.toUpperCase() === "CANCELLED",
  };
  stampsOf("EXDATE").forEach((stamp) => exclude(event, stamp));

  return event;
}

// A start named by EXDATE or RECURRENCE-ID leaves out that one occurrence, or the whole day
// when the two cannot be lined up to the second.
export function exclude(event: IcsEvent, stamp: Stamp): void {
  if (isLoose(stamp, event.start.frame)) {
    event.excludedDays.add(dateIn(stamp, event.start.frame));
  } else {
    event.excludedTimes.add(wallSecondsIn(stamp, event.start.frame));
  }
}

// Occurrence starts between the days `from` and `to`, as seconds on the event's own wall clock.
function startsBetween(event: IcsEvent, from: number, to: number): number[] {
  const series =
    event.rule === null
      ? [event.start.date]
      : recurrences(event.rule, event.start.date, event.start.seconds, from, to);
  const walls = [
    ...series.map((date) => date * SECONDS_PER_DAY + event.start.seconds),
    ...event.extra,
  ];

  return [...new Set(walls)].filter((wall) => {
    const date = Math.floor(wall / SECONDS_PER_DAY);

    return (
      date >= from && date <= to && !event.excludedDays.has(date) && !event.excludedTimes.has(wall)
    );
  });
}

function spanAt(event: IcsEvent, wall: number, timeZone: string | undefined): [number, number] {
  const date = Math.floor(wall / SECONDS_PER_DAY);
  if (event.days !== null) {
    return [date, date + event.days - 1];
  }
  const seconds = wall - date * SECONDS_PER_DAY;
  const moment = momentOf({ date, seconds, frame: event.start.frame });
  const ends =
    event.nominalDays === 0
      ? moment
      : momentOf({ date: date + event.nominalDays, seconds, frame: event.start.frame });
  const last = Math.max(ends + event.ms - 1000, moment);

  return [
    dayOfMoment(moment, event.start.frame, timeZone),
    dayOfMoment(last, event.start.frame, timeZone),
  ];
}

// An occurrence that reaches `first` starts at most its own length before it; reading it in
// another time zone moves it by up to two days, as zone offsets lie up to 26 hours apart.
// Occurrences reaching past 0000-01-01 or 9999-12-31 cannot be written as days and are left out.
export function entriesIn(
  event: IcsEvent,
  first: number,
  last: number,
  timeZone: string | undefined,
): Entry<IcsData>[] {
  const span = event.days ?? Math.ceil(event.ms / MS_PER_DAY) + event.nominalDays + 1;

  return startsBetween(event, first - span - 2, last + 2)
    .map((wall) => spanAt(event, wall, timeZone))
    .filter(
      ([start, end]) => isSupported(start) && isSupported(end) && start <= last && first <= end,
    )
    .map(([start, end]) => ({
      id: event.uid,
      title: event.title,
      data: event.data,
      start: daySerial(start),
      end: daySerial(end),
    }));
}
