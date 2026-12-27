/**
 * Generuje z `spec/openapi.json` metody i typy klientów (TypeScript, PHP, Python).
 * `--check` niczego nie zapisuje i kończy się błędem, gdy pliki nie zgadzają się ze specyfikacją.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { listOperations, loadSpec, type Operation, type Schema } from "./spec.ts";

const HEADER = "WYGENEROWANE przez tools/generate.ts ze spec/openapi.json. Nie edytuj ręcznie.";
const spec = loadSpec();
const operations = listOperations(spec);

/** Opis trafia do komentarza albo docstringu: bez znaków, które mogłyby go zamknąć. */
const oneLine = (text: string) => text.replace(/[\s\p{Cc}]+/gu, " ").replaceAll("\\", "/").replaceAll('"', "'").replaceAll("*/", "* /").trim();
const camel = (name: string) => name.replace(/_([a-z])/g, (_all, letter: string) => letter.toUpperCase());
const snake = (name: string) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

function tsType(schema: Schema, indent = ""): string {
  if (schema.$ref) return schema.$ref.split("/").at(-1) ?? "unknown";
  if (schema.const !== undefined) return JSON.stringify(schema.const);
  if (schema.enum) return schema.enum.map((value) => JSON.stringify(value)).join(" | ");
  const variants = schema.anyOf ?? schema.oneOf;
  if (variants) return variants.map((item) => tsType(item, indent)).join(" | ");
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  return types.map((type) => {
    if (type === "integer" || type === "number") return "number";
    if (type === "array") return `Array<${tsType(schema.items ?? {}, indent)}>`;
    if (type !== "object") return type;
    if (!schema.properties) return "Record<string, unknown>";
    const next = `${indent}  `;
    const required = new Set(schema.required ?? []);
    const fields = Object.entries(schema.properties).map(([name, property]) => {
      const note = property.description ? `${next}/** ${oneLine(property.description)} */\n` : "";
      return `${note}${next}${name}${required.has(name) ? "" : "?"}: ${tsType(property, next)};`;
    });
    return `{\n${fields.join("\n")}\n${indent}}`;
  }).join(" | ") || "unknown";
}

function generateTsTypes(): string {
  const types = Object.entries(spec.components.schemas).map(
    ([name, schema]) => `/** ${oneLine(schema.description ?? name)} */\nexport type ${name === "Error" ? "ErrorBody" : name} = ${tsType(schema)};`,
  );
  return `// ${HEADER}\n\n${types.join("\n\n")}\n`;
}

function summary(op: Operation): string {
  return `${oneLine(op.summary)}. ${op.method} ${op.path}, zakres \`${op.scope}\`.${op.responseSchema === null ? " Wynik to bajty pliku PDF." : ""}`;
}

function generateTsOperations(): string {
  const names = new Set(operations.flatMap((op) => [op.responseSchema, op.requestSchema].filter((name) => name !== null)));
  const methods = operations.map((op) => {
    const params = op.pathParams.map((name) => `${camel(name)}: string`);
    const pairs = op.pathParams.map((name) => (camel(name) === name ? name : `${name}: ${camel(name)}`)).join(", ");
    const call = [`path: {${pairs ? ` ${pairs} ` : ""}}`];
    if (op.write) {
      if (op.requestSchema) {
        params.push(`body: ${op.requestSchema}`);
        call.push("body");
      }
      params.push("options: WriteOptions");
      call.push("idempotencyKey: options?.idempotencyKey");
    } else if (op.queryParams.length) {
      const optional = op.queryParams.every((item) => !item.required);
      params.push(`query: { ${op.queryParams.map((item) => `${item.name}${item.required ? "" : "?"}: ${tsType(item.schema)}`).join("; ")} }${optional ? " = {}" : ""}`);
      call.push("query");
    }
    const type = op.responseSchema ?? "Uint8Array";
    return `  /** ${summary(op)} */\n  ${op.id}(${params.join(", ")}): Promise<SilkResult<${type}>> {\n    return this.call<${type}>("${op.id}", { ${call.join(", ")} });\n  }`;
  });
  const table = operations.map((op) =>
    `  ${op.id}: { method: "${op.method}", path: "${op.path}", write: ${op.write}, binary: ${op.responseSchema === null}, query: ${JSON.stringify(op.queryParams.map((item) => item.name))} },`);
  return `// ${HEADER}
import type { ${[...names].sort().join(", ")} } from "./types.ts";

/** \`binary\`: odpowiedzią jest plik PDF, więc \`data\` to bajty. */
export type OperationDefinition = { method: string; path: string; write: boolean; binary: boolean; query: readonly string[] };

/** Jedyne operacje, które klient umie wysłać. */
export const OPERATIONS = {
${table.join("\n")}
} as const satisfies Record<string, OperationDefinition>;

export type OperationId = keyof typeof OPERATIONS;

export type SilkResult<T> = {
  status: number;
  data: T;
  /** \`true\` = próba: Silk niczego nie zapisał. */
  dryRun: boolean;
  /** \`true\` = powtórka wcześniejszej odpowiedzi dla tego samego klucza idempotencji. */
  replayed: boolean;
  keyExpiresAt: string | null;
};

export type WriteOptions = {
  /** Stały dla jednej czynności biznesowej, np. \`idempotencyKeyFrom("order", 1043, "voucher")\`. */
  idempotencyKey: string;
};

export type CallInput = {
  path: Record<string, string>;
  body?: unknown;
  query?: Record<string, unknown>;
  idempotencyKey?: string;
};

export abstract class SilkOperations {
  protected abstract call<T>(operation: OperationId, input: CallInput): Promise<SilkResult<T>>;

${methods.join("\n\n")}
}
`;
}

const phpArray = (items: string[]) => `[${items.map((item) => `'${item}'`).join(", ")}]`;

function generatePhp(): string {
  const table = operations.map((op) =>
    `        '${op.id}' => ['method' => '${op.method}', 'path' => '${op.path}', 'write' => ${op.write}, 'binary' => ${op.responseSchema === null}, 'query' => ${phpArray(op.queryParams.map((item) => item.name))}],`);
  const methods = operations.map((op) => {
    const params = op.pathParams.map((name) => `string $${camel(name)}`);
    const path = `[${op.pathParams.map((name) => `'${name}' => $${camel(name)}`).join(", ")}]`;
    const call = [`'${op.id}'`, path];
    if (op.write) {
      if (op.requestSchema) params.push("array $body");
      params.push("string $idempotencyKey");
      call.push(op.requestSchema ? "$body" : "null", "[]", "$idempotencyKey");
    } else if (op.queryParams.length) {
      params.push("array $query = []");
      call.push("null", "$query");
    }
    return `    /** ${summary(op)} */\n    public function ${op.id}(${params.join(", ")}): SilkResult\n    {\n        return $this->call(${call.join(", ")});\n    }`;
  });
  return `<?php
// ${HEADER}
declare(strict_types=1);

namespace SilkCRM;

trait Operations
{
    /** Jedyne operacje, które klient umie wysłać. */
    private static array $operations = [
${table.join("\n")}
    ];

    abstract protected function call(string $operation, array $path, ?array $body = null, array $query = [], ?string $idempotencyKey = null): SilkResult;

${methods.join("\n\n")}
}
`;
}

function generatePython(): string {
  const table = operations.map((op) =>
    `    "${op.id}": {"method": "${op.method}", "path": "${op.path}", "write": ${op.write ? "True" : "False"}, "binary": ${op.responseSchema === null ? "True" : "False"}, "query": (${op.queryParams.map((item) => `"${item.name}",`).join(" ")})},`);
  const methods = operations.map((op) => {
    const params = ["self", ...op.pathParams.map((name) => `${name}: str`)];
    const path = `{${op.pathParams.map((name) => `"${name}": ${name}`).join(", ")}}`;
    const call = [`"${op.id}"`, path];
    if (op.write) {
      if (op.requestSchema) {
        params.push("body: dict");
        call.push("body=body");
      }
      params.push("*", "idempotency_key: str");
      call.push("idempotency_key=idempotency_key");
    } else if (op.queryParams.length) {
      params.push("**query: Any");
      call.push("query=query");
    }
    return `    def ${snake(op.id)}(${params.join(", ")}) -> "SilkResult":\n        """${summary(op)}"""\n        return self._call(${call.join(", ")})`;
  });
  return `# ${HEADER}
from __future__ import annotations

from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from .client import SilkResult

# Jedyne operacje, które klient umie wysłać.
OPERATIONS: dict = {
${table.join("\n")}
}


class Operations:
    def _call(self, operation: str, path: dict, body: dict | None = None, query: dict | None = None,
              idempotency_key: str | None = None) -> "SilkResult":
        raise NotImplementedError

${methods.join("\n\n")}
`;
}

const outputs: Array<[string, string]> = [
  ["clients/typescript/types.ts", generateTsTypes()],
  ["clients/typescript/operations.ts", generateTsOperations()],
  ["clients/php/Operations.php", generatePhp()],
  ["clients/python/silkcrm/operations.py", generatePython()],
];

const check = process.argv.includes("--check");
let stale = 0;
for (const [file, content] of outputs) {
  const url = new URL(`../${file}`, import.meta.url);
  if (!check) writeFileSync(url, content);
  else if (readFileSync(url, "utf8") !== content) {
    stale += 1;
    console.error(`Nieaktualny: ${file}. Uruchom: npm run generate`);
  }
}
if (stale) process.exit(1);
console.log(check ? "Klienci zgodni ze specyfikacją." : `Zapisano ${outputs.length} pliki, operacji: ${operations.length}.`);
