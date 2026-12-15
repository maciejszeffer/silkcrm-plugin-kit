# Klucze i zakresy

Klucz tworzy salon, nie twórca wtyczki: **Ustawienia → Zaawansowane → Klucze API**. Dostęp przez API jest w planie Pro i wyższych.

## Który zakres wybrać

Bierz najwęższy. Zakres potrzebny danej operacji stoi w `spec/openapi.json` w polu `x-required-scope`.

| Co robi wtyczka | Nazwa w aplikacji | Zakres |
|---|---|---|
| Pokazuje ofertę, sprawdza stan zamówienia | Tylko odczyt | `read:*` |
| Wydaje vouchery i karnety | Sklep internetowy (vouchery i karnety ze sklepu) | `write:commerce` |
| Umawia i zmienia wizyty | Zapis rezerwacji | `write:appointments` |

Nie proś salonu o „Pełny dostęp”. Dotyczy narzędzi AI i nie otwiera operacji REST.

## Klucz i sekret podpisu

Salon dostaje dwie wartości: klucz (`silk_live_…`) i sekret podpisu (`silk_sig_…`). Potrzebne są obie. Trafiają do konfiguracji serwera: do `.env`, do menedżera sekretów hostingu albo, w WordPressie, do `wp-config.php`.

- Nie wysyłaj ich mailem, komunikatorem ani w rozmowie z agentem. Najbezpieczniej, gdy salon wpisuje je sam.
- Nie używaj ich w przeglądarce ani w aplikacji na telefon. Każdy użytkownik mógłby je odczytać.
- Jedna wtyczka, jeden klucz. Wtedy odwołanie go nie psuje innych integracji.

## Klucze z zakresem wrażliwym

„Zapis rezerwacji” jest zakresem wrażliwym:

- tworzy go wyłącznie właściciel salonu, po potwierdzeniu hasłem;
- działa najwyżej 90 dni, a właściciel dostaje mail 14 dni przed wygaśnięciem. Odpowiedzi niosą nagłówek `Silk-Key-Expires-At`: zaplanuj wymianę;
- można go ograniczyć do wybranych adresów IP i salonów. Jeśli Twój serwer ma stały adres, poproś o to ograniczenie.

## Symulator

`npm run simulator` ma własne klucze: `silk_sim_shop`, `silk_sim_booking` i `silk_sim_readonly`. Produkcja ich nie zna, a klient nie wyśle prawdziwego klucza do symulatora.
