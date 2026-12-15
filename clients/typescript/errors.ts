/** Błąd po stronie wtyczki: zła konfiguracja albo wywołanie, które nie powinno wyjść w sieć. */
export class SilkClientError extends Error {
  readonly code: string;
  constructor(code: string, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "SilkClientError";
    this.code = code;
  }
}

/** Odmowa z API. Rozgałęziaj kod po `code` (lista w `spec/openapi.json`, schemat `Error`), nie po `message`. */
export class SilkApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown>;
  /** Podaj go w zgłoszeniu do Silka. */
  readonly requestId: string | null;
  constructor(input: { status: number; code: string; message: string; details?: Record<string, unknown>; requestId?: string | null }) {
    super(`${input.code} (HTTP ${input.status}): ${input.message}`);
    this.name = "SilkApiError";
    this.status = input.status;
    this.code = input.code;
    this.details = input.details ?? {};
    this.requestId = input.requestId ?? null;
  }
}

/** Dostawa webhooka, której nie wolno obsłużyć. Odpowiedz 401 i nie czytaj treści. */
export class SilkWebhookError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "SilkWebhookError";
    this.code = code;
  }
}
