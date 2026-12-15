/** Walidator JSON Schema w zakresie, którego używa `spec/openapi.json`. Nieznane słowo kluczowe = błąd, nie cisza. */
import type { OpenApi, Schema } from "../tools/spec.ts";

const KNOWN = new Set([
  "$ref", "description", "type", "properties", "required", "additionalProperties", "items", "enum", "const", "anyOf", "oneOf",
  "pattern", "format", "minLength", "maxLength", "minItems", "maxItems", "minimum", "maximum", "exclusiveMinimum",
  "propertyNames", "default", "x-error-codes",
]);

function typeMatches(type: string, value: unknown): boolean {
  if (type === "null") return value === null;
  if (type === "array") return Array.isArray(value);
  if (type === "object") return typeof value === "object" && value !== null && !Array.isArray(value);
  if (type === "integer") return Number.isInteger(value);
  return typeof value === type;
}

/** Zwraca listę problemów ze ścieżką pola. Pusta = treść poprawna. */
export function validate(spec: OpenApi, schema: Schema, value: unknown, at = ""): string[] {
  for (const keyword of Object.keys(schema)) {
    if (!KNOWN.has(keyword)) throw new Error(`Symulator nie zna słowa kluczowego schematu: ${keyword}`);
  }
  const where = at || "treść";
  if (schema.$ref) {
    const target = spec.components.schemas[schema.$ref.split("/").at(-1) ?? ""];
    if (!target) throw new Error(`Brak schematu ${schema.$ref}`);
    return validate(spec, target, value, at);
  }
  const variants = schema.anyOf ?? schema.oneOf;
  if (variants) {
    const results = variants.map((item) => validate(spec, item, value, at));
    const matching = results.filter((problems) => problems.length === 0).length;
    if (schema.oneOf ? matching === 1 : matching > 0) return [];
    return results.at(0) ?? [`${where}: nie pasuje do żadnego wariantu`];
  }
  if (schema.const !== undefined && value !== schema.const) return [`${where}: dozwolone tylko ${JSON.stringify(schema.const)}`];
  if (schema.enum && !schema.enum.includes(value)) return [`${where}: dozwolone ${schema.enum.join(", ")}`];
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  if (types.length && !types.some((type) => typeMatches(type, value))) return [`${where}: oczekiwany typ ${types.join(" lub ")}`];

  const problems: string[] = [];
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) problems.push(`${where}: za krótkie (min. ${schema.minLength})`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) problems.push(`${where}: za długie (maks. ${schema.maxLength})`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) problems.push(`${where}: zły format`);
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) problems.push(`${where}: najmniej ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) problems.push(`${where}: najwięcej ${schema.maximum}`);
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) problems.push(`${where}: więcej niż ${schema.exclusiveMinimum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) problems.push(`${where}: najmniej ${schema.minItems} pozycji`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) problems.push(`${where}: najwięcej ${schema.maxItems} pozycji`);
    if (schema.items) value.forEach((item, index) => problems.push(...validate(spec, schema.items as Schema, item, `${at}[${index}]`)));
  }
  if (schema.properties && typeof value === "object" && value !== null && !Array.isArray(value)) {
    const object = value as Record<string, unknown>;
    const prefix = at ? `${at}.` : "";
    for (const name of schema.required ?? []) if (!(name in object)) problems.push(`${prefix}${name}: pole wymagane`);
    for (const [name, item] of Object.entries(object)) {
      const property = Object.hasOwn(schema.properties, name) ? schema.properties[name] : undefined;
      if (property) problems.push(...validate(spec, property, item, `${prefix}${name}`));
      else if (schema.additionalProperties === false) problems.push(`${prefix}${name}: nieznane pole`);
    }
  }
  return problems;
}
