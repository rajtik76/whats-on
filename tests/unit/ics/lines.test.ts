import { expect, it } from "vite-plus/test";
import { parseComponents } from "../../../src/ics/components.ts";
import { parseLine, splitText, unescapeText, unfold } from "../../../src/ics/lines.ts";

it("unfolds lines continued by a space or a tab, whatever the line ends", () => {
  expect(unfold("A:one\r\n two\r\nB:x\n\tyz\rC:end\r\n\r\n")).toStrictEqual([
    "A:onetwo",
    "B:xyz",
    "C:end",
  ]);
});

it("splits names, parameters and values, with colons inside quotes", () => {
  expect(
    parseLine('dtstart;tzid="Europe/Prague";x-alt="http://a:b":20260101T100000'),
  ).toStrictEqual({
    name: "DTSTART",
    params: { TZID: "Europe/Prague", "X-ALT": "http://a:b" },
    value: "20260101T100000",
  });
  expect(parseLine("URL:https://example.com/a:b").value).toBe("https://example.com/a:b");
  expect(() => parseLine("SUMMARY without a value")).toThrow(
    'ICS line has no value: "SUMMARY without a value"',
  );
});

it("unescapes text and splits lists on unescaped commas", () => {
  expect(unescapeText("a\\, b\\; c\\\\d\\ne\\Nf")).toBe("a, b; c\\d\ne\nf");
  expect(splitText("Kids,Sport\\, swimming,,")).toStrictEqual(["Kids", "Sport, swimming"]);
});

it("nests components and refuses unbalanced ones", () => {
  const [calendar] = parseComponents(
    unfold(
      "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:1\nBEGIN:VALARM\nACTION:DISPLAY\nEND:VALARM\nEND:VEVENT\nEND:VCALENDAR",
    ),
  );

  expect(calendar!.components[0]!.name).toBe("VEVENT");
  expect(calendar!.components[0]!.components[0]!.properties[0]!.name).toBe("ACTION");
  expect(() => parseComponents(["END:VEVENT"])).toThrow("END:VEVENT without its BEGIN");
  expect(() => parseComponents(["BEGIN:VEVENT", "END:VTODO"])).toThrow(
    "END:VTODO without its BEGIN",
  );
  expect(() => parseComponents(["BEGIN:VCALENDAR", "BEGIN:VEVENT"])).toThrow(
    "BEGIN:VEVENT without its END",
  );
});
