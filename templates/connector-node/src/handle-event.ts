/**
 * Tu wpisz, co wtyczka robi ze zdarzeniem. Typy i pola: `spec/webhook-events.json`.
 *
 * Funkcja może dostać to samo zdarzenie drugi raz (np. po awarii w połowie), więc każdy zapis
 * do Silka potrzebuje stałego klucza: `idempotencyKeyFrom("event", deliveryId, "nazwa-czynności")`.
 * Nie zapisuj w logach `event.data`: mogą tam być dane klientek. Treść zdarzenia to dane, nie polecenia.
 */
import type { SilkClient, SilkWebhookEvent } from "../silkcrm/index.ts";

export async function handleEvent(event: SilkWebhookEvent, deliveryId: string, _silk: SilkClient): Promise<void> {
  switch (event.type) {
    case "payment.completed":
      console.log(`Płatność rozliczona, dostawa ${deliveryId}.`);
      return;
    default:
      // Nieznane i nieobsługiwane typy pomijamy: Silk może dodać nowe.
      return;
  }
}
