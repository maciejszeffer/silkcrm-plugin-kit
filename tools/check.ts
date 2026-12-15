/**
 * Kontrola wtyczki przed uruchomieniem na prawdziwym kluczu: `npm run check -- plugins/moja-wtyczka`.
 * Łapie typowe pomyłki. Nie zastępuje przeglądu kodu ani kontroli po stronie Silka.
 *
 * Chroni przed pomyłką. Kodu, który celowo obchodzi zabezpieczenia, nie wykryje.
 *
 * Wyjątek ma tylko reguła o trasach `/api/v…`: komentarz `silk-check-ok: powód` w tej linii. Każdy wypisujemy.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { isMain } from "./is-main.ts";
import { TEMPLATES } from "./new-plugin.ts";

export type Finding = { rule: string; file: string; line: number; message: string };

const KIT = fileURLToPath(new URL("..", import.meta.url));
const CODE = new Set([".ts", ".mts", ".js", ".mjs", ".cjs", ".tsx", ".jsx", ".php", ".py", ".sh", ".rb", ".go", ".vue", ".html"]);
/** Pliki uruchomieniowe: tam też da się po cichu włączyć prawdziwe zapisy. */
const CONFIG = /\.(ya?ml|json|toml|ini|conf|service)$|(^|[\\/])(Dockerfile|Procfile|Makefile)[^\\/]*$/;
/** Kopie publicznej specyfikacji. Tylko te pliki, nie cały katalog: w spec/ dałoby się inaczej schować kod. */
const SPEC_FILES = new Set(["openapi.json", "signing-vector.json", "webhook-events.json"].map((name) => join("spec", name)));
const SKIPPED_DIRS = new Set(["node_modules", "vendor", ".git", "__pycache__", "dist"]);
const ALLOW = /silk-check-ok:\s*(\S.*)/;

const SECRET = /silk_live_[A-Za-z0-9_-]{6,}|silk_sig_[a-f0-9]{16,}/;
const LINE_RULES: Array<{ rule: string; pattern: RegExp; message: string; testsAllowed?: boolean; inConfig?: boolean; excusable?: boolean }> = [
  { rule: "wlasne-wywolanie", pattern: /app\.silkcrm\.net|\/api\/rest\/v\d/, message: "Wołaj API wyłącznie przez klienta z katalogu silkcrm/." },
  // Ścieżka bez domeny. Pełny adres innego systemu z /api/v1 jest w porządku.
  { rule: "wlasne-wywolanie", pattern: /(?<!https?:\/\/[^\s'"`]*)\/api\/v\d/, excusable: true, message: "Wołaj API wyłącznie przez klienta z katalogu silkcrm/. Inne trasy nie są publicznym API i mogą zniknąć bez zapowiedzi." },
  { rule: "live-w-kodzie", pattern: /\blive['\x22]?\s*(=>|[:=])\s*(true|1)\b|SILK_LIVE['"]?\s*[,=:]\s*['"]?(true|1)\b/i, message: "Tryb prawdziwych zapisów włącza człowiek w konfiguracji (SILK_LIVE=1), nie kod.", testsAllowed: true, inConfig: true },
  { rule: "tls-wylaczony", pattern: /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED|verify\s*=\s*False|_create_unverified_context|CURLOPT_SSL_VERIFY(PEER|HOST)\s*(,|=>)\s*(false|0)|['"]sslverify['"]\s*=>\s*false/, inConfig: true, message: "Nie wyłączaj sprawdzania certyfikatu: klucz API trafiłby do każdego, kto podsłuchuje połączenie." },
];

function listFiles(root: string, dir = root): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : listFiles(root, path);
    return entry.isFile() && statSync(path).size < 2_000_000 ? [relative(root, path)] : [];
  });
}

function git(root: string, args: string[]): string | null {
  const result = spawnSync("git", ["-C", root, ...args], { encoding: "utf8" });
  return result.status === 0 ? result.stdout : null;
}

export function checkPlugin(directory: string): Finding[] {
  return inspectPlugin(directory).findings;
}

/** `notes` nie blokują, ale człowiek ma je zobaczyć: użyte wyjątki i włączone prawdziwe zapisy. */
export function inspectPlugin(directory: string): { findings: Finding[]; notes: string[] } {
  const root = resolve(directory);
  const findings: Finding[] = [];
  const notes: string[] = [];
  const add = (rule: string, file: string, line: number, message: string) => findings.push({ rule, file, line, message });
  const files = listFiles(root);
  const isEnv = (file: string) => /(^|[\\/])\.env(\..+)?$/.test(file) && !file.endsWith(".env.example");

  const tracked = new Set((git(root, ["ls-files", "-z"]) ?? "").split("\0").filter(Boolean));
  for (const file of files.filter(isEnv)) {
    if (tracked.has(file)) add("env-w-gicie", file, 1, "Plik z kluczami jest w repozytorium. Usuń go z gita i odwołaj klucz w Silku.");
  }
  const ignore = existsSync(join(root, ".gitignore")) ? readFileSync(join(root, ".gitignore"), "utf8") : "";
  if (!/^\.env$/m.test(ignore)) add("env-bez-gitignore", ".gitignore", 1, "Dopisz .env do .gitignore, zanim wpiszesz tam klucz.");

  let webhook: { file: string; line: number } | null = null;
  let verifies = false;
  for (const file of files) {
    if (isEnv(file)) {
      if (/^\s*(export\s+)?SILK_LIVE\s*=\s*['"]?1/m.test(readFileSync(join(root, file), "utf8"))) notes.push(`${file}: SILK_LIVE=1, wtyczka zapisuje w Silku naprawdę. Potwierdź, że włączył to człowiek.`);
      continue;
    }
    const vendored = file.split(sep)[0] === "silkcrm";
    const lines = readFileSync(join(root, file), "utf8").split("\n");
    const inTests = /(^|[\\/])tests?[\\/]/.test(file);
    lines.forEach((line, index) => {
      if (SECRET.test(line) && !SPEC_FILES.has(file)) add("sekret-w-kodzie", file, index + 1, "Klucz albo sekret w pliku. Przenieś go do .env i odwołaj ten klucz w Silku.");
      const code = CODE.has(extname(file));
      if (vendored || SPEC_FILES.has(file) || (!code && !CONFIG.test(file))) return;
      // Liczy się wywołanie, nie import ani wzmianka w komentarzu.
      if (/(verifyWebhook|verify_webhook|Webhook::verify)\s*\(/.test(line) && !/^\s*(\/\/|#|\*|\/\*)/.test(line)) verifies = true;
      if (code && /x-beautycrm-|SILK_WEBHOOK_SECRET|webhooks?\/silk/i.test(line)) webhook ??= { file, line: index + 1 };
      const reason = ALLOW.exec(line)?.[1];
      for (const { rule, pattern, message, testsAllowed, inConfig, excusable } of LINE_RULES) {
        if (!pattern.test(line) || (testsAllowed && inTests) || (!code && !inConfig)) continue;
        if (excusable && reason) notes.push(`${file}:${index + 1}: wyjątek od [${rule}], powód: ${reason}`);
        else add(rule, file, index + 1, message);
      }
    });
  }
  const unverified = webhook as { file: string; line: number } | null;
  if (unverified && !verifies) add("webhook-bez-podpisu", unverified.file, unverified.line, "Każdy może wysłać żądanie na ten adres. Najpierw verifyWebhook z surową treścią, potem obsługa.");

  checkClientUnchanged(root, add);
  return { findings, notes };
}

/** Zabezpieczenia siedzą w kliencie, więc jego lokalna zmiana po cichu je wyłącza. */
function checkClientUnchanged(root: string, add: (rule: string, file: string, line: number, message: string) => void): void {
  const marker = join(root, ".silkcrm-kit.json");
  const template = existsSync(marker) ? (JSON.parse(readFileSync(marker, "utf8")) as { template?: string }).template : undefined;
  const source = template && Object.hasOwn(TEMPLATES, template) ? join(KIT, TEMPLATES[template] ?? "") : null;
  if (!source) return add("brak-znacznika", ".silkcrm-kit.json", 1, "Wtyczkę załóż przez npm run new-plugin: bez znacznika nie da się sprawdzić klienta.");
  const original = listFiles(source);
  const copied = existsSync(join(root, "silkcrm")) ? listFiles(join(root, "silkcrm")) : [];
  for (const file of new Set([...original, ...copied])) {
    const ours = join(source, file);
    const theirs = join(root, "silkcrm", file);
    if (!existsSync(ours) || !existsSync(theirs) || !readFileSync(ours).equals(readFileSync(theirs))) {
      add("zmieniony-klient", join("silkcrm", file), 1, "Klient różni się od zestawu. Nie edytuj go; przywróć: npm run new-plugin -- <nazwa> --refresh.");
    }
  }
}

if (isMain(import.meta.url)) {
  const target = process.argv[2];
  if (!target || !existsSync(target)) {
    console.error("Podaj katalog wtyczki: npm run check -- plugins/moja-wtyczka");
    process.exit(2);
  }
  const { findings, notes } = inspectPlugin(target);
  for (const note of notes) console.log(`Uwaga: ${note}`);
  for (const { rule, file, line, message } of findings) console.error(`${file}:${line}  [${rule}]  ${message}`);
  console.log(findings.length ? `\nDo poprawy: ${findings.length}.` : "Kontrola przeszła. Dalej: docs/lista-przed-produkcja.md.");
  process.exit(findings.length ? 1 : 0);
}
