/**
 * Podpis żądań REST API według opisu z https://silkcrm.net/api („Podpis żądań”).
 * Sekret podpisu nigdy nie trafia do żądania: wysyłany jest tylko wynik.
 */
import { createHash, createHmac, randomBytes } from "node:crypto";

export type SignInput = {
  secret: string;
  timestamp: string;
  nonce: string;
  method: string;
  /** Pełna ścieżka z prefiksem `/api/rest/v1` i parametrami, dokładnie jak w żądaniu. */
  path: string;
  /** Te same bajty, które wychodzą w żądaniu. Pusty napis, gdy treści brak. */
  body: string;
};

/** Sześć wierszy rozdzielonych `\n`, bez znaku nowej linii na końcu. */
export function signaturePayload(input: Omit<SignInput, "secret">): string {
  const bodyHash = createHash("sha256").update(input.body, "utf8").digest("hex");
  return ["v1", input.timestamp, input.nonce, input.method.toUpperCase(), input.path, bodyHash].join("\n");
}

export function signRequest(input: SignInput): string {
  return `v1=${createHmac("sha256", input.secret).update(signaturePayload(input), "utf8").digest("hex")}`;
}

/** Nowy przy każdym wysłaniu, także przy ponowieniu. */
export function newNonce(): string {
  return randomBytes(16).toString("hex");
}

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_\-:.]{1,255}$/;

export function isIdempotencyKey(value: unknown): value is string {
  return typeof value === "string" && IDEMPOTENCY_KEY.test(value);
}

/**
 * Składa klucz idempotencji z części opisujących jedną czynność, np. numer zamówienia i pozycja.
 * Te same części dają zawsze ten sam klucz. Gdy trzeba zamienić niedozwolony znak albo skrócić
 * napis, na końcu dochodzi skrót całości, żeby `#1043` i `-1043` nie dały tego samego klucza.
 */
export function idempotencyKeyFrom(...parts: Array<string | number>): string {
  const source = parts.map(String).join(":");
  const safe = source.replace(/[^A-Za-z0-9_\-:.]/gu, "-");
  if (safe === source && isIdempotencyKey(safe)) return safe;
  return `${safe.slice(0, 200)}.${createHash("sha256").update(source, "utf8").digest("hex").slice(0, 16)}`;
}
