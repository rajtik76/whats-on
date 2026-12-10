import { fromIcs } from "../../../src/ics/index.ts";
import { type Day, addDays } from "../../../src/index.ts";

export function calendarOf(...events: string[][]) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0"];
  for (const [index, event] of events.entries()) {
    lines.push("BEGIN:VEVENT", `UID:e${index + 1}`, ...event, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");

  return fromIcs("t", lines.join("\r\n"), { timeZone: "Europe/Prague" });
}

export function starts(event: string[], from: Day, to: Day): Day[] {
  const calendar = calendarOf(event);
  const found = new Set<Day>();
  for (let day = from; day <= to; day = addDays(day, 1)) {
    calendar.on(day).forEach((entry) => found.add(entry.start));
  }

  return [...found];
}
