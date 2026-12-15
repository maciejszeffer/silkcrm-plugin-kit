/**
 * Trwała kolejka zdarzeń. Silk czeka na odpowiedź 10 sekund i ponawia dostawę, więc zdarzenie najpierw
 * ląduje na dysku, a obsługa biegnie osobno. Powtórzone `deliveryId` nie dodaje drugiego wiersza.
 */
import { DatabaseSync } from "node:sqlite";
import type { SilkWebhookEvent } from "../silkcrm/index.ts";

const MAX_ATTEMPTS = 5;
/** Treść nieudanego zdarzenia może zawierać dane klientki, więc nie leży bez końca. */
const FAILED_PAYLOAD_TTL_MS = 30 * 24 * 3_600_000;

export class EventQueue {
  readonly #db: DatabaseSync;

  constructor(file: string) {
    this.#db = new DatabaseSync(file);
    this.#db.exec(`CREATE TABLE IF NOT EXISTS events (
      delivery_id TEXT PRIMARY KEY, payload TEXT, status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0, error TEXT)`);
  }

  /** `false` = ta dostawa już tu była. */
  add(deliveryId: string, event: SilkWebhookEvent): boolean {
    const result = this.#db.prepare("INSERT INTO events (delivery_id, payload) VALUES (?, ?) ON CONFLICT DO NOTHING").run(deliveryId, JSON.stringify(event));
    return result.changes > 0;
  }

  /** Obsługuje zaległe zdarzenia. Po udanej obsłudze treść znika, zostaje sam identyfikator dostawy. */
  async process(handler: (event: SilkWebhookEvent, deliveryId: string) => Promise<void>, now = Date.now()): Promise<number> {
    this.#db.prepare("UPDATE events SET payload = NULL WHERE status = 'failed' AND next_at < ?").run(now - FAILED_PAYLOAD_TTL_MS);
    const rows = this.#db.prepare("SELECT delivery_id, payload, attempts FROM events WHERE status = 'pending' AND next_at <= ? ORDER BY rowid LIMIT 50").all(now) as Array<{ delivery_id: string; payload: string; attempts: number }>;
    for (const row of rows) {
      try {
        await handler(JSON.parse(row.payload) as SilkWebhookEvent, row.delivery_id);
        this.#db.prepare("UPDATE events SET status = 'done', payload = NULL, error = NULL WHERE delivery_id = ?").run(row.delivery_id);
      } catch (error) {
        const attempts = row.attempts + 1;
        const status = attempts >= MAX_ATTEMPTS ? "failed" : "pending";
        this.#db.prepare("UPDATE events SET attempts = ?, status = ?, next_at = ?, error = ? WHERE delivery_id = ?")
          .run(attempts, status, now + 2 ** attempts * 15_000, error instanceof Error ? error.name : "błąd", row.delivery_id);
        console.error(`Zdarzenie ${row.delivery_id}: próba ${attempts} nieudana (${status}).`);
      }
    }
    return rows.length;
  }

  /** Liczba zdarzeń, których treść nadal jest na dysku. */
  storedPayloads(): number {
    return Number((this.#db.prepare("SELECT count(*) AS n FROM events WHERE payload IS NOT NULL").get() as { n: number }).n);
  }

  count(status: "pending" | "done" | "failed"): number {
    return Number((this.#db.prepare("SELECT count(*) AS n FROM events WHERE status = ?").get(status) as { n: number }).n);
  }

  close(): void {
    this.#db.close();
  }
}
