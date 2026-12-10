import { type Property, parseLine } from "./lines.ts";

export interface Component {
  name: string;
  properties: Property[];
  components: Component[];
}

export function parseComponents(lines: string[]): Component[] {
  const root: Component = { name: "", properties: [], components: [] };
  const open = [root];
  for (const line of lines) {
    const property = parseLine(line);
    const current = open.at(-1)!;
    if (property.name === "BEGIN") {
      const component = { name: property.value.toUpperCase(), properties: [], components: [] };
      current.components.push(component);
      open.push(component);
    } else if (property.name === "END") {
      if (current === root || current.name !== property.value.toUpperCase()) {
        throw new TypeError(`whats-on: ICS has END:${property.value} without its BEGIN`);
      }
      open.pop();
    } else {
      current.properties.push(property);
    }
  }
  if (open.length > 1) {
    throw new TypeError(`whats-on: ICS has BEGIN:${open.at(-1)!.name} without its END`);
  }

  return root.components;
}

export function componentsNamed(components: Component[], name: string): Component[] {
  return components.flatMap((component) =>
    component.name === name ? [component] : componentsNamed(component.components, name),
  );
}

export function propertyOf(component: Component, name: string): Property | undefined {
  return component.properties.find((property) => property.name === name);
}

export function propertiesOf(component: Component, name: string): Property[] {
  return component.properties.filter((property) => property.name === name);
}
