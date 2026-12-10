import type { Day, Occurrence } from "../../src/index.ts";
import { addDays } from "../../src/index.ts";

export function sweep(calendar: { on(day: Day): unknown[] }, from: Day, to: Day) {
  const days: Record<Day, unknown[]> = {};
  for (let day = from; day <= to; day = addDays(day, 1)) {
    days[day] = calendar.on(day);
  }

  return days;
}

export function entry(
  calendar: string,
  id: string,
  title: string,
  start: Day,
  end: Day = start,
): Occurrence {
  return { id, calendar, title, start, end };
}
