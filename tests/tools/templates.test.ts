/** Wtyczka świeżo utworzona z szablonu działa na symulatorze, zanim twórca cokolwiek zmieni. */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { startSimulator } from "../../simulator/server.ts";
import { createPlugin } from "../../tools/new-plugin.ts";
import { hasPhp, hasPython, ROOT, run } from "../run.ts";

const fresh = (template: string) => createPlugin({ name: "proba", template, out: mkdtempSync(join(tmpdir(), "silk-szablon-")) });
const unless = (available: boolean, reason: string) => ({ skip: process.env.CI ? false : !available && reason });

test("connector-node: testy", async () => {
  const root = fresh("connector-node");
  const { code, output } = await run(process.execPath, ["--test", "tests/connector.test.ts"], { NODE_TEST_CONTEXT: undefined }, root);
  assert.equal(code, 0, output);
  assert.match(output, /pass 4/);
});

test("connector-node: typy", unless(existsSync(join(ROOT, "node_modules/typescript")), "najpierw npm ci"), async () => {
  const root = fresh("connector-node");
  symlinkSync(join(ROOT, "node_modules"), join(root, "node_modules"));
  writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ extends: join(ROOT, "tsconfig.json"), include: ["src", "silkcrm", "tests"] }));
  const { code, output } = await run(process.execPath, [join(ROOT, "node_modules/typescript/bin/tsc"), "-p", "."], {}, root);
  assert.equal(code, 0, output);
});

test("connector-python: testy na symulatorze", unless(hasPython, "brak python3"), async (t) => {
  const simulator = await startSimulator();
  t.after(() => simulator.close());
  const { code, output } = await run("python3", ["-m", "unittest", "discover", "-s", "tests"], { SILK_API_URL: simulator.url, SILK_API_KEY: "silk_sim_readonly", SILK_SIGNING_SECRET: "silk_sim_sig_readonly", PYTHONDONTWRITEBYTECODE: "1" }, fresh("connector-python"));
  assert.equal(code, 0, output);
  assert.doesNotMatch(output, /skipped|Ran 0/);
});

for (const live of ["", "1"]) {
  test(`woocommerce-plugin: ${live ? "prawdziwy zapis" : "próba"} na symulatorze`, unless(hasPhp, "brak PHP, uruchom npm run test:docker"), async (t) => {
    const simulator = await startSimulator();
    t.after(() => simulator.close());
    const { code, output } = await run("php", ["tests/test-voucher-sync.php"], { SILK_API_URL: simulator.url, TEST_LIVE: live }, fresh("woocommerce-plugin"));
    assert.equal(code, 0, output);
  });
}
