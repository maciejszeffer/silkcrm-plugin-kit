# Connector na webhookach (Node)

Odbiera zdarzenia z Silka, sprawdza podpis, zapisuje je w kolejce na dysku i dopiero potem obsługuje.
Twoja logika trafia do `src/handle-event.ts`. Reszty zwykle nie trzeba ruszać.

1. `cp .env.example .env`
2. W katalogu zestawu: `npm run simulator`
3. Tutaj: `npm start`
4. Wyślij próbne zdarzenie:

   ```sh
   curl -X POST http://127.0.0.1:4010/__sim/webhook -d '{"type":"payment.completed","url":"http://127.0.0.1:3000/webhooks/silkcrm"}'
   ```

Na produkcji adres musi być publiczny i mieć HTTPS. Webhook dodajesz w Silku: Ustawienia → Zaawansowane → Webhooki.
