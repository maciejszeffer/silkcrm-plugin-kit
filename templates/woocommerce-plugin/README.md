# SilkCRM: vouchery i karnety w WooCommerce

Po opłaceniu zamówienia wydaje w Silku voucher albo karnet za każdą sztukę oznaczonego produktu. Po pełnym zwrocie albo anulowaniu zamówienia unieważnia niewykorzystane.

## Uruchomienie

1. **Salon w Silku:** włącza sprzedaż voucherów i karnetów, a szablon karnetu dopuszcza do sprzedaży poza kasą. W Ustawienia → Zaawansowane → Klucze API tworzy osobny klucz z „Tylko odczyt” i „Sklep internetowy (vouchery i karnety ze sklepu)”. Dostęp przez API jest w planie Pro i wyższych.
2. **WordPress:** Wtyczki → Dodaj nową → Wyślij wtyczkę → `moja-wtyczka.zip` → Włącz. Sklep musi sprzedawać w PLN.
3. **Klucz, wpisujesz go sam.** W `wp-config.php` na serwerze sklepu, nad wierszem „That's all, stop editing!”:

   ```php
   define('SILK_API_KEY', '...');
   define('SILK_SIGNING_SECRET', '...');
   ```

4. **Produkt:** w zakładce Ogólne ustaw „SilkCRM: po opłaceniu”. Dla karnetu wybierz szablon z listy. Cena produktu nie może być wyższa niż cena szablonu.
5. **Próba:** złóż i opłać zamówienie. W notatkach zamówienia pojawi się „próba udana, … NIE powstał”. W Silku nic nie powstaje.
6. **Prawdziwe zapisy:** po przejściu `docs/lista-przed-produkcja.md` z zestawu dopisz w `wp-config.php` `define('SILK_LIVE', true);` (bez cudzysłowu). Potem w zamówieniu próbnym wybierz akcję „SilkCRM: wydaj brakujące vouchery i karnety”.

## Co warto wiedzieć

- **Co liczy się jako zapłata:** data płatności w zamówieniu. Przelew: po Twoim potwierdzeniu. Pobranie: dopiero przy statusie „Zrealizowane”.
- **Voucher:** wartość = cena sztuki przed kuponem, a Silk dostaje też kwotę zapłaconą. Pozycja za 0 zł nie wydaje niczego. Paragonu sklep za niego nie wystawia, robi to salon przy realizacji.
- **Karnet:** paragon wystawia sklep. Zasady potwierdź z księgowością i ustaw w swojej wtyczce do paragonów.
- **Błędy** są w notatkach zamówienia. Chwilowe wtyczka ponawia sama przez około godzinę. Po usunięciu przyczyny trwałego błędu użyj akcji zamówienia z punktu 6.
- **Decyzji człowieka wymagają:** zwrot częściowy i zwrot czegoś, co klientka już wykorzystała.
- **Klientka nie dostaje kodu ani wiadomości od Silka.** Recepcja znajdzie voucher po telefonie albo numerze zamówienia. Karnet trafia na kartę osoby z danych rozliczeniowych.
- **Drugi sklep tego samego salonu** musi mieć własny dopisek do numerów: `define('SILK_ORDER_PREFIX', 'B-');`. Silk rozpoznaje zakup po numerze zamówienia, więc bez dopisku oba sklepy trafiałyby na te same vouchery, także przy zwrocie. Na kopii testowej sklepu nie wpisuj prawdziwego klucza.

**Wyłączenie:** wyłącz wtyczkę w WordPressie, a klucz odwołaj w Silku (Ustawienia → Zaawansowane → Klucze API).

## Dla programisty

Testy na symulatorze zestawu (`npm run simulator`), próba i zapis:

```sh
SILK_API_URL=http://127.0.0.1:4010 php tests/test-order-sync.php
TEST_LIVE=1 php tests/test-order-sync.php   # świeżo uruchomiony symulator
```

Bez PHP na komputerze uruchom test w Dockerze. Symulator słucha tylko na localhost, więc musi działać w tym samym kontenerze co PHP (tak robi `npm run test:docker` w zestawie).

Test w prawdziwym WordPressie na tej samej maszynie co symulator: `define('SILK_API_URL', 'http://127.0.0.1:4010');` i klucz `silk_sim_shop`.

Paczka, z katalogu nad wtyczką (bez testów i plików zestawu):

```sh
zip -r moja-wtyczka.zip moja-wtyczka/silkcrm-orders.php moja-wtyczka/includes moja-wtyczka/silkcrm moja-wtyczka/README.md
```
