# Idempotencja i ponowienia

Sieć zawodzi po wysłaniu żądania, zanim wróci odpowiedź. Wtedy nie wiesz, czy voucher powstał. Klucz idempotencji pozwala bezpiecznie powtórzyć to samo żądanie: Silk odda zapisaną odpowiedź zamiast wydać drugi voucher.

## Klucz opisuje czynność

```ts
idempotencyKeyFrom("order", order.id, "line", line.id, "voucher", index)
```

- **Tak:** numery z Twojego systemu, które przy powtórce będą takie same.
- **Nie:** losowe UUID tworzone przy każdej próbie, data, numer próby.
- Inna treść z tym samym kluczem to błąd, nie nowy zapis. Zmieniły się dane? To nowa czynność i nowy klucz.

Pozycja zamówienia (`external_order_id` + `external_order_line_id` + `shop`) i tak realizuje się raz. Druga próba z innym kluczem dostaje `order_line_already_fulfilled` z identyfikatorem istniejącego obiektu.

## Co robi klient sam

Ponawia przy limicie (429), chwilowej niedostępności (503), `idempotency_in_progress` i błędzie sieci. Czeka tyle, ile podaje `Retry-After`, za każdym razem podpisuje od nowa i po kilku próbach się poddaje.

## Co robisz Ty

| Sytuacja | Postępowanie |
|---|---|
| `network_error` po wszystkich próbach | Zapis mógł się udać. Wróć do tej czynności później **z tym samym kluczem**. |
| 4xx z innym kodem | Powtórka nic nie da. Zapisz `code` i `request_id`, pokaż człowiekowi. |
| Wtyczka padła w połowie zamówienia | Przejdź je od początku. Gotowe pozycje wrócą z pamięci, brakujące powstaną. |

## Próba (`Silk-Dry-Run`)

Klient wysyła każdy zapis jako próbę, dopóki nie ustawisz `SILK_LIVE=1`. Silk wykonuje wtedy wszystkie kontrole i wycofuje zapis: odpowiedź ma `dry_run: true`, a nowe obiekty `id: null`.

Gdy odpowiedź nie potwierdza próby, klient rzuca `dry_run_not_honored`. Zapis mógł wtedy powstać naprawdę: sprawdź go w Silku, zanim ruszysz dalej.

Wyjątek: jeśli ten sam klucz idempotencji był już użyty w prawdziwym zapisie, próba odda tamtą prawdziwą odpowiedź.
