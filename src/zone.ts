export interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formats = new Map<string, Intl.DateTimeFormat>();

function formatFor(timeZone: string | undefined): Intl.DateTimeFormat {
  const key = timeZone ?? "";
  let format = formats.get(key);
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      era: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formats.set(key, format);
  }

  return format;
}

// Intl counts years before 1 AD by era (1 BC, 2 BC); the astronomical year is 1 - that.
export function wallClock(moment: Date | number, timeZone?: string): WallClock {
  const parts = Object.fromEntries(
    formatFor(timeZone)
      .formatToParts(moment)
      .map((part) => [part.type, part.value]),
  );
  const eraYear = Number(parts.year);

  return {
    year: parts.era === "BC" ? 1 - eraYear : eraYear,
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

export function wallMoment(wall: WallClock): number {
  const moment = new Date(0);
  moment.setUTCFullYear(wall.year, wall.month - 1, wall.day);
  moment.setUTCHours(wall.hour, wall.minute, wall.second);

  return moment.getTime();
}

export function isTimeZone(value: string): boolean {
  try {
    formatFor(value);

    return true;
  } catch {
    return false;
  }
}

// Read the wall time as UTC, shift it by the zone's offset there, then by the offset at the
// result, which differs when a clock change lies between. A wall time skipped by a spring-forward
// change lands just after it; a repeated one at a fall-back change resolves to its later instance.
export function zonedMoment(wall: WallClock, timeZone: string): number {
  const asUtc = wallMoment(wall);
  const offsetAt = (moment: number) => wallMoment(wallClock(moment, timeZone)) - moment;

  return asUtc - offsetAt(asUtc - offsetAt(asUtc));
}
