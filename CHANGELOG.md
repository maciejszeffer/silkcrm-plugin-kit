# Zmiany

## Nieopublikowane

- Trzy nowe odczyty: kalendarz (`listCalendar`), wolne terminy (`listAvailability`) i szczegóły wizyty (`getAppointment`). Wymagają zakresu `read:appointments`, którego `read:*` nie obejmuje.
- Czternaście nowych operacji: odwołanie wizyty (`cancelAppointment`), usługi, grafiki, nieobecności i rozliczenia z Silkiem. Nowe zakresy: `read:services`, `write:services`, `write:prices`, `read:schedules`, `write:schedules`, `read:billing`.
- `getBillingInvoicePdf` oddaje w `data` bajty pliku PDF, nie JSON. Pole `data` w PHP ma teraz typ `array|string`, a w Pythonie `Any`.
- Domyślny limit czasu klientów to 30 s zamiast 20 s, bo pobranie faktury trwa do 20 s.
- Symulator: usługi, grafiki i odwołania zmieniają stan, trzy nowe klucze, a wolne terminy uwzględniają grafik i nieobecności. Oferta jest osobna dla każdego salonu, więc drugi salon z przykładu nie ma usług.
- Szablon WooCommerce ponawia wydanie także po awarii serwera pośredniego (np. strona 502). Wcześniej uznawał ją za odmowę i czekał na człowieka.
- Próba `createService` oddaje `id: null` dla usługi i jej nowych wariantów, tak jak API. Identyfikator wariantu podany w żądaniu zostaje.
- Klient TypeScript wymaga parametrów, które wymaga API (`from`, `to`, `date`, `service_id`).
- Symulator: zapisana wizyta pojawia się w kalendarzu i zajmuje termin; parametry odczytów są sprawdzane.

## 0.1.0

Pierwsza wersja: klienci TypeScript, PHP i Python dla REST API 1.1 (14 operacji), weryfikacja webhooków, symulator, trzy szablony, kontrola wtyczki, zasady dla agentów.
