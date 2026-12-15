# Eksport oferty salonu (Python)

Pobiera salony i ich usługi, zapisuje `oferta.json` i `oferta.csv`. Tylko odczyt, klucz z zakresem „Tylko odczyt”.

1. `cp .env.example .env`
2. W katalogu zestawu: `npm run simulator`
3. `set -a; . ./.env; set +a; python3 export_services.py --out export`

Bez zależności, Python 3.9+. Uruchamiaj z harmonogramu najwyżej kilka razy dziennie: oferta zmienia się rzadko.
