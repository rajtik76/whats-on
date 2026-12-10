import { serialFrom } from "../day.ts";
import { isTimeZone, wallClock, zonedMoment } from "../zone.ts";
import type { Property } from "./lines.ts";

const SECONDS_PER_DAY = 86_400;
const MS_PER_SECOND = 1000;

export type Frame =
  | { kind: "date" }
  | { kind: "floating" }
  | { kind: "utc" }
  | { kind: "zone"; zone: string };

export interface Stamp {
  date: number;
  seconds: number;
  frame: Frame;
}

const STAMP = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/;

// A TZID that is not an IANA zone (Outlook writes Windows names) is read as floating local time.
function frameOf(property: Property, hasTime: boolean, utc: boolean): Frame {
  if (!hasTime) {
    return { kind: "date" };
  }
  if (utc) {
    return { kind: "utc" };
  }
  const zone = property.params.TZID;

  return zone !== undefined && isTimeZone(zone) ? { kind: "zone", zone } : { kind: "floating" };
}

export function parseStamp(property: Property, text = property.value): Stamp {
  const match = STAMP.exec(text.trim());
  const date =
    match === null ? null : serialFrom(Number(match[1]), Number(match[2]), Number(match[3]));
  const [hour, minute, second] = [match?.[4], match?.[5], match?.[6]].map(Number);
  if (match === null || date === null || hour! > 23 || minute! > 59 || second! > 60) {
    throw new TypeError(`whats-on: ICS ${property.name} has an invalid date "${text}"`);
  }
  const hasTime = match[4] !== undefined;

  return {
    date,
    seconds: hasTime ? hour! * 3600 + minute! * 60 + Math.min(second!, 59) : 0,
    frame: frameOf(property, hasTime, match[7] === "Z"),
  };
}

export function parseStamps(property: Property): Stamp[] {
  if (property.params.VALUE === "PERIOD") {
    throw new TypeError(`whats-on: ICS ${property.name} with VALUE=PERIOD is not supported`);
  }

  return property.value.split(",").map((text) => parseStamp(property, text));
}

const DURATION = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;

// Days and weeks are nominal, kept apart from the exact hours, minutes and seconds.
export function parseDuration(text: string): { days: number; seconds: number } {
  const match = DURATION.exec(text.trim());
  if (match === null || text.trim().replace(/^[+-]/, "") === "P") {
    throw new TypeError(`whats-on: ICS DURATION "${text}" is not a duration`);
  }
  const [weeks, days, hours, minutes, seconds] = match.slice(2).map((part) => Number(part ?? 0));
  const sign = match[1] === "-" ? -1 : 1;

  return {
    days: sign * (weeks! * 7 + days!),
    seconds: sign * (hours! * 3600 + minutes! * 60 + seconds!),
  };
}

// A date, an all-day series, or a floating time met with a zoned or UTC one cannot be lined up
// to the second and is compared by its day instead.
export function isLoose(stamp: Stamp, frame: Frame): boolean {
  return (
    stamp.frame.kind === "date" ||
    frame.kind === "date" ||
    (stamp.frame.kind === "floating") !== (frame.kind === "floating")
  );
}

export function momentOf(stamp: Stamp): number {
  const wallMs = (stamp.date * SECONDS_PER_DAY + stamp.seconds) * MS_PER_SECOND;
  if (stamp.frame.kind !== "zone") {
    return wallMs;
  }
  const wall = new Date(wallMs);

  return zonedMoment(
    {
      year: wall.getUTCFullYear(),
      month: wall.getUTCMonth() + 1,
      day: wall.getUTCDate(),
      hour: wall.getUTCHours(),
      minute: wall.getUTCMinutes(),
      second: wall.getUTCSeconds(),
    },
    stamp.frame.zone,
  );
}

function sameFrame(one: Frame, other: Frame): boolean {
  return (
    one.kind === other.kind &&
    (one.kind !== "zone" || one.zone === (other as { zone: string }).zone)
  );
}

// Seconds of the wall clock of `frame` at the time `stamp` names, for comparing an EXDATE,
// RDATE, RECURRENCE-ID or UNTIL with the occurrences of an event kept in that frame.
export function wallSecondsIn(stamp: Stamp, frame: Frame): number {
  const floating = (one: Frame) => one.kind === "date" || one.kind === "floating";
  if (sameFrame(stamp.frame, frame) || floating(stamp.frame) || floating(frame)) {
    return stamp.date * SECONDS_PER_DAY + stamp.seconds;
  }
  const moment = momentOf(stamp);
  if (frame.kind === "utc") {
    return moment / MS_PER_SECOND;
  }
  const wall = wallClock(moment, (frame as { zone: string }).zone);

  return (
    serialFrom(wall.year, wall.month, wall.day)! * SECONDS_PER_DAY +
    wall.hour * 3600 +
    wall.minute * 60 +
    wall.second
  );
}

export function dateIn(stamp: Stamp, frame: Frame): number {
  return Math.floor(wallSecondsIn(stamp, frame) / SECONDS_PER_DAY);
}

// The day a moment of an event falls on: floating times keep their own date, zoned times
// read in the asked zone or else their own, UTC times in the asked zone or the runtime's.
export function dayOfMoment(moment: number, frame: Frame, timeZone: string | undefined): number {
  const zone =
    frame.kind === "floating"
      ? "UTC"
      : (timeZone ?? (frame.kind === "zone" ? frame.zone : undefined));

  const wall = wallClock(moment, zone);

  return serialFrom(wall.year, wall.month, wall.day)!;
}
