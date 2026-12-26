# Lista przed produkcją

Przejdź ją razem z salonem, zanim ktokolwiek ustawi `SILK_LIVE=1`.

**Wtyczka**

- [ ] `npm run check -- plugins/<nazwa>` przechodzi.
- [ ] Testy wtyczki przechodzą na symulatorze, także: powtórzona czynność, odmowa API i brak sieci.
- [ ] Próba na prawdziwym kluczu dała oczekiwany wynik (`dry_run: true`).

**Klucz**

- [ ] Najwęższy zakres i osobny klucz dla tej wtyczki.
- [ ] Klucz jest wyłącznie w konfiguracji serwera. Nie ma go w gicie, w rozmowie ani w mailu.
- [ ] Wiadomo, kiedy wygasa i kto go wymieni.

**Działanie**

- [ ] Ktoś zobaczy błąd: gdzie trafia komunikat i kto go czyta.
- [ ] Salon wie, jak wyłączyć wtyczkę i odwołać klucz (Ustawienia → Zaawansowane → Klucze API).
- [ ] Serwer ma HTTPS, aktualizacje i zsynchronizowany zegar.

**Pieniądze i dane**

- [ ] Kwoty zgadzają się co do grosza. Sklep sprzedaje w PLN.
- [ ] Ustalone z księgową: kto i kiedy wystawia paragon.
- [ ] Zgody marketingowe wychodzą tylko z osobnego, niezaznaczonego pola.
- [ ] Wtyczka, która odwołuje wizyty: salon wie, kiedy klientka traci zadatek i kto zawiadamia ją o odwołaniu.
- [ ] Wtyczka, która zmienia ceny albo grafiki: salon obejrzał próbę, a stawkę VAT podał sam.
- [ ] Umowa powierzenia podpisana, jeśli Twój serwer przetwarza dane klientek.

**Pierwszy dzień**

- [ ] Zacznij od jednego prawdziwego zamówienia i obejrzyj je w Silku.
- [ ] Wróć do logów następnego dnia.
