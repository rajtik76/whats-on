export interface Property {
  name: string;
  params: Record<string, string>;
  value: string;
}

export function unfold(text: string): string[] {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n|\r/g, "\n")
    .replace(/\n[ \t]/g, "")
    .split("\n")
    .filter((line) => line.trim() !== "");
}

// The value starts at the first colon outside a quoted parameter value.
function valueStart(line: string): number {
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '"') {
      quoted = !quoted;
    } else if (line[index] === ":" && !quoted) {
      return index;
    }
  }

  return -1;
}

export function parseLine(line: string): Property {
  const colon = valueStart(line);
  if (colon < 0) {
    throw new TypeError(`whats-on: ICS line has no value: "${line}"`);
  }
  const [name, ...params] = line.slice(0, colon).split(";");

  return {
    name: name!.toUpperCase(),
    params: Object.fromEntries(
      params.map((param) => {
        const equals = param.indexOf("=");

        return [param.slice(0, equals).toUpperCase(), param.slice(equals + 1).replace(/"/g, "")];
      }),
    ),
    value: line.slice(colon + 1),
  };
}

export function unescapeText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_, char: string) =>
    char.toLowerCase() === "n" ? "\n" : char,
  );
}

export function splitText(value: string): string[] {
  return value
    .split(/(?<!\\),/)
    .map(unescapeText)
    .filter((item) => item !== "");
}
