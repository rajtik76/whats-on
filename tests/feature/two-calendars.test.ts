import { describe, expect, it } from "vite-plus/test";
import { createCalendar, fromRules } from "../../src/index.ts";
import { entry, sweep } from "./helpers.ts";

describe("two calendars", () => {
  const trips = fromRules("trips", [{ id: "trip", title: "Trip", from: "01-01", to: "01-04" }]);
  const work = fromRules("work", [
    { id: "conference", title: "Conference", from: "01-03", to: "01-05" },
    { id: "deadline", title: "Deadline", on: "01-04" },
  ]);
  const trip = entry("trips", "trip", "Trip", "2027-01-01", "2027-01-04");
  const conference = entry("work", "conference", "Conference", "2027-01-03", "2027-01-05");
  const deadline = entry("work", "deadline", "Deadline", "2027-01-04");

  it("merges overlapping intervals and single days from both", () => {
    expect(sweep(createCalendar([trips, work]), "2026-12-31", "2027-01-06")).toStrictEqual({
      "2026-12-31": [],
      "2027-01-01": [trip],
      "2027-01-02": [trip],
      "2027-01-03": [trip, conference],
      "2027-01-04": [trip, conference, deadline],
      "2027-01-05": [conference],
      "2027-01-06": [],
    });
  });

  it("lists entries in the order the calendars were given", () => {
    expect(createCalendar([work, trips]).on("2027-01-04")).toStrictEqual([
      conference,
      deadline,
      trip,
    ]);
  });

  it("keeps the same event from two calendars, told apart by calendar", () => {
    const mine = fromRules("mine", [{ id: "christmas", title: "Christmas", on: "12-25" }]);
    const theirs = fromRules("theirs", [{ id: "christmas", title: "Christmas", on: "12-25" }]);

    expect(createCalendar([mine, theirs]).on("2026-12-25")).toStrictEqual([
      entry("mine", "christmas", "Christmas", "2026-12-25"),
      entry("theirs", "christmas", "Christmas", "2026-12-25"),
    ]);
  });

  it("keeps entries of two calendars sharing an id", () => {
    const one = fromRules("same", [{ id: "a", title: "A", on: "06-01" }]);
    const two = fromRules("same", [{ id: "b", title: "B", on: "06-01" }]);

    expect(createCalendar([one, two]).on("2026-06-01")).toStrictEqual([
      entry("same", "a", "A", "2026-06-01"),
      entry("same", "b", "B", "2026-06-01"),
    ]);
  });

  it("returns entries of one calendar when the other has nothing", () => {
    expect(createCalendar([trips, work]).on("2027-01-02")).toStrictEqual([trip]);
    expect(createCalendar([trips, work]).on("2027-01-05")).toStrictEqual([conference]);
  });

  it("puts an event of one calendar on the first and last day of an interval in the other", () => {
    const edges = fromRules("edges", [
      { id: "kick-off", title: "Kick-off", on: "01-01" },
      { id: "wrap-up", title: "Wrap-up", on: "01-04" },
    ]);
    const calendar = createCalendar([trips, edges]);

    expect(calendar.on("2027-01-01")).toStrictEqual([
      trip,
      entry("edges", "kick-off", "Kick-off", "2027-01-01"),
    ]);
    expect(calendar.on("2027-01-04")).toStrictEqual([
      trip,
      entry("edges", "wrap-up", "Wrap-up", "2027-01-04"),
    ]);
  });
});
