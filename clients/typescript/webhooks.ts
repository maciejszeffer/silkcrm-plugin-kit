/**
 * Weryfikacja webhooków SilkCRM według https://silkcrm.net/api („Weryfikacja podpisu”).
 * Podawaj SUROWĄ treść żądania. Sparsowany i złożony na nowo JSON ma inny podpis.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { SilkWebhookError } from "./errors.ts";

export type SilkWebhookEvent = {
  id: string;
  type: string;
  version: string;
  timestamp: string;
  tenant_id: string;
  actor: { id: string; type: string };
  data: Record<string, unknown>;
};

export type VerifyWebhookInput = {
  /** Sekret endpointu ustawiony w Silku (SILK_WEBHOOK_SECRET). */
  secret: string;
  rawBody: string | Uint8Array;
  headers: Headers | Record<string, string | string[] | undefined>;
  /** Dozwolona różnica czasu w sekundach. */
  toleranceSeconds?: number;
  now?: number;
};

function readHeader(headers: VerifyWebhookInput["headers"], name: string): string {
  if (headers instanceof Headers) return headers.get(name) ?? "";
  const wanted = name.toLowerCase();
  const value = Object.entries(headers).find(([key]) => key.toLowerCase() === wanted)?.[1];
  return typeof value === "string" ? value : "";
}

/**
 * Zwraca zdarzenie i `deliveryId` albo rzuca `SilkWebhookError`. Ponowienie tej samej dostawy ma to
 * samo `deliveryId`: zapisz je razem ze zdarzeniem w jednej operacji i pomijaj powtórki.
 */
export function verifyWebhook(input: VerifyWebhookInput): { deliveryId: string; event: SilkWebhookEvent } {
  if (!input.secret) throw new SilkWebhookError("webhook_secret_missing", "Ustaw SILK_WEBHOOK_SECRET.");
  const body = typeof input.rawBody === "string" ? Buffer.from(input.rawBody, "utf8") : Buffer.from(input.rawBody);
  const deliveryId = readHeader(input.headers, "X-BeautyCRM-Delivery");
  const timestamp = readHeader(input.headers, "X-BeautyCRM-Timestamp");
  const signature = readHeader(input.headers, "X-BeautyCRM-Signature");
  if (!deliveryId || !timestamp || !/^sha256=[0-9a-f]{64}$/.test(signature)) {
    throw new SilkWebhookError("webhook_headers_invalid", "Brakuje nagłówków podpisu albo mają zły format.");
  }
  const expected = createHmac("sha256", input.secret).update(`${timestamp}.${deliveryId}.`).update(body).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature.slice("sha256=".length), "hex"))) {
    throw new SilkWebhookError("webhook_signature_invalid", "Podpis nie zgadza się z treścią.");
  }
  const age = Math.abs((input.now ?? Date.now()) - Date.parse(timestamp));
  if (!(age <= (input.toleranceSeconds ?? 300) * 1000)) {
    throw new SilkWebhookError("webhook_timestamp_expired", "Dostawa jest starsza niż dozwolone okno czasu.");
  }
  try {
    const event = JSON.parse(body.toString("utf8")) as SilkWebhookEvent;
    if (typeof event?.type === "string" && typeof event.data === "object" && event.data) return { deliveryId, event };
  } catch {
    // Ten sam błąd co dla złego kształtu niżej.
  }
  throw new SilkWebhookError("webhook_payload_invalid", "Treść nie jest zdarzeniem Silka.");
}
