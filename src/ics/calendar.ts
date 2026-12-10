import { type Calendar, type Entry, byStart } from "../calendar.ts";
import { type Day, rangeOf, serial } from "../day.ts";
import { isTimeZone } from "../zone.ts";
import { componentsNamed, parseComponents } from "./components.ts";
import { type IcsData, entriesIn, eventOf } from "./events.ts";
import { unfold } from "./lines.ts";
import { dateIn } from "./time.ts";

export interface IcsOptions {
  timeZone?: string;
}

export function fromIcs(id: string, text: string, options: IcsOptions = {}): Calendar<IcsData> {
  if (options.timeZone !== undefined && !isTimeZone(options.timeZone)) {
    throw new RangeError(`whats-on: "${options.timeZone}" is not a time zone`);
  }
  const events = componentsNamed(parseComponents(unfold(text)), "VEVENT").map(eventOf);
  // A moved or cancelled occurrence comes as its own VEVENT with the UID of its series and a
  // RECURRENCE-ID naming the start it replaces; the series leaves that start out.
  for (const change of events) {
    for (const series of events) {
      if (change.replaces !== null && series.replaces === null && series.uid === change.uid) {
        series.excluded.add(dateIn(change.replaces, series.start.frame));
      }
    }
  }
  const live = events.filter((event) => !event.cancelled);
  const entriesBetween = (first: number, last: number) =>
    live.flatMap((event) => entriesIn(event, first, last, options.timeZone));

  return {
    id,
    on(day: Day): Entry<IcsData>[] {
      const today = serial(day);

      return entriesBetween(today, today);
    },
    between(from: Day, to: Day): Entry<IcsData>[] {
      return byStart(entriesBetween(...rangeOf(from, to)));
    },
  };
}
