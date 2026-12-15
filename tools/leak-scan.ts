/**
 * Szuka w plikach i w całej historii gita rzeczy, które nie mogą trafić do publicznego repozytorium.
 * Własne dodatkowe wzorce (po jednym wyrażeniu na wiersz) podaje plik ze zmiennej LEAK_SCAN_EXTRA:
 * trzymaj go poza repozytorium, bo sama lista też bywa poufna.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const vector = JSON.parse(readFileSync(new URL("../spec/signing-vector.json", import.meta.url), "utf8")) as { signing_secret: string };

/** Wartości przykładowe z publicznej dokumentacji. */
const ALLOWED = [vector.signing_secret];
const EMAIL = "adres e-mail";
const PATTERNS: Array<[string, RegExp]> = [
  ["klucz API", /silk_live_[A-Za-z0-9_-]{16,}/],
  ["sekret podpisu", /silk_sig_[a-f0-9]{32,}/],
  ["klucz prywatny", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["token usługi", /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|AKIA[A-Z0-9]{16}|AIza[\w-]{35}|xox[abp]-[\w-]{10,}|[sr]k_live_\w{16,})/],
  ["adres bazy z hasłem", /\b(postgres(ql)?|mysql|redis|rediss|mongodb(\+srv)?):\/\/[^\s:/@]+:[^\s@]+@/],
  ["ścieżka z prywatnego komputera", /(\/Users\/|\/home\/(?!node\b|runner\b)|[A-Z]:\\Users\\)\w+/],
  [EMAIL, /[\w.+-]+@(?!example\.(com|org)\b|users\.noreply\.github\.com\b)(?!silkcrm\.net\b)[\w-]+\.(com|net|org|pl|io|dev|expert|ai)\b/],
];

const extra = process.env.LEAK_SCAN_EXTRA;
if (extra) {
  for (const line of readFileSync(extra, "utf8").split("\n").map((item) => item.trim()).filter((item) => item && !item.startsWith("#"))) {
    PATTERNS.push(["prywatna lista", new RegExp(line, "i")]);
  }
}

function git(args: string[]): string {
  const result = spawnSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 512 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`git ${args[0]}: ${result.stderr}`);
  return result.stdout;
}

const found = new Set<string>();
function scan(where: string, text: string, skipEmail = false): void {
  for (const line of text.split("\n")) {
    const cleaned = ALLOWED.reduce((value, allowed) => value.replaceAll(allowed, ""), line);
    for (const [name, pattern] of PATTERNS) if (!(skipEmail && name === EMAIL) && pattern.test(cleaned)) found.add(`${where}: ${name}`);
  }
}

const files = git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).split("\0").filter(Boolean);
for (const file of files) {
  scan(`nazwa ${file}`, file);
  scan(file, readFileSync(`${ROOT}/${file}`, "utf8"));
}
const commits = spawnSync("git", ["rev-parse", "HEAD"], { cwd: ROOT }).status === 0 ? git(["rev-list", "--all"]).split("\n").filter(Boolean) : [];
for (const commit of commits) {
  const where = `commit ${commit.slice(0, 9)}`;
  // Autor, opis i dodane wiersze: to wszystko widać publicznie także po usunięciu pliku.
  // Adres autora zmiany z zewnątrz jest jego decyzją. Własnego pilnuje prywatna lista.
  scan(where, git(["show", "--no-patch", "--format=%an <%ae>%n%cn <%ce>%n%B", commit]), true);
  scan(where, git(["show", "--no-color", "--format=", "--unified=0", commit]));
}

if (found.size) {
  console.error([...found].join("\n"));
  console.error("\nUsunięcie pliku nie wystarcza: treść zostaje w historii. Klucz odwołaj, historię popraw przed wypchnięciem.");
  process.exit(1);
}
console.log(`Czysto: ${files.length} plików, ${commits.length} commitów${extra ? ", z prywatną listą" : ""}.`);
