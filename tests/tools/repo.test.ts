/** Spójność zestawu: kopie umiejętności, odnośniki, obsługa symulatora i skan wycieków. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { startSimulator } from "../../simulator/server.ts";
import { ROOT } from "../run.ts";

const read = (file: string) => readFileSync(join(ROOT, file), "utf8");

test("Codex i Claude Code dostają tę samą umiejętność", () => {
  assert.equal(read(".agents/skills/silkcrm-plugin/SKILL.md"), read(".claude/skills/silkcrm-plugin/SKILL.md"));
  assert.equal(read("CLAUDE.md").trim(), "@AGENTS.md");
});

test("odnośniki i ścieżki w dokumentach istnieją", () => {
  const docs = ["AGENTS.md", ".claude/skills/silkcrm-plugin/SKILL.md", ...readdirSync(ROOT).filter((file) => file.endsWith(".md")), ...readdirSync(join(ROOT, "docs")).map((file) => `docs/${file}`)];
  for (const doc of docs) {
    const text = read(doc);
    for (const [, target = ""] of text.matchAll(/\]\((?!https?:|#|mailto:)([^)#]+)/g)) assert.ok(existsSync(join(ROOT, dirname(doc), target)), `${doc} -> ${target}`);
    for (const [, target = ""] of text.matchAll(/`((?:docs|spec|clients|tools|simulator)\/[\w./-]*)`/g)) assert.ok(existsSync(join(ROOT, target)), `${doc} -> ${target}`);
  }
});

test("strona w przeglądarce nie steruje symulatorem", async (t) => {
  const simulator = await startSimulator();
  t.after(() => simulator.close());
  const post = (headers: Record<string, string>) => fetch(`${simulator.url}/__sim/next-error`, { method: "POST", headers, body: '{"code":"rate_limited"}' });
  assert.equal((await post({ origin: "https://example.com" })).status, 404);
  assert.ok((await post({})).ok);
});

function kitCopy(): string {
  const copy = mkdtempSync(join(tmpdir(), "silk-leak-"));
  for (const path of ["tools", "spec", "package.json"]) cpSync(join(ROOT, path), join(copy, path), { recursive: true });
  git(copy, "init", "-q");
  return copy;
}
function git(cwd: string, ...args: string[]): void {
  const result = spawnSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
}
const scan = (cwd: string, env: Record<string, string> = {}) => spawnSync(process.execPath, ["tools/leak-scan.ts"], { cwd, encoding: "utf8", env: { ...process.env, LEAK_SCAN_EXTRA: "", ...env } });

test("leak-scan: czysta kopia przechodzi, wyciek w pliku i w historii nie", () => {
  const copy = kitCopy();
  git(copy, "add", "-A");
  git(copy, "commit", "-qm", "start");
  assert.equal(scan(copy).status, 0, scan(copy).stderr);

  const samples = [["silk", "live", "abcdefghij0123456789"].join("_"), ["postgres", "://u:haslo@db.example.com/x"].join(""), ["/Us", "ers/ktos/projekt"].join(""), ["ktos", "@", "firma.pl"].join("")];
  for (const sample of samples) {
    writeFileSync(join(copy, "notatka.txt"), sample);
    assert.equal(scan(copy).status, 1, sample);
  }
  // Wyciek usunięty w następnym commicie nadal jest w historii.
  git(copy, "add", "-A");
  git(copy, "commit", "-qm", "wyciek");
  writeFileSync(join(copy, "notatka.txt"), "czysto");
  git(copy, "commit", "-qam", "poprawka");
  const after = scan(copy);
  assert.equal(after.status, 1);
  assert.match(after.stderr, /^commit /m);
});

test("leak-scan: prywatna lista spoza repozytorium", () => {
  const copy = kitCopy();
  mkdirSync(join(copy, "docs"));
  writeFileSync(join(copy, "docs", "a.md"), "nazwa-poufna\n");
  const list = join(mkdtempSync(join(tmpdir(), "silk-lista-")), "lista.txt");
  writeFileSync(list, "# komentarz\nnazwa-poufna\n");
  assert.equal(scan(copy).status, 0);
  assert.equal(scan(copy, { LEAK_SCAN_EXTRA: list }).status, 1);
});
