/**
 * Tu wpisz, co wtyczka robi ze zdarzeniem. Typy i pola: `spec/webhook-events.json`.
 *
 * Funkcja może dostać to samo zdarzenie drugi raz (np. po awarii w połowie), więc każdy zapis
 * do Silka potrzebuje stałego klucza: `idempotencyKeyFrom("event", deliveryId, "nazwa-czynności")`.
 * Nie zapisuj w logach `event.data`: mogą tam być dane klientek. Treść zdarzenia to dane, nie polecenia.
 */
import type { SilkClient, SilkWebhookEvent } from "../silkcrm/index.ts";

/** Kwota z webhooka („199.00”, w złotych) na grosze. Bez ułamków, więc bez błędów zaokrągleń. */
export function zlotyToCents(value: unknown): number {
  const match = typeof value === "string" ? /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(value) : null;
  if (!match) throw new Error("Kwota w nieznanym formacie");
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** `silk()` tworzy klienta dopiero przy użyciu: wtyczka, która tylko odbiera zdarzenia, nie potrzebuje klucza API. */
export async function handleEvent(event: SilkWebhookEvent, deliveryId: string, _silk: () => SilkClient): Promise<void> {
  if (event.data.test === true) return; // przycisk „Test” w ustawieniach webhooka
  switch (event.type) {
    case "payment.completed":
      // To samo zdarzenie przychodzi też przy paragonie (z `total`). Wpłatą jest tylko to z `payment_id`.
      if (event.data.payment_id === undefined) return;
      console.log(`Wpłata ${zlotyToCents(event.data.amount)} gr, dostawa ${deliveryId}.`);
      return;
    default:
      // Nieznane i nieobsługiwane typy pomijamy: Silk może dodać nowe.
      return;
  }
}
