/**
 * Pobiera publiczną specyfikację API i generuje klientów od nowa: `npm run sync-spec`.
 * Czyta wyłącznie publiczny adres, bez klucza. `--check` tylko zgłasza różnicę (kod 1).
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { listOperations, loadSpec, SPEC_URL, webhookDifferences } from "./spec.ts";

const SOURCE = "https://app.silkcrm.net/api/rest/v1/openapi.json";

const response = await fetch(SOURCE, { redirect: "error", signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`${SOURCE}: HTTP ${response.status}`);
const spec = loadSpec(await response.text());
const operations = listOperations(spec);
if (!operations.length || spec.servers[0]?.url !== "https://app.silkcrm.net/api/rest/v1") throw new Error("Pobrany dokument nie wygląda na specyfikację SilkCRM.");

const events = JSON.parse(readFileSync(new URL("../spec/webhook-events.json", import.meta.url), "utf8")).events;
const differences = webhookDifferences(spec, events);
if (differences.length) {
  console.error(`Webhooki w specyfikacji są inne niż w spec/webhook-events.json:\n- ${differences.join("\n- ")}`);
  process.exitCode = 1;
}

const next = `${JSON.stringify(spec, null, 2)}\n`;
const current = readFileSync(SPEC_URL, "utf8");
if (next === current) {
  console.log(`Specyfikacja aktualna: wersja ${spec.info.version}, operacji ${operations.length}.`);
} else if (process.argv.includes("--check")) {
  console.error("Publiczna specyfikacja się zmieniła. Uruchom: npm run sync-spec");
  process.exit(1);
} else {
  const before = new Set(listOperations(loadSpec(current)).map((item) => item.id));
  writeFileSync(SPEC_URL, next);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("./generate.ts", import.meta.url))], { stdio: "inherit" });
  if (result.status !== 0) process.exit(1);
  const added = operations.filter((item) => !before.has(item.id)).map((item) => item.id);
  const removed = [...before].filter((id) => !operations.some((item) => item.id === id));
  console.log("Przejrzyj zmiany przed commitem: git diff spec clients");
  console.log(`Wersja ${spec.info.version}. Nowe operacje: ${added.join(", ") || "brak"}. Usunięte: ${removed.join(", ") || "brak"}.`);
}
