# Dane osobowe

Administratorem danych klientek jest salon. Budujesz wtyczkę na jego zlecenie. To notatka praktyczna, nie porada prawna.

## Zanim zaczniesz

- Jeśli Twój serwer przetwarza dane klientek, salon podpisuje z Tobą umowę powierzenia. To umowa między Wami, SilkCRM jej nie zastępuje.
- Ustal, jakie dane są potrzebne i jak długo je trzymasz.

## W kodzie

- **Przechowuj identyfikatory** (`client_id`, `appointment_id`), nie telefony i nazwiska.
- **Logi bez danych.** Zapisuj `code`, `request_id` i identyfikatory. Nie zapisuj treści żądań do `/clients/resolve` ani pola `data` z webhooków: `note` to tekst wpisany przez człowieka i może zawierać dane osobowe.
- **Testy i zrzuty ekranu** tylko na zmyślonych danych.
- **Narzędzia AI.** Nie wklejaj agentowi danych prawdziwych klientek. Przykładową odpowiedź weź z symulatora.
- **Kasowanie.** Zaplanuj usunięcie danych, gdy salon zakończy współpracę albo klientka tego zażąda.

## Zgody marketingowe

Pole `consents` wysyłasz wyłącznie wtedy, gdy klientka zaznaczyła osobną zgodę na dany kanał (SMS albo e-mail). `granted_at` to chwila, w której to zrobiła.

- Zakup i akceptacja regulaminu nie są zgodą. Pole zgody nie może być zaznaczone z góry.
- Treść zgody ustala salon. Dowód jej udzielenia przechowuje Twój sklep.
- API przyjmuje tylko nadanie zgody. Cofnięcie obsługuje salon w Silku.
