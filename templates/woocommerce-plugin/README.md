# Vouchery SilkCRM dla WooCommerce

Po opłaceniu zamówienia wydaje w Silku voucher za każdą sztukę oznaczonego produktu. Po pełnym zwrocie albo anulowaniu zamówienia unieważnia go.

## Konfiguracja

1. Salon w Silku: włącza sprzedaż voucherów i tworzy klucz z „Tylko odczyt” oraz „Sklep internetowy (vouchery i karnety ze sklepu)”.
2. W `wp-config.php`, nigdy w plikach wtyczki ani w bazie:

   ```php
   define('SILK_API_KEY', '...');
   define('SILK_SIGNING_SECRET', '...');
   // define('SILK_LIVE', true); // dopiero po testach
   ```

3. Przy produkcie zaznacz „Voucher SilkCRM” (zakładka Ogólne). Cena produktu = wartość vouchera.
4. Złóż zamówienie testowe. Bez `SILK_LIVE` w notatce zamówienia zobaczysz wynik próby i nic nie powstanie w Silku.

## Co warto wiedzieć

- Voucher powstaje po potwierdzeniu płatności online. Przy przelewie i płatności za pobraniem dopiero wtedy, gdy oznaczysz zamówienie jako „Zrealizowane”.
- Przy rabacie voucher ma pełną wartość, a Silk dostaje kwotę zapłaconą. Pozycja za 0 zł nie wydaje vouchera.
- Waluta sklepu musi być PLN.
- Za voucher sklep **nie wystawia paragonu**: fiskalizuje salon przy realizacji. Ustaw to w swojej wtyczce do paragonów.
- Zwrot częściowy i voucher już użyty wymagają decyzji człowieka. Wtyczka zostawia notatkę w zamówieniu.
- Silk nie generuje kodu ani nie wysyła klientce wiadomości. Voucher znajdzie recepcja po telefonie albo numerze zamówienia.

Test na symulatorze: `SILK_API_URL=http://127.0.0.1:4010 php tests/test-voucher-sync.php`
