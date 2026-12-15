import assert from "node:assert/strict";
import { test } from "node:test";
import { startSimulator } from "../../simulator/server.ts";
import { hasPhp, hasPython, run } from "../run.ts";

// W CI brak języka to błąd, nie pominięcie.
const needed = process.env.CI ? false : undefined;

test("klient Python przechodzi wspólny zestaw", { skip: needed ?? (!hasPython && "brak python3") }, async (t) => {
  const simulator = await startSimulator();
  t.after(() => simulator.close());
  const { code, output } = await run("python3", ["tests/contract/python_driver.py"], { SIMULATOR_URL: simulator.url, PYTHONDONTWRITEBYTECODE: "1" });
  assert.equal(code, 0, output);
});

test("klient PHP przechodzi wspólny zestaw", { skip: needed ?? (!hasPhp && "brak PHP z cURL, uruchom npm run test:docker") }, async (t) => {
  const simulator = await startSimulator();
  t.after(() => simulator.close());
  const { code, output } = await run("php", ["tests/contract/php_driver.php"], { SIMULATOR_URL: simulator.url });
  assert.equal(code, 0, output);
});
