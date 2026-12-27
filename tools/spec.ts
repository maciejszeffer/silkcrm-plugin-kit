/** Odczyt specyfikacji API: jedno miejsce, z którego korzystają generator, symulator i `check`. */
import { readFileSync } from "node:fs";

export type Schema = {
  $ref?: string;
  description?: string;
  type?: string | string[];
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean | Schema;
  items?: Schema;
  enum?: unknown[];
  const?: unknown;
  anyOf?: Schema[];
  oneOf?: Schema[];
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  "x-error-codes"?: Array<{ code: string; status: number; message: string }>;
};

type Parameter = { $ref?: string; name: string; in: string; required?: boolean; schema: Schema };
type Media = { schema: Schema; examples?: Record<string, { summary?: string; value: unknown }> };
export type RawOperation = {
  operationId: string;
  summary: string;
  parameters?: Parameter[];
  requestBody?: { content: { "application/json": Media } };
  responses: Record<string, { content?: { "application/json"?: Media; "application/pdf"?: { schema: Schema } } }>;
  "x-required-scope"?: string;
  /** Zakresy, które także otwierają operację, np. lista salonów dla klucza rezerwacji. */
  "x-also-allowed-scopes"?: string[];
};
export type OpenApi = {
  info: { version: string };
  servers: Array<{ url: string }>;
  paths: Record<string, Record<string, RawOperation>>;
  components: { schemas: Record<string, Schema>; parameters: Record<string, Parameter> };
  /** Zdarzenia webhooków; starsze wydania specyfikacji ich nie opisują. */
  webhooks?: Record<string, { post: { requestBody: { content: { "application/json": { schema: Schema } } } } }>;
};

export type Operation = {
  id: string;
  method: string;
  /** Ścieżka bez prefiksu, np. `/vouchers/{id}`. */
  path: string;
  summary: string;
  scope: string;
  alsoAllowedScopes: string[];
  write: boolean;
  pathParams: string[];
  queryParams: Array<{ name: string; required: boolean; schema: Schema }>;
  requestSchema: string | null;
  /** `null` = odpowiedzią jest plik PDF, nie JSON. */
  responseSchema: string | null;
  raw: RawOperation;
};

export const SPEC_URL = new URL("../spec/openapi.json", import.meta.url);

export function loadSpec(source: string = readFileSync(SPEC_URL, "utf8")): OpenApi {
  const spec = JSON.parse(source) as OpenApi;
  assertSafeNames(spec);
  return spec;
}

/**
 * Nazwy ze specyfikacji trafiają do generowanego kodu klientów, a plik przychodzi z sieci.
 * Wszystko poza prostym identyfikatorem zatrzymuje generator, zamiast stać się kodem.
 */
function assertSafeNames(spec: OpenApi): void {
  const need = (pattern: RegExp, value: unknown, what: string) => {
    if (typeof value !== "string" || !pattern.test(value)) throw new Error(`Specyfikacja: niedozwolona wartość (${what}): ${JSON.stringify(value)?.slice(0, 80)}`);
  };
  const walk = (schema: Schema | undefined): void => {
    if (!schema) return;
    if (schema.$ref) need(/^#\/components\/schemas\/[A-Z][A-Za-z0-9]*$/, schema.$ref, "$ref");
    for (const type of [schema.type ?? []].flat()) need(/^(string|number|integer|boolean|object|array|null)$/, type, "typ");
    for (const [name, property] of Object.entries(schema.properties ?? {})) {
      need(/^[a-z_][a-z0-9_]*$/, name, "pole");
      walk(property);
    }
    for (const item of [schema.items, ...(schema.anyOf ?? []), ...(schema.oneOf ?? [])]) walk(item);
  };
  const checkParameter = (parameter: Parameter): void => {
    need(/^(path|query|header)$/, parameter.in, "miejsce parametru");
    need(parameter.in === "header" ? /^[A-Za-z][A-Za-z0-9-]*$/ : /^[a-z_][a-z0-9_]*$/, parameter.name, "parametr");
    walk(parameter.schema);
  };
  // Wspólne parametry generator bierze przez $ref, więc podlegają tej samej kontroli.
  for (const parameter of Object.values(spec.components.parameters)) checkParameter(parameter);
  for (const [name, schema] of Object.entries(spec.components.schemas)) {
    need(/^[A-Z][A-Za-z0-9]*$/, name, "schemat");
    walk(schema);
  }
  for (const [path, methods] of Object.entries(spec.paths)) {
    need(/^(\/([a-z0-9-]+|\{[a-z_]+\}))+$/, path, "ścieżka");
    for (const [method, operation] of Object.entries(methods)) {
      need(/^(get|post|put|patch|delete)$/, method, "metoda");
      need(/^[a-z][A-Za-z0-9]*$/, operation.operationId, "operationId");
      need(/^[a-z]+:[a-z*]+$/, operation["x-required-scope"], "zakres");
      for (const parameter of operation.parameters ?? []) {
        if (parameter.$ref) need(/^#\/components\/parameters\/[A-Z][A-Za-z0-9]*$/, parameter.$ref, "$ref parametru");
        else checkParameter(parameter);
      }
    }
  }
}

/**
 * Czym `spec/webhook-events.json` różni się od zdarzeń ze specyfikacji. Plik prowadzimy ręcznie
 * (opisy, próbki, jednostki kwot), więc nowe zdarzenie albo pole trzeba do niego dopisać.
 */
export function webhookDifferences(spec: OpenApi, events: Array<{ type: string; fields: string[] }>): string[] {
  if (!spec.webhooks) return [];
  const differences: string[] = [];
  const known = new Map(events.map((event) => [event.type, event.fields]));
  for (const [type, { post }] of Object.entries(spec.webhooks)) {
    const fields = known.get(type);
    if (!fields) { differences.push(`${type}: brak zdarzenia w webhook-events.json`); continue; }
    known.delete(type);
    const published = Object.keys(post.requestBody.content["application/json"].schema.properties?.data?.properties ?? {});
    for (const field of published) if (!fields.includes(field)) differences.push(`${type}.${field}: brak pola w webhook-events.json`);
    for (const field of fields) if (!published.includes(field)) differences.push(`${type}.${field}: pola nie ma w specyfikacji`);
  }
  for (const type of known.keys()) differences.push(`${type}: zdarzenia nie ma w specyfikacji`);
  return differences;
}

function refName(schema: Schema | undefined, where: string): string {
  const name = schema?.$ref?.split("/").at(-1);
  if (!name) throw new Error(`${where}: oczekiwany schemat z components.schemas`);
  return name;
}

export function listOperations(spec: OpenApi): Operation[] {
  const operations: Operation[] = [];
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const [method, raw] of Object.entries(methods)) {
      const parameters = (raw.parameters ?? []).map((item) =>
        item.$ref ? spec.components.parameters[item.$ref.split("/").at(-1) ?? ""] : item,
      ).filter((item): item is Parameter => item !== undefined);
      const success = Object.entries(raw.responses).find(([status]) => status.startsWith("2"))?.[1];
      operations.push({
        id: raw.operationId,
        method: method.toUpperCase(),
        path,
        summary: raw.summary,
        scope: raw["x-required-scope"] ?? "",
        alsoAllowedScopes: raw["x-also-allowed-scopes"] ?? [],
        write: method !== "get",
        pathParams: [...path.matchAll(/\{([a-z_]+)\}/g)].map((match) => match[1] ?? ""),
        queryParams: parameters.filter((item) => item.in === "query").map(({ name, required, schema }) => ({ name, required: required === true, schema })),
        requestSchema: raw.requestBody ? refName(raw.requestBody.content["application/json"].schema, raw.operationId) : null,
        responseSchema: success?.content?.["application/pdf"] ? null : refName(success?.content?.["application/json"]?.schema, raw.operationId),
        raw,
      });
    }
  }
  return operations;
}
