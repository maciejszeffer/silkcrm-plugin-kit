# Zmiany

## Nieopublikowane

- Trzy nowe odczyty: kalendarz (`listCalendar`), wolne terminy (`listAvailability`) i szczegóły wizyty (`getAppointment`). Wymagają zakresu `read:appointments`, którego `read:*` nie obejmuje.
- Klient TypeScript wymaga parametrów, które wymaga API (`from`, `to`, `date`, `service_id`).
- Symulator: zapisana wizyta pojawia się w kalendarzu i zajmuje termin; parametry odczytów są sprawdzane.

## 0.1.0

Pierwsza wersja: klienci TypeScript, PHP i Python dla REST API 1.1 (14 operacji), weryfikacja webhooków, symulator, trzy szablony, kontrola wtyczki, zasady dla agentów.
