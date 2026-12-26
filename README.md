# Zestaw do budowy wtyczek SilkCRM

Własna integracja z [SilkCRM](https://silkcrm.net), napisana z pomocą Codexa albo Claude Code. Pobierasz to repozytorium, mówisz agentowi, czego potrzebujesz, a zestaw daje mu klienta API, symulator i zasady, które chronią przed kosztowną pomyłką.

```sh
git clone https://github.com/maciejszeffer/silkcrm-plugin-kit.git
cd silkcrm-plugin-kit
claude     # albo: codex
```

> Zbuduj wtyczkę, która po opłaceniu zamówienia w WooCommerce wydaje voucher w Silku.

Potrzebny jest Node 22.18 lub nowszy. Bez `npm install`: zestaw nie ma zależności potrzebnych do działania.

## Co da się zrobić dziś

| Obszar | Operacje |
|---|---|
| Oferta | salony, usługi, specjalistki, szablony karnetów |
| Sklep | voucher, karnet, zwrot, stan zamówienia, karta klientki |
| Wizyty | kalendarz, wolne terminy, szczegóły, zapis i zmiana wizyty |
| Zdarzenia | 9 typów webhooków: wizyty, klientki, płatności, opinie, leady |

**Czego API jeszcze nie ma:** odwoływania wizyt, zmiany usług i grafików, odczytu danych klientek. Wolne terminy są liczone jak dla recepcji, bez reguł rezerwacji online. Klientce, która umawia się sama, daj link do strony rezerwacji online salonu. Pełna lista operacji: [spec/openapi.json](spec/openapi.json), dokumentacja: [silkcrm.net/api](https://silkcrm.net/api).

Dostęp przez API jest w planie Pro i wyższych. Klucz tworzy salon.

## Co jest w środku

- `clients/`: klient REST API w TypeScript, PHP i Pythonie. Ten sam zestaw testów dla wszystkich trzech.
- `simulator/`: lokalny „Silk” do testów, bez klucza i bez sieci.
- `templates/`: connector na webhookach, wtyczka WooCommerce (vouchery i karnety), eksport danych.
- `tools/check.ts`: kontrola wtyczki przed uruchomieniem na prawdziwym kluczu.
- `AGENTS.md` i umiejętność `silkcrm-plugin`: zasady i przebieg pracy dla agenta.

```sh
npm run new-plugin -- moja-wtyczka --template connector-node
npm run simulator
npm run check -- plugins/moja-wtyczka
```

Wtyczka powstaje w `plugins/`, które git zestawu pomija. Załóż jej własne repozytorium.

## Zabezpieczenia

- Każdy zapis jest próbą, dopóki nie ustawisz `SILK_LIVE=1`.
- Klucz salonu wychodzi wyłącznie na `https://app.silkcrm.net`.
- Zapis bez klucza idempotencji nie wychodzi z programu, więc ponowienie nie wyda drugiego vouchera.
- Klient wysyła tylko operacje z publicznej specyfikacji.

To ochrona przed pomyłką. O dostępie do danych salonu zawsze decyduje serwer Silka: klucz, podpis, zakres i limity.

## Dokumentacja

[Klucze i zakresy](docs/klucze-i-zakresy.md) · [Podpis](docs/podpis.md) · [Idempotencja i ponowienia](docs/idempotencja.md) · [Webhooki](docs/webhooki.md) · [Dane osobowe](docs/rodo.md) · [Lista przed produkcją](docs/lista-przed-produkcja.md)

Pytanie o API: tech@silkcrm.net. Luka bezpieczeństwa: [SECURITY.md](SECURITY.md).

Kod na licencji [MIT](LICENSE). Nazwa i logo SilkCRM nie są nią objęte, patrz [TRADEMARK.md](TRADEMARK.md).
