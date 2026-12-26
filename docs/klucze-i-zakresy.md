# Klucze i zakresy

Klucz tworzy salon, nie twórca wtyczki: **Ustawienia → Zaawansowane → Klucze API**. Dostęp przez API jest w planie Pro i wyższych.

## Który zakres wybrać

Bierz najwęższy. Zakres potrzebny danej operacji stoi w `spec/openapi.json` w polu `x-required-scope`.

| Co robi wtyczka | Nazwa w aplikacji | Zakres |
|---|---|---|
| Pokazuje ofertę, sprawdza stan zamówienia | Tylko odczyt | `read:*` |
| Wydaje vouchery i karnety | Sklep internetowy (vouchery i karnety ze sklepu) | `write:commerce` |
| Czyta kalendarz, wolne terminy i szczegóły wizyt | Odczyt rezerwacji | `read:appointments` |
| Umawia, zmienia i odwołuje wizyty | Zapis rezerwacji | `write:appointments` |
| Czyta pełny cennik, także usługi ukryte online | Odczyt usług | `read:services` |
| Dodaje i zmienia usługi | Zapis usług | `write:services` |
| Zmienia ceny, warianty i stawkę VAT | Zmiana cen | `write:prices` |
| Czyta grafiki i nieobecności | Odczyt grafików | `read:schedules` |
| Zmienia grafiki, dodaje urlopy i przerwy | Zapis grafików | `write:schedules` |
| Czyta abonament, płatności i faktury salonu | Odczyt subskrypcji i rozliczeń | `read:billing` |

`read:*` nie otwiera kalendarza, wizyt, cennika, grafików ani rozliczeń: to osobne zakresy. Dodanie usługi wymaga `write:services` i `write:prices` naraz, bo usługa zawsze ma cenę. `read:billing` obejmuje całe konto, więc nie łączy się z kluczem ograniczonym do wybranych salonów. Niektóre operacje otwiera też inny zakres, wymieniony w `x-also-allowed-scopes` (np. listę salonów klucz z `read:appointments`).

Nie proś salonu o „Pełny dostęp”. Dotyczy narzędzi AI i nie otwiera operacji REST.

## Klucz i sekret podpisu

Salon dostaje dwie wartości: klucz (`silk_live_…`) i sekret podpisu (`silk_sig_…`). Potrzebne są obie. Trafiają do konfiguracji serwera: do `.env`, do menedżera sekretów hostingu albo, w WordPressie, do `wp-config.php`.

- Nie wysyłaj ich mailem, komunikatorem ani w rozmowie z agentem. Najbezpieczniej, gdy salon wpisuje je sam.
- Nie używaj ich w przeglądarce ani w aplikacji na telefon. Każdy użytkownik mógłby je odczytać.
- Jedna wtyczka, jeden klucz. Wtedy odwołanie go nie psuje innych integracji.

## Klucze z zakresem wrażliwym

Wszystkie zakresy z tabeli poza „Tylko odczyt” są wrażliwe. W aplikacji stoją w sekcji „Uprawnienia REST API”. Klucz z takim zakresem:

- tworzy wyłącznie właściciel salonu, po potwierdzeniu hasłem;
- działa najwyżej 90 dni, a właściciel dostaje mail 14 dni przed wygaśnięciem. Odpowiedzi niosą nagłówek `Silk-Key-Expires-At`: zaplanuj wymianę, bo po tym terminie sklep przestanie wydawać vouchery i karnety;
- przestaje zapisywać, gdy osoba, która go utworzyła, nie jest już właścicielem salonu (`key_owner_not_authorized`);
- można ograniczyć do wybranych adresów IP, a klucz z samymi zakresami rezerwacji, usług, cen i grafików także do wybranych salonów. Jeśli Twój serwer ma stały adres, poproś o to ograniczenie.

## Symulator

`npm run simulator` ma własne klucze: `silk_sim_shop`, `silk_sim_booking`, `silk_sim_readonly`, `silk_sim_manager` (usługi z cenami i grafiki), `silk_sim_editor` (usługi bez prawa do cen) i `silk_sim_billing` (rozliczenia). Produkcja ich nie zna, a klient nie wyśle prawdziwego klucza do symulatora.
