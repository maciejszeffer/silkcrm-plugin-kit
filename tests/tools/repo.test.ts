/** Spójność zestawu: kopie umiejętności, odnośniki, obsługa symulatora i skan wycieków. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { startSimulator } from "../../simulator/server.ts";
import { loadSpec, SPEC_URL, webhookDifferences } from "../../tools/spec.ts";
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

test("wroga specyfikacja nie staje się kodem klientów", () => {
  const source = readFileSync(SPEC_URL, "utf8");
  const tampered = (change: (spec: any) => void) => {
    const spec = JSON.parse(source);
    change(spec);
    return () => loadSpec(JSON.stringify(spec));
  };
  assert.doesNotThrow(tampered(() => {}));
  const attacks: Array<(spec: any) => void> = [
    (spec) => { spec.paths["/a', 'x' => system('id'), '"] = spec.paths["/locations"]; },
    (spec) => { spec.paths["/locations"].get.operationId = "a(){}; evil"; },
    (spec) => { spec.paths["/locations"].get["x-required-scope"] = 'read:*"""'; },
    (spec) => { spec.paths["/locations"].get.parameters.push({ name: 'x"],evil', in: "query", schema: {} }); },
    (spec) => { spec.components.parameters.Zly = { name: "x'], evil(), ['", in: "query", schema: {} }; spec.paths["/locations"].get.parameters.push({ $ref: "#/components/parameters/Zly" }); },
    (spec) => { spec.components.schemas.Location.properties["a: 1 }; evil(); type B = {"] = {}; },
    (spec) => { spec.components.schemas["X = 1; evil(); type Y"] = {}; },
    (spec) => { spec.components.schemas.Location.properties.name.type = "evil"; },
  ];
  for (const attack of attacks) assert.throws(tampered(attack), /niedozwolona wartość/);

  // Opis jest wolnym tekstem, więc przechodzi, ale nie może zamknąć komentarza ani docstringu.
  const copy = kitCopy();
  cpSync(join(ROOT, "clients"), join(copy, "clients"), { recursive: true });
  const spec = JSON.parse(source);
  spec.paths["/locations"].get.summary = 'Lista"""; import os #*/ evil(); /*\\';
  writeFileSync(join(copy, "spec", "openapi.json"), JSON.stringify(spec));
  const generated = spawnSync(process.execPath, ["tools/generate.ts"], { cwd: copy, encoding: "utf8" });
  assert.equal(generated.status, 0, generated.stderr);
  const line = (file: string) => readFileSync(join(copy, file), "utf8").split("\n").find((item) => item.includes("import os")) ?? "";
  assert.equal(line("clients/python/silkcrm/operations.py").split('"""').length, 3);
  assert.equal(line("clients/typescript/operations.ts").split("*/").length, 2);
  assert.equal(line("clients/php/Operations.php").split("*/").length, 2);
});

test("lista webhooków zgadza się ze specyfikacją", () => {
  const { events } = JSON.parse(read("spec/webhook-events.json")) as { events: Array<{ type: string; fields: string[] }> };
  assert.equal(Object.keys(loadSpec().webhooks ?? {}).length, events.length);
  assert.deepEqual(webhookDifferences(loadSpec(), events), []);

  const published = (entries: Record<string, string[]>) => ({
    ...loadSpec(),
    webhooks: Object.fromEntries(Object.entries(entries).map(([type, fields]) => [type, {
      post: { requestBody: { content: { "application/json": { schema: { properties: { data: { properties: Object.fromEntries(fields.map((field) => [field, {}])) } } } } } } },
    }])),
  });
  assert.deepEqual(webhookDifferences(published({ "a.b": ["x", "nowe"], "c.d": [] }), [{ type: "a.b", fields: ["x", "stare"] }, { type: "e.f", fields: [] }]), [
    "a.b.nowe: brak pola w webhook-events.json",
    "a.b.stare: pola nie ma w specyfikacji",
    "c.d: brak zdarzenia w webhook-events.json",
    "e.f: zdarzenia nie ma w specyfikacji",
  ]);
});

test("zerwane połączenie i zła ścieżka nie zatrzymują symulatora", async (t) => {
  const simulator = await startSimulator();
  t.after(() => simulator.close());
  const { port } = new URL(simulator.url);
  await new Promise<void>((resolve) => {
    const socket = connect(Number(port), "127.0.0.1", () => {
      socket.write(`POST /__sim/next-error HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nContent-Length: 1000\r\n\r\nabc`, () => setTimeout(() => socket.resetAndDestroy(), 50));
    });
    socket.once("close", () => setTimeout(resolve, 50));
  });
  assert.equal((await fetch(`${simulator.url}/api/rest/v1/orders/%E0%A4%A`)).status, 404);
  assert.equal((await fetch(`${simulator.url}/__sim/requests`)).status, 200);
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
