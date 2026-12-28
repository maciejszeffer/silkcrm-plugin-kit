/**
 * Lokalny symulator API SilkCRM: `npm run simulator`.
 *
 * Sprawdza to, na czym najczęściej potyka się wtyczka: podpis, czas, nonce, zakres klucza, kształt treści,
 * idempotencję i próbę. Nie łączy się z Silkiem i słucha wyłącznie na 127.0.0.1.
 *
 * Sterowanie testem (tylko symulator, tych tras nie ma w Silku):
 *   POST /__sim/next-error {"code":"rate_limited","times":1}   następne żądania dostaną ten błąd
 *   POST /__sim/webhook {"type":"appointment.created","url":"http://127.0.0.1:3000/webhooks/silkcrm"}
 *   GET  /__sim/requests                                       odebrane żądania, bez kluczy
 */
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { isMain } from "../tools/is-main.ts";
import { listOperations, loadSpec, type Operation } from "../tools/spec.ts";
import { SimError, type Json } from "./errors.ts";
import { Salon } from "./salon.ts";
import { touchesPrices } from "./services.ts";
import { validate } from "./validate.ts";

type SimKey = { key: string; secret: string; scopes: string[]; note: string };

/** Klucze zmyślone na potrzeby symulatora. Produkcja ich nie zna. */
export const SIM_KEYS: readonly SimKey[] = [
  { key: "silk_sim_shop", secret: "silk_sim_sig_shop", scopes: ["read:*", "write:commerce"], note: "sklep: odczyt, vouchery, karnety" },
  { key: "silk_sim_booking", secret: "silk_sim_sig_booking", scopes: ["read:*", "read:appointments", "write:appointments"], note: "rezerwacje: kalendarz, wolne terminy, zapis wizyt" },
  { key: "silk_sim_readonly", secret: "silk_sim_sig_readonly", scopes: ["read:*"], note: "tylko odczyt oferty i zamówień" },
  { key: "silk_sim_manager", secret: "silk_sim_sig_manager", scopes: ["read:*", "read:services", "write:services", "write:prices", "read:schedules", "write:schedules"], note: "zarządzanie: usługi z cenami, grafiki" },
  { key: "silk_sim_editor", secret: "silk_sim_sig_editor", scopes: ["read:services", "write:services"], note: "usługi bez prawa do cen" },
  { key: "silk_sim_billing", secret: "silk_sim_sig_billing", scopes: ["read:billing"], note: "abonament, płatności i faktury" },
];
export const SIM_WEBHOOK_SECRET = "silk-sim-webhook-secret";

const PREFIX = "/api/rest/v1";
const BODY_LIMIT = 64 * 1024;
const WINDOW_SECONDS = 300;
const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

const spec = loadSpec();
const operations = listOperations(spec);
const errorCatalog = new Map((spec.components.schemas.Error?.["x-error-codes"] ?? []).map((item) => [item.code, item]));
const webhookCatalog = JSON.parse(readFileSync(new URL("../spec/webhook-events.json", import.meta.url), "utf8")) as {
  events: Array<{ type: string; sample: Json }>;
};

function matchOperation(method: string, path: string): { operation: Operation; params: Record<string, string> } | null {
  for (const operation of operations) {
    if (operation.method !== method) continue;
    const pattern = new RegExp(`^${operation.path.replace(/\{([a-z_]+)\}/g, "(?<$1>[^/]+)")}$`);
    const match = pattern.exec(path);
    if (match) return { operation, params: Object.fromEntries(Object.entries(match.groups ?? {}).map(([name, value]) => [name, decode(value)])) };
  }
  return null;
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new SimError("not_found");
  }
}

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    // Jeden bajt ponad limit wystarcza, żeby dalsza kontrola odmówiła. Reszty nie trzymamy w pamięci.
    if (size <= BODY_LIMIT + 1) chunks.push(chunk as Buffer);
    else if (size - (chunk as Buffer).length <= BODY_LIMIT) chunks.push((chunk as Buffer).subarray(0, BODY_LIMIT + 1));
  }
  return Buffer.concat(chunks);
}

const header = (request: IncomingMessage, name: string): string | undefined => {
  const value = request.headers[name];
  return typeof value === "string" ? value : undefined;
};

export type Simulator = { url: string; close: () => Promise<void> };

export async function startSimulator(port = 0): Promise<Simulator> {
  const salon = new Salon(spec, operations);
  const nonces = new Set<string>();
  const stored = new Map<string, { fingerprint: string; status: number; body: Json }>();
  const forced: string[] = [];
  const seen: Json[] = [];

  function authenticate(request: IncomingMessage, rawBody: Buffer): SimKey {
    const key = SIM_KEYS.find((item) => header(request, "authorization") === `Bearer ${item.key}`);
    if (!key) throw new SimError("unauthorized");
    const timestamp = header(request, "silk-timestamp");
    const nonce = header(request, "silk-nonce");
    const signature = header(request, "silk-signature");
    if (!timestamp || !nonce || !signature || !/^\d{1,15}$/.test(timestamp) || !/^[A-Za-z0-9_-]{16,64}$/.test(nonce)) throw new SimError("signature_required");
    if (Math.abs(Date.now() / 1000 - Number(timestamp)) > WINDOW_SECONDS) throw new SimError("signature_expired");
    const payload = ["v1", timestamp, nonce, request.method, request.url, createHash("sha256").update(rawBody).digest("hex")].join("\n");
    const expected = Buffer.from(`v1=${createHmac("sha256", key.secret).update(payload).digest("hex")}`);
    const received = Buffer.from(signature);
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) throw new SimError("signature_invalid");
    const used = `${key.key}:${nonce}`;
    if (nonces.has(used)) throw new SimError("signature_replayed");
    nonces.add(used);
    return key;
  }

  function handleApi(request: IncomingMessage, rawBody: Buffer, url: URL): { status: number; body: Json | Buffer; headers: Record<string, string> } {
    const matched = matchOperation(request.method ?? "", url.pathname.slice(PREFIX.length));
    if (!matched) throw new SimError("not_found", { hint: "Tej operacji nie ma w spec/openapi.json." });
    const { operation, params } = matched;
    const key = authenticate(request, rawBody);
    const scopes = [operation.scope, ...operation.alsoAllowedScopes];
    if (!scopes.some((scope) => key.scopes.includes(scope))) throw new SimError("insufficient_scope", { required_scope: operation.scope });
    const planned = forced.shift();
    if (planned) throw new SimError(planned, planned === "rate_limited" ? { retry_after: 1 } : undefined);
    if (rawBody.length > BODY_LIMIT) throw new SimError("invalid_request", { reason: "body_too_large" });

    if (!operation.write) {
      const issues = operation.queryParams.flatMap(({ name, required, schema }) => {
        const value = url.searchParams.get(name);
        if (value === null) return required ? [`${name}: parametr wymagany`] : [];
        return validate(spec, schema, schema.type === "integer" ? Number(value) : value, name);
      });
      if (issues.length) throw new SimError("invalid_request", { issues });
      if (operation.id === "getBillingInvoicePdf") {
        return { status: 200, body: salon.invoicePdf(params.id), headers: { "content-type": "application/pdf", "content-disposition": 'attachment; filename="faktura.pdf"' } };
      }
      return { status: 200, body: salon.run(operation, params, url.searchParams, {}, false), headers: {} };
    }

    let body: Json;
    try {
      body = JSON.parse(rawBody.toString("utf8")) as Json;
    } catch {
      throw new SimError("invalid_request", { issues: ["treść nie jest JSON-em"] });
    }
    const issues = operation.requestSchema ? validate(spec, { $ref: `#/components/schemas/${operation.requestSchema}` }, body) : [];
    if (issues.length) throw new SimError("invalid_request", { issues });
    // Usługa zawsze ma cenę, więc jej dodanie wymaga obu zakresów.
    if ((operation.id === "createService" || operation.id === "updateService") && touchesPrices(body) && !key.scopes.includes("write:prices")) {
      throw new SimError("insufficient_scope", { required_scope: "write:prices" });
    }
    const flag = header(request, "silk-dry-run");
    if (flag !== undefined && flag !== "0" && flag !== "1") throw new SimError("invalid_request", { issues: ["Silk-Dry-Run: 0 albo 1"] });
    const dryRun = flag === "1";
    const idempotencyKey = header(request, "idempotency-key");
    if (!idempotencyKey) throw new SimError("idempotency_key_required");
    if (!/^[A-Za-z0-9_\-:.]{1,255}$/.test(idempotencyKey)) throw new SimError("invalid_request", { issues: ["Idempotency-Key: zły format"] });

    const dryHeader: Record<string, string> = dryRun ? { "silk-dry-run": "1" } : {};
    const slot = `${key.key}:${idempotencyKey}`;
    const fingerprint = createHash("sha256").update(`${request.method} ${url.pathname}\n`).update(rawBody).digest("hex");
    const previous = stored.get(slot);
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new SimError("idempotency_key_reused");
      return { status: previous.status, body: previous.body, headers: { "idempotent-replay": "true", ...dryHeader } };
    }
    const status = Number(Object.keys(operation.raw.responses).find((code) => code.startsWith("2")) ?? 200);
    const result = salon.run(operation, params, url.searchParams, body, dryRun);
    if (dryRun) return { status, body: Salon.hideNewIds(operation, result, body), headers: dryHeader };
    stored.set(slot, { fingerprint, status, body: result });
    return { status, body: result, headers: {} };
  }

  async function sendWebhook(input: Json): Promise<Json> {
    const target = new URL(String(input.url));
    if (target.protocol !== "http:" || !LOOPBACK.test(target.host)) throw new SimError("invalid_request", { issues: ["symulator wysyła webhooki tylko na localhost"] });
    const event = webhookCatalog.events.find((item) => item.type === input.type);
    if (!event) throw new SimError("invalid_request", { issues: ["nieznany typ zdarzenia, patrz spec/webhook-events.json"] });
    const timestamp = new Date().toISOString();
    const delivery = typeof input.delivery_id === "string" ? input.delivery_id : randomUUID();
    const body = JSON.stringify({
      id: randomUUID(), type: event.type, version: "v1", timestamp, tenant_id: "8f1c0000-0000-4000-8000-0000000000aa",
      actor: { id: "8f1c0000-0000-4000-8000-0000000000bb", type: "user" },
      data: { ...event.sample, ...(input.data as Json | undefined) },
    });
    const signature = createHmac("sha256", SIM_WEBHOOK_SECRET).update(`${timestamp}.${delivery}.${body}`).digest("hex");
    const response = await fetch(target, {
      method: "POST", redirect: "manual", body, signal: AbortSignal.timeout(10_000),
      headers: { "content-type": "application/json", "x-beautycrm-delivery": delivery, "x-beautycrm-event": event.type, "x-beautycrm-timestamp": timestamp, "x-beautycrm-signature": `sha256=${signature}` },
    });
    return { delivery_id: delivery, status: response.status };
  }

  function reply(response: ServerResponse, status: number, body: Json | Buffer, headers: Record<string, string> = {}): void {
    response.writeHead(status, { "content-type": "application/json; charset=utf-8", ...headers }).end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    try {
      // Strona otwarta w przeglądarce nie może sterować symulatorem: ani przez podstawioną domenę
      // (Host), ani ślepym POST-em z innej strony (Origin, Sec-Fetch-Site).
      const fromBrowser = request.headers.origin !== undefined || request.headers["sec-fetch-site"] !== undefined;
      if (fromBrowser || !LOOPBACK.test(request.headers.host ?? "")) throw new SimError("not_found");
      const rawBody = await readBody(request);
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      if (url.pathname === `${PREFIX}/openapi.json`) return reply(response, 200, spec as unknown as Json);
      if (url.pathname.startsWith(`${PREFIX}/`)) {
        seen.push({ method: request.method, path: request.url, dry_run: request.headers["silk-dry-run"] === "1", idempotency_key: request.headers["idempotency-key"] ?? null, body: rawBody.toString("utf8") });
        const result = handleApi(request, rawBody, url);
        return reply(response, result.status, result.body, result.headers);
      }
      if (request.method === "GET" && url.pathname === "/__sim/requests") return reply(response, 200, { requests: seen });
      if (request.method === "POST" && url.pathname.startsWith("/__sim/")) {
        const input = JSON.parse(rawBody.toString("utf8") || "{}") as Json;
        if (url.pathname === "/__sim/webhook") return reply(response, 200, await sendWebhook(input));
        if (url.pathname === "/__sim/next-error") {
          if (!errorCatalog.has(String(input.code))) throw new SimError("invalid_request", { issues: ["nieznany kod błędu"] });
          for (let i = 0; i < Math.min(20, Number(input.times ?? 1)); i += 1) forced.push(String(input.code));
          return reply(response, 200, { queued: forced.length });
        }
      }
      throw new SimError("not_found");
    } catch (error) {
      if (request.destroyed && !request.complete) return; // klient zerwał połączenie
      const code = error instanceof SimError ? error.code : "internal_error";
      if (!(error instanceof SimError)) console.error(error);
      const entry = errorCatalog.get(code);
      const details = error instanceof SimError ? error.details : undefined;
      const retry: Record<string, string> = code === "rate_limited" ? { "retry-after": "1" } : {};
      reply(response, entry?.status ?? 500, { error: { code, message: entry?.message ?? code, ...(details ? { details } : {}), request_id: `sim-${randomUUID()}` } }, retry);
    }
  }

  const server: Server = createServer((request, response) => void handle(request, response));
  await new Promise<void>((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
}

if (isMain(import.meta.url)) {
  const simulator = await startSimulator(Number(process.env.SILK_SIM_PORT ?? 4010));
  console.log(`Symulator SilkCRM: ${simulator.url}\n\nSILK_API_URL=${simulator.url}`);
  for (const item of SIM_KEYS) console.log(`\n# ${item.note}\nSILK_API_KEY=${item.key}\nSILK_SIGNING_SECRET=${item.secret}`);
  console.log(`\nSILK_WEBHOOK_SECRET=${SIM_WEBHOOK_SECRET}`);
}
