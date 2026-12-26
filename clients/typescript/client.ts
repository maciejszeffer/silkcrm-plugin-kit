/**
 * Klient REST API SilkCRM. Zero zależności, wyłącznie serwer (Node ≥ 22.18).
 *
 * Zabezpieczenia wbudowane w klienta chronią przed pomyłką, nie zastępują kontroli po stronie Silka:
 *  - zapisy są próbą (`Silk-Dry-Run: 1`), dopóki nie ustawisz `live: true`;
 *  - klucz salonu trafia wyłącznie na https://app.silkcrm.net, a klucz symulatora wyłącznie na localhost;
 *  - da się wysłać tylko operacje ze specyfikacji;
 *  - zapis bez klucza idempotencji nie wychodzi w sieć.
 */
import { SilkApiError, SilkClientError } from "./errors.ts";
import { OPERATIONS, SilkOperations, type CallInput, type OperationId, type SilkResult } from "./operations.ts";
import { isIdempotencyKey, newNonce, signRequest } from "./signing.ts";

const PRODUCTION_ORIGIN = "https://app.silkcrm.net";
const API_PREFIX = "/api/rest/v1";
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const SIMULATOR_KEY_PREFIX = "silk_sim_";
const RETRYABLE_CODES = new Set(["rate_limited", "signature_unavailable", "service_unavailable", "idempotency_in_progress"]);

export type SilkClientOptions = {
  /** Klucz API salonu (`silk_live_…`) albo symulatora (`silk_sim_…`). Z env, nigdy z kodu. */
  apiKey: string;
  /** Sekret podpisu pokazany raz, obok klucza. */
  signingSecret: string;
  /** Domyślnie produkcja. Poza nią dozwolony jest wyłącznie localhost. */
  baseUrl?: string;
  /** `false` (domyślnie) = każdy zapis jest próbą bez skutków. */
  live?: boolean;
  /** Domyślnie 30 s: pobranie faktury PDF trwa do 20 s. */
  timeoutMs?: number;
  /** Łączna liczba wysłań jednego wywołania. */
  maxAttempts?: number;
  /** Dłuższego `Retry-After` klient nie czeka, tylko oddaje błąd. */
  maxRetryDelayMs?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
};

export class SilkClient extends SilkOperations {
  readonly live: boolean;
  readonly origin: string;
  readonly #apiKey: string;
  readonly #signingSecret: string;
  readonly #timeoutMs: number;
  readonly #maxAttempts: number;
  readonly #maxRetryDelayMs: number;
  readonly #fetch: typeof fetch;
  readonly #sleep: (ms: number) => Promise<void>;

  constructor(options: SilkClientOptions) {
    super();
    if ("document" in globalThis) {
      throw new SilkClientError("config_browser", "Klient działa tylko na serwerze: klucz w przeglądarce widzi każdy odwiedzający.");
    }
    const { apiKey, signingSecret } = options;
    if (!apiKey || !signingSecret) {
      throw new SilkClientError("config_missing_credentials", "Ustaw SILK_API_KEY i SILK_SIGNING_SECRET w zmiennych środowiskowych.");
    }
    this.origin = checkedOrigin(options.baseUrl ?? PRODUCTION_ORIGIN, apiKey);
    this.live = options.live === true;
    this.#apiKey = apiKey;
    this.#signingSecret = signingSecret;
    this.#timeoutMs = options.timeoutMs ?? 30_000;
    this.#maxAttempts = Math.max(1, options.maxAttempts ?? 4);
    this.#maxRetryDelayMs = options.maxRetryDelayMs ?? 60_000;
    this.#fetch = options.fetch ?? fetch;
    this.#sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  /** `SILK_API_KEY`, `SILK_SIGNING_SECRET`, opcjonalnie `SILK_API_URL` i `SILK_LIVE=1`. */
  static fromEnv(env: Record<string, string | undefined> = process.env, overrides: Partial<SilkClientOptions> = {}): SilkClient {
    return new SilkClient({
      apiKey: env.SILK_API_KEY ?? "",
      signingSecret: env.SILK_SIGNING_SECRET ?? "",
      ...(env.SILK_API_URL ? { baseUrl: env.SILK_API_URL } : {}),
      live: env.SILK_LIVE === "1",
      ...overrides,
    });
  }

  protected async call<T>(operation: OperationId, input: CallInput): Promise<SilkResult<T>> {
    const definition = OPERATIONS[operation];
    const path = buildPath(definition.path, definition.query, input);
    // Jedna serializacja: podpisujemy dokładnie te bajty, które wychodzą.
    const body = input.body === undefined ? "" : JSON.stringify(input.body);
    const headers: Record<string, string> = { accept: definition.binary ? "application/pdf, application/json" : "application/json", authorization: `Bearer ${this.#apiKey}` };
    if (definition.write) {
      if (!isIdempotencyKey(input.idempotencyKey)) {
        throw new SilkClientError("idempotency_key_invalid", "Zapis wymaga klucza idempotencji: 1-255 znaków A-Z a-z 0-9 _ - : . (patrz idempotencyKeyFrom).");
      }
      headers["content-type"] = "application/json";
      headers["idempotency-key"] = input.idempotencyKey;
      if (!this.live) headers["silk-dry-run"] = "1";
    }

    for (let attempt = 1; ; attempt += 1) {
      const last = attempt >= this.#maxAttempts;
      let response: Response;
      let bytes: Uint8Array;
      try {
        ({ response, bytes } = await this.#send(definition.method, path, headers, body));
      } catch (error) {
        if (error instanceof SilkClientError) throw error;
        // Bez treści wyjątku: biblioteki sieciowe potrafią dołączyć do niej nagłówki.
        if (last) throw new SilkClientError("network_error", `Brak odpowiedzi z ${this.origin} (${error instanceof Error ? error.name : "błąd"}). Zapis mógł dotrzeć: ponów z tym samym kluczem idempotencji.`);
        await this.#sleep(backoff(attempt));
        continue;
      }
      if (response.ok) {
        // Nagłówek próby nie wchodzi do podpisu, więc pośrednik może go zgubić. Nie udajemy wtedy, że wszystko gra.
        if (definition.write && !this.live && response.headers.get("silk-dry-run") !== "1") {
          throw new SilkClientError("dry_run_not_honored", "Żądanie wyszło jako próba, ale odpowiedź tego nie potwierdza. Zapis mógł powstać naprawdę: sprawdź go w Silku i poszukaj pośrednika, który zmienia nagłówki.");
        }
        return definition.binary ? toFile<T>(response, bytes) : toResult<T>(response, bytes, definition.write);
      }
      const error = toApiError(response, bytes);
      const delay = retryAfterMs(response) ?? backoff(attempt);
      if (last || !RETRYABLE_CODES.has(error.code) || delay > this.#maxRetryDelayMs) throw error;
      await this.#sleep(delay);
    }
  }

  async #send(method: string, path: string, base: Record<string, string>, body: string): Promise<{ response: Response; bytes: Uint8Array }> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = newNonce();
    const response = await this.#fetch(`${this.origin}${path}`, {
      method,
      headers: {
        ...base,
        "silk-timestamp": timestamp,
        "silk-nonce": nonce,
        "silk-signature": signRequest({ secret: this.#signingSecret, timestamp, nonce, method, path, body }),
      },
      redirect: "manual",
      signal: AbortSignal.timeout(this.#timeoutMs),
      ...(body ? { body } : {}),
    });
    if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
      throw new SilkClientError("redirect_refused", "API odpowiedziało przekierowaniem. Klient nie wysyła klucza pod inny adres.");
    }
    return { response, bytes: new Uint8Array(await response.arrayBuffer()) };
  }
}

function checkedOrigin(baseUrl: string, apiKey: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new SilkClientError("config_host_not_allowed", "SILK_API_URL nie jest poprawnym adresem.");
  }
  const loopback = LOOPBACK_HOSTS.has(url.hostname) && url.protocol === "http:";
  if (url.origin !== PRODUCTION_ORIGIN && !loopback) {
    throw new SilkClientError("config_host_not_allowed", `Dozwolone adresy to ${PRODUCTION_ORIGIN} i symulator na localhost.`);
  }
  if (url.username || url.password || (url.pathname !== "/" && url.pathname !== "") || url.search) {
    throw new SilkClientError("config_host_not_allowed", "SILK_API_URL to sam adres serwera, bez ścieżki i parametrów.");
  }
  if (apiKey.startsWith(SIMULATOR_KEY_PREFIX) !== loopback) {
    throw new SilkClientError("config_key_host_mismatch", "Klucz silk_sim_ działa tylko z symulatorem, a klucz salonu tylko z produkcją.");
  }
  return url.origin;
}

function buildPath(template: string, allowedQuery: readonly string[], input: CallInput): string {
  const path = template.replace(/\{([a-z_]+)\}/g, (_all, name: string) => {
    const value = input.path[name];
    // `.` i `..` zmieniłyby trasę po normalizacji adresu.
    if (typeof value !== "string" || value.trim() === "" || value === "." || value === "..") {
      throw new SilkClientError("path_param_invalid", `Parametr ${name} musi być niepustym identyfikatorem.`);
    }
    return encodeURIComponent(value);
  });
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(input.query ?? {})) {
    if (value === undefined || value === null) continue;
    if (!allowedQuery.includes(name)) throw new SilkClientError("query_param_unknown", `Operacja nie ma parametru ${name}.`);
    query.set(name, String(value));
  }
  const suffix = query.toString();
  return `${API_PREFIX}${path}${suffix ? `?${suffix}` : ""}`;
}

function parseObject(bytes: Uint8Array): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function toResult<T>(response: Response, bytes: Uint8Array, write: boolean): SilkResult<T> {
  const data = parseObject(bytes);
  if (!data) throw new SilkClientError("response_invalid", "Odpowiedź API nie jest obiektem JSON.");
  // Pole w treści rozstrzyga: powtórka prawdziwego zapisu ma nagłówek próby, ale `dry_run: false`.
  const dryRun = typeof data.dry_run === "boolean" ? data.dry_run : write && response.headers.get("silk-dry-run") === "1";
  return {
    status: response.status,
    data: data as T,
    dryRun,
    replayed: response.headers.get("idempotent-replay") === "true",
    keyExpiresAt: response.headers.get("silk-key-expires-at"),
  };
}

function toFile<T>(response: Response, bytes: Uint8Array): SilkResult<T> {
  // Strona błędu pośrednika z kodem 200 nie może zostać zapisana jako faktura.
  if (!(response.headers.get("content-type") ?? "").toLowerCase().startsWith("application/pdf")) {
    throw new SilkClientError("response_invalid", "Odpowiedź API nie jest plikiem PDF.");
  }
  return { status: response.status, data: bytes as T, dryRun: false, replayed: false, keyExpiresAt: response.headers.get("silk-key-expires-at") };
}

function toApiError(response: Response, bytes: Uint8Array): SilkApiError {
  const error = parseObject(bytes)?.error as { code?: unknown; message?: unknown; details?: unknown; request_id?: unknown } | undefined;
  return new SilkApiError({
    status: response.status,
    code: typeof error?.code === "string" ? error.code : "unexpected_response",
    message: typeof error?.message === "string" ? error.message : "API odpowiedziało w nieznanym kształcie.",
    details: error?.details && typeof error.details === "object" ? (error.details as Record<string, unknown>) : {},
    requestId: typeof error?.request_id === "string" ? error.request_id : null,
  });
}

function retryAfterMs(response: Response): number | null {
  const value = response.headers.get("retry-after");
  return value && /^\d+$/.test(value) ? Number(value) * 1000 : null;
}

function backoff(attempt: number): number {
  return 500 * 2 ** (attempt - 1) + Math.floor(Math.random() * 250);
}
