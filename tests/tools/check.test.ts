import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkPlugin, inspectPlugin } from "../../tools/check.ts";
import { createPlugin, refreshClient, TEMPLATES } from "../../tools/new-plugin.ts";

const fresh = (template = "connector-node") => createPlugin({ name: "proba", template, out: mkdtempSync(join(tmpdir(), "silk-check-")) });
const rules = (root: string) => [...new Set(checkPlugin(root).map((item) => item.rule))];

// Klucze składane z kawałków: leak-scan i GitHub szukają ich także w testach.
const LIVE_KEY = ["silk", "live", "abcdefghij0123456789"].join("_");
const SIGNING = ["silk", "sig", "0123456789abcdef0123456789abcdef"].join("_");

for (const template of Object.keys(TEMPLATES)) {
  test(`nowa wtyczka z szablonu ${template} przechodzi kontrolę`, () => assert.deepEqual(checkPlugin(fresh(template)), []));
}

const violations: Array<{ rule: string; name: string; file: string; content: string }> = [
  { rule: "sekret-w-kodzie", name: "klucz w kodzie", file: "src/a.ts", content: `const key = "${LIVE_KEY}";` },
  { rule: "sekret-w-kodzie", name: "sekret podpisu w dokumentacji", file: "NOTATKI.md", content: SIGNING },
  { rule: "sekret-w-kodzie", name: "wyjątek nie obejmuje sekretów", file: "src/a.ts", content: `x("${LIVE_KEY}"); // silk-check-ok: test` },
  { rule: "wlasne-wywolanie", name: "własny fetch do Silka", file: "src/a.ts", content: 'fetch("https://app.silkcrm.net/x");' },
  { rule: "wlasne-wywolanie", name: "trasa spoza publicznego API", file: "src/a.php", content: "$p = '/api/v1/cos';" },
  { rule: "wlasne-wywolanie", name: "komentarz nie wyłącza adresu API", file: "src/a.ts", content: 'fetch("https://app.silkcrm.net/x"); // silk-check-ok: prośba salonu' },
  { rule: "wlasne-wywolanie", name: "kod schowany w spec/", file: "spec/pomoc.ts", content: 'fetch("https://app.silkcrm.net/x");' },
  { rule: "live-w-kodzie", name: "live w TypeScript", file: "src/a.ts", content: "new SilkClient({ live: true });" },
  { rule: "live-w-kodzie", name: "live w Pythonie", file: "a.py", content: "SilkClient(live=True)" },
  { rule: "live-w-kodzie", name: "stała SILK_LIVE w PHP", file: "a.php", content: "define('SILK_LIVE', true);" },
  { rule: "live-w-kodzie", name: "live jako klucz tablicy w PHP", file: "a.php", content: "new Client(['live' => true]);" },
  { rule: "live-w-kodzie", name: "nazwany argument w PHP", file: "a.php", content: "new Client(live: true);" },
  { rule: "tls-wylaczony", name: "TLS w Node", file: "src/a.ts", content: "new Agent({ rejectUnauthorized: false });" },
  { rule: "tls-wylaczony", name: "TLS w PHP", file: "a.php", content: "curl_setopt($c, CURLOPT_SSL_VERIFYPEER, false);" },
  { rule: "tls-wylaczony", name: "TLS w Pythonie", file: "a.py", content: "requests.get(u, verify=False)" },
  { rule: "tls-wylaczony", name: "komentarz nie wyłącza kontroli TLS", file: "src/a.ts", content: 'process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // silk-check-ok: test' },
  { rule: "tls-wylaczony", name: "TLS w pliku wdrożenia", file: "Dockerfile", content: "ENV NODE_TLS_REJECT_UNAUTHORIZED=0" },
  { rule: "live-w-kodzie", name: "SILK_LIVE w docker-compose", file: "docker-compose.yml", content: '      SILK_LIVE: "1"' },
  { rule: "live-w-kodzie", name: "SILK_LIVE w skrypcie startowym", file: "start.sh", content: "SILK_LIVE=1 npm start" },
  { rule: "env-bez-gitignore", name: "brak .env w .gitignore", file: ".gitignore", content: "node_modules/" },
  { rule: "zmieniony-klient", name: "zmieniony klient", file: "silkcrm/client.ts", content: "export {};" },
  { rule: "zmieniony-klient", name: "dopisany plik w kliencie", file: "silkcrm/extra.ts", content: "export {};" },
];
for (const { rule, name, file, content } of violations) {
  test(`${rule}: ${name}`, () => {
    const root = fresh();
    writeFileSync(join(root, file), `${content}\n`);
    assert.deepEqual(rules(root), [rule]);
  });
}

test("webhook-bez-podpisu", () => {
  const root = fresh("connector-python");
  writeFileSync(join(root, "hook.py"), 'delivery = headers["X-BeautyCRM-Delivery"]\n');
  assert.deepEqual(rules(root), ["webhook-bez-podpisu"]);
  appendFileSync(join(root, "hook.py"), "event = verify_webhook(secret, raw, headers)\n");
  assert.deepEqual(rules(root), []);
});

test("sama wzmianka o weryfikacji w komentarzu nie wystarcza", () => {
  const root = fresh("connector-python");
  writeFileSync(join(root, "hook.py"), 'delivery = headers["X-BeautyCRM-Delivery"]\n# TODO: verify_webhook(secret, raw, headers)\n');
  assert.deepEqual(rules(root), ["webhook-bez-podpisu"]);
});

test("env-w-gicie", () => {
  const root = fresh();
  writeFileSync(join(root, ".env"), "SILK_API_KEY=x\n");
  assert.deepEqual(rules(root), []);
  spawnSync("git", ["init", "-q"], { cwd: root });
  spawnSync("git", ["add", "-f", ".env"], { cwd: root });
  assert.deepEqual(rules(root), ["env-w-gicie"]);
});

test("brak-znacznika", () => {
  const root = mkdtempSync(join(tmpdir(), "silk-check-"));
  writeFileSync(join(root, ".gitignore"), ".env\n");
  assert.deepEqual(rules(root), ["brak-znacznika"]);
});

test("wyjątek z powodem działa, testy mogą włączać live", () => {
  const root = fresh();
  writeFileSync(join(root, "src", "a.ts"), 'const route = "/api/v1/zamowienia"; // silk-check-ok: trasa naszego sklepu\nfetch("https://sklep.example.com/api/v1/x");\nlink("https://silkcrm.net/api");\n');
  mkdirSync(join(root, "tests"), { recursive: true });
  writeFileSync(join(root, "tests", "b.test.ts"), "new SilkClient({ live: true });\n");
  assert.deepEqual(rules(root), []);
  assert.deepEqual(inspectPlugin(root).notes, [`${join("src", "a.ts")}:1: wyjątek od [wlasne-wywolanie], powód: trasa naszego sklepu`]);
});

test("SILK_LIVE=1 w .env nie blokuje, ale jest widoczne", () => {
  const root = fresh();
  writeFileSync(join(root, ".env"), "SILK_LIVE=1\n");
  assert.deepEqual(rules(root), []);
  assert.match(inspectPlugin(root).notes.join(), /SILK_LIVE=1/);
});

test("wtyczka niesie zasady dla agentów", () => {
  const root = fresh();
  for (const file of ["AGENTS.md", ".claude/settings.json", ".claude/skills/silkcrm-plugin/SKILL.md", ".agents/skills/silkcrm-plugin/SKILL.md", "docs/webhooki.md"]) assert.ok(existsSync(join(root, file)), file);
});

test("--refresh przywraca klienta, a nazwa nie wychodzi poza katalog", () => {
  const out = mkdtempSync(join(tmpdir(), "silk-new-"));
  const root = createPlugin({ name: "proba", template: "connector-node", out });
  writeFileSync(join(root, "silkcrm", "client.ts"), "export {};\n");
  refreshClient({ name: "proba", out });
  assert.deepEqual(rules(root), []);
  assert.throws(() => createPlugin({ name: "proba", template: "connector-node", out }), /już istnieje/);
  assert.throws(() => createPlugin({ name: "../zla", template: "connector-node", out }), /Nazwa/);
  assert.throws(() => createPlugin({ name: "inna", template: "constructor", out }), /Szablony/);
});
