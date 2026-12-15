# Zgłaszanie luk

Znalezioną lukę w tym zestawie albo w publicznym API SilkCRM zgłoś prywatnie:

- **Security → Report a vulnerability** w tym repozytorium, albo
- tech@silkcrm.net z tematem „Bezpieczeństwo”.

Opisz, co się dzieje, jak to odtworzyć i jaki jest możliwy skutek. Podaj `request_id` z odpowiedzi, jeśli go masz. Nie przesyłaj kluczy, sekretów ani danych klientek. Nie zakładaj publicznego zgłoszenia (Issue), dopóki luka nie zostanie naprawiona.

## Czego nie robić

Produkcyjny Silk przechowuje dane prawdziwych salonów i ich klientek. To repozytorium **nie jest zgodą na testy penetracyjne**. Nie skanuj produkcji, nie obciążaj jej, nie próbuj czytać cudzych danych ani omijać zakresów klucza. Zachowanie klienta sprawdzisz na symulatorze.

## Wyciekł klucz salonu

1. Salon od razu usuwa klucz: Ustawienia → Zaawansowane → Klucze API → ikona kosza. Dostęp znika natychmiast.
2. Utwórz nowy klucz i wpisz go poza kodem.
3. Usunięcie klucza z pliku w gicie nie wystarcza: zostaje w historii. Liczy się odwołanie.

Poprawki dostaje najnowsza wersja z gałęzi `main`.
