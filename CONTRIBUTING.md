# Współpraca

Błąd w zestawie albo w dokumentacji zgłoś przez Issues. Luki bezpieczeństwa wyłącznie według [SECURITY.md](SECURITY.md). Prośby o nowe operacje API wysyłaj na tech@silkcrm.net: zestaw odwzorowuje publiczną specyfikację i sam ich nie doda.

Przed zmianą:

```sh
npm ci
npm run typecheck
npm test              # TypeScript i Python, PHP jeśli jest zainstalowany
npm run test:docker   # komplet języków w kontenerze
npm run leak-scan
```

- Zachowanie klientów musi być takie samo w trzech językach. Przypadek dopisujesz w `tests/contract/cases.json`.
- Klienci i symulator nie mają zależności uruchomieniowych i tak zostaje.
- W przykładach używaj zmyślonych danych, domeny `example.com` i kluczy `silk_sim_`.
