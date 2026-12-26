# Webhooki

Silk wysyła `POST` na Twój adres, gdy w salonie coś się wydarzy. Lista zdarzeń i pól: `spec/webhook-events.json`.

## Włączenie

Salon: **Ustawienia → Zaawansowane → Webhooki → „Nowy webhook”**. Podaje adres Twojego serwera (publiczny, HTTPS), sekret HMAC (wpisz długi, losowy; ten sam trafia do `SILK_WEBHOOK_SECRET`) i zaznacza zdarzenia. Przycisk „Test” wysyła próbną dostawę z `test: true` w `data`. Nie traktuj jej jak prawdziwego zdarzenia.

## Kolejność obsługi

1. Odczytaj **surową** treść, zanim cokolwiek ją sparsuje.
2. `verifyWebhook`: podpis i wiek dostawy. Błąd = 401 i koniec.
3. Zapisz zdarzenie na dysk. Jeśli `X-BeautyCRM-Delivery` już znasz, pomiń je.
4. Odpowiedz 2xx. Masz 10 sekund.
5. Dopiero teraz wykonaj pracę.

Tak działa szablon `connector-node`.

```ts
const event = verifyWebhook({ secret, rawBody, headers });
```

## Czego się spodziewać

- Trzy próby: od razu, po około minucie i po około 5 minutach. Każda ma ten sam identyfikator dostawy i nowy czas.
- Po trzeciej nieudanej próbie Silk **wyłącza webhook** i zawiadamia salon. Nieudane dostawy nie wracają, więc obserwuj swój serwer.
- **Kwoty to napisy w złotych** (`"199.00"`), inaczej niż w REST API, gdzie są liczbami w groszach.
- **`payment.completed` przychodzi w dwóch sytuacjach:** przy wystawieniu paragonu (`receipt_id`, `subtotal`, `total`) i przy każdej wpłacie (`payment_id`, `amount`, `method`). Wpłaty licz z `amount`, po jednym razie na `payment_id`. Nie dodawaj do nich `total`.
- Kolejność nie jest gwarantowana. „Zmieniono” może przyjść przed „utworzono”.
- Z samych webhooków nie złożysz kalendarza: `appointment.created` nie niesie godziny wizyty. Godzinę i pozycje daje `getAppointment` albo `listCalendar`.
- **`client.updated` mówi, co się zmieniło, ale nie na co.** Pole `changes` zawiera same nazwy pól (`field`), bez starych i nowych wartości.
- **`data` bywa danymi osobowymi.** `note` i `cancellation_reason` to tekst wpisany przez człowieka. Nie zapisuj `data` w logach i kasuj treść po obsłużeniu.
- `data` może dostać nowe pola: ignoruj nieznane.

## Test bez Silka

```sh
curl -X POST http://127.0.0.1:4010/__sim/webhook \
  -d '{"type":"appointment.created","url":"http://127.0.0.1:3000/webhooks/silkcrm"}'
```

Symulator podpisuje dostawę sekretem, który wypisuje przy starcie.
