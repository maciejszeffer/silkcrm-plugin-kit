---
name: silkcrm-plugin
description: Buduje wtyczkę, integrację albo connector do SilkCRM przez publiczne API i webhooki. Użyj, gdy ktoś chce połączyć sklep, stronę, arkusz, automatyzację lub własny program z Silkiem, wydawać vouchery i karnety z zewnątrz, umawiać i odwoływać wizyty, zmieniać usługi, ceny i grafiki przez API, pobierać faktury za Silka albo reagować na zdarzenia salonu.
---

# Budowa wtyczki do SilkCRM

Najpierw przeczytaj `AGENTS.md`. Jego granice obowiązują na każdym kroku.

## 1. Ustal, co ma powstać

Zapytaj tylko o to, czego nie wiesz: co ma się wydarzyć i po czym, z jakim systemem, gdzie wtyczka będzie działać. Opisz wynik jednym zdaniem i poproś o potwierdzenie.

## 2. Sprawdź, czy API to umie

```sh
node -e 'const o=require("./spec/openapi.json");for(const[p,m]of Object.entries(o.paths))for(const[k,v]of Object.entries(m))console.log(k.toUpperCase(),p,"|",v.summary,"|",v["x-required-scope"])'
```

Przeczytaj `description` wybranych operacji: są tam reguły, kody błędów i skutki. Czego nie ma na liście, tego nie da się zrobić przez API. Powiedz to od razu, zanim napiszesz kod.

## 3. Wybierz szablon

| Potrzeba | Szablon |
|---|---|
| Reakcja na zdarzenia salonu, automatyzacja, most do innego systemu | `connector-node` |
| Sklep WooCommerce: vouchery i karnety po zapłacie | `woocommerce-plugin` |
| Cykliczny odczyt, eksport, raport | `connector-python` |

`npm run new-plugin -- <nazwa> --template <szablon>`, potem przeczytaj `README.md` nowej wtyczki. Inny język: weź klienta z `clients/` jako wzór i przejdź `docs/podpis.md` na wektorze testowym, zanim wyślesz cokolwiek.

## 4. Napisz i przetestuj na symulatorze

Uruchom `npm run simulator` w tle. Wypisze gotowe klucze dla kilku ról: wybierz najwęższą.

Sprawdź co najmniej: ścieżkę udaną, powtórzenie tej samej czynności (nic nie powstaje drugi raz), odmowę z API, brak sieci, zwrot i, przy webhookach, zły podpis. Błąd wywołasz tak:

```sh
curl -X POST http://127.0.0.1:4010/__sim/next-error -d '{"code":"rate_limited","times":1}'
```

Symulator nie zna reguł prawdziwego salonu (kolizje, sprzęt, zasady zadatku, limity planu). Nie obiecuj, że skoro tu działa, salon przyjmie każdą wizytę.

## 5. Kontrola

`npm run check -- plugins/<nazwa>` i testy wtyczki. Popraw przyczynę. Wyjątek `silk-check-ok` ma tylko reguła o trasach `/api/v…` i służy Twoim własnym trasom, nie trasom Silka. Kontrola wypisuje każdy wyjątek: pokaż je użytkownikowi.

## 6. Prawdziwy klucz, nadal próba

Poprowadź użytkownika przez `docs/klucze-i-zakresy.md`. Klucz wpisuje sam do `.env`, a w WordPressie do `wp-config.php`. Uruchom wtyczkę bez `SILK_LIVE` i pokaż, co by powstało: liczby, kwoty i kody, bez danych klientek. Kod `dry_run_not_honored` zatrzymuje pracę: próba mogła zapisać naprawdę.

## 7. Oddanie

Przejdź z użytkownikiem `docs/lista-przed-produkcja.md`. Na koniec powiedz: co wtyczka robi, czego nie robi, gdzie widać błędy, jak ją wyłączyć i jak odwołać klucz. O `SILK_LIVE=1` decyduje użytkownik.
