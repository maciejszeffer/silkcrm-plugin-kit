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
  responses: Record<string, { content?: { "application/json"?: Media } }>;
  "x-required-scope"?: string;
};
export type OpenApi = {
  info: { version: string };
  servers: Array<{ url: string }>;
  paths: Record<string, Record<string, RawOperation>>;
  components: { schemas: Record<string, Schema>; parameters: Record<string, Parameter> };
};

export type Operation = {
  id: string;
  method: string;
  /** Ścieżka bez prefiksu, np. `/vouchers/{id}`. */
  path: string;
  summary: string;
  scope: string;
  write: boolean;
  pathParams: string[];
  queryParams: Array<{ name: string; schema: Schema }>;
  requestSchema: string | null;
  responseSchema: string;
  raw: RawOperation;
};

export const SPEC_URL = new URL("../spec/openapi.json", import.meta.url);

export function loadSpec(source: string = readFileSync(SPEC_URL, "utf8")): OpenApi {
  return JSON.parse(source) as OpenApi;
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
      if (!/^[a-z][A-Za-z0-9]*$/.test(raw.operationId)) throw new Error(`Zły operationId: ${raw.operationId}`);
      operations.push({
        id: raw.operationId,
        method: method.toUpperCase(),
        path,
        summary: raw.summary,
        scope: raw["x-required-scope"] ?? "",
        write: method !== "get",
        pathParams: [...path.matchAll(/\{([a-z_]+)\}/g)].map((match) => match[1] ?? ""),
        queryParams: parameters.filter((item) => item.in === "query").map(({ name, schema }) => ({ name, schema })),
        requestSchema: raw.requestBody ? refName(raw.requestBody.content["application/json"].schema, raw.operationId) : null,
        responseSchema: refName(success?.content?.["application/json"]?.schema, raw.operationId),
        raw,
      });
    }
  }
  return operations;
}
