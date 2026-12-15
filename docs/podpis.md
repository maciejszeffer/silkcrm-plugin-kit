# Podpis żądania

Klienci z `clients/` podpisują za Ciebie. Ten opis przyda się, gdy piszesz klienta w innym języku.

Podpis to HMAC-SHA256 z sekretem podpisu, liczony z sześciu wierszy połączonych znakiem `\n`, bez znaku na końcu:

```
v1
<Silk-Timestamp: sekundy od 1970>
<Silk-Nonce: losowy, nowy przy każdej próbie>
<METODA wielkimi literami>
<ścieżka z parametrami, dokładnie taka, jaka idzie w żądaniu>
<SHA-256 treści, szesnastkowo>
```

Nagłówki żądania: `Authorization: Bearer <klucz>`, `Silk-Timestamp`, `Silk-Nonce`, `Silk-Signature: v1=<podpis szesnastkowo>`.

## Na czym to się najczęściej psuje

- **Treść.** Podpisujesz dokładnie te bajty, które wysyłasz. Zamień obiekt na JSON raz i użyj tego samego napisu w obu miejscach.
- **Ścieżka.** Pełna, z `/api/rest/v1` i z parametrami po `?`, już zakodowana (`#1043` to `%231043`).
- **Pusta treść.** Dla `GET` liczysz SHA-256 z pustego napisu.
- **Ponowienie.** Nowy czas, nowy nonce i nowy podpis. `Idempotency-Key` zostaje ten sam.
- **Zegar.** Serwer odrzuca żądania ze zbyt rozjechanym czasem. Włącz synchronizację czasu na serwerze.

## Sprawdzenie

`spec/signing-vector.json` zawiera gotowe wejście i oczekiwany podpis. Własna implementacja musi dać dokładnie `signature_hex`. Potem uruchom ją na symulatorze: zły podpis kończy się kodem `signature_invalid`.
