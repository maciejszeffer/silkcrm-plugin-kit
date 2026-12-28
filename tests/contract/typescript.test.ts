import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inspect } from "node:util";
import { SilkApiError, SilkClient, SilkClientError, SilkWebhookError, idempotencyKeyFrom, signRequest, verifyWebhook } from "../../clients/typescript/index.ts";
import { startSimulator } from "../../simulator/server.ts";
import { validate } from "../../simulator/validate.ts";
import { listOperations, loadSpec } from "../../tools/spec.ts";

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const cases = read("./cases.json");
const vector = read("../../spec/signing-vector.json");
const spec = loadSpec();
const responseSchemas = new Map(listOperations(spec).map((operation) => [operation.id, operation.responseSchema]));
const at = (value: any, path: string) => path.split(".").reduce((item, key) => item?.[key], value);

test("podpis zgadza się z publicznym wektorem", () => {
  const input = { secret: vector.signing_secret, timestamp: vector.timestamp, nonce: vector.nonce, method: vector.method, path: vector.path, body: vector.body };
  assert.equal(signRequest(input), `v1=${vector.signature_hex}`);
  assert.notEqual(signRequest({ ...input, body: `${vector.body} ` }), `v1=${vector.signature_hex}`);
});

test("klucze idempotencji", () => {
  for (const { parts, expected } of cases.idempotencyKeys) assert.equal(idempotencyKeyFrom(...parts), expected);
});

test("konfiguracja", () => {
  for (const { name, baseUrl, apiKey, error } of cases.config) {
    const create = () => new SilkClient({ apiKey, signingSecret: "s", baseUrl });
    if (error) assert.throws(create, (thrown: unknown) => thrown instanceof SilkClientError && thrown.code === error, name);
    else assert.doesNotThrow(create, name);
  }
});

test("webhooki", () => {
  for (const { name, body, headers, now, error } of cases.webhooks.cases) {
    const run = () => verifyWebhook({ secret: cases.webhooks.secret, rawBody: body, headers, now: now * 1000 });
    if (error) assert.throws(run, (thrown: unknown) => thrown instanceof SilkWebhookError && thrown.code === error, name);
    else assert.equal(run().deliveryId, cases.webhooks.deliveryId, name);
  }
});

test("wywołania na symulatorze", async (t) => {
  const simulator = await startSimulator();
  t.after(() => simulator.close());
  const saved = new Map<string, string>();
  const fill = (value: unknown): any =>
    typeof value === "string" && value.startsWith("$") ? saved.get(value.slice(1))
    : Array.isArray(value) ? value.map(fill)
    : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fill(item)]))
    : value;
  for (const item of cases.calls) {
    await t.test(item.name, async () => {
      if (item.forceError) await fetch(`${simulator.url}/__sim/next-error`, { method: "POST", body: JSON.stringify(item.forceError) });
      let sleeps = 0;
      const role = item.credentials ?? "shop";
      const client: any = new SilkClient({ apiKey: `silk_sim_${role}`, signingSecret: `silk_sim_sig_${role}`, baseUrl: simulator.url, live: item.live, sleep: async () => void (sleeps += 1) });
      const args = [...fill(item.path ?? []), ...(item.body ? [fill(item.body), { idempotencyKey: item.key }] : item.query ? [item.query] : [])];
      const { expect } = item;
      let result: any;
      try {
        result = await client[item.operation](...args);
      } catch (error) {
        if (expect.apiError) assert.ok(error instanceof SilkApiError, String(error));
        else if (expect.clientError) assert.ok(error instanceof SilkClientError, String(error));
        else throw error;
        assert.equal(error.code, expect.apiError ?? expect.clientError);
        for (const [path, value] of Object.entries(expect.details ?? {})) assert.equal(at((error as SilkApiError).details, path), value, path);
        assert.ok(!inspect(error, { depth: 9 }).includes(`silk_sim_sig_${role}`));
      }
      if (expect.sleeps !== undefined) assert.equal(sleeps, expect.sleeps);
      if (!expect.status) return assert.equal(result, undefined);
      assert.equal(result.status, expect.status);
      for (const field of ["dryRun", "replayed"]) if (field in expect) assert.equal(result[field], expect[field], field);
      // Wtyczka uczy się kształtu odpowiedzi na symulatorze, więc musi on być taki jak w specyfikacji.
      const schema = responseSchemas.get(item.operation);
      if (schema) assert.deepEqual(validate(spec, { $ref: `#/components/schemas/${schema}` }, result.data), []);
      if (expect.sha256) assert.equal(createHash("sha256").update(result.data).digest("hex"), expect.sha256);
      for (const [path, value] of Object.entries(expect.data ?? {})) assert.equal(at(result.data, path), fill(value), path);
      for (const [name, path] of Object.entries(item.save ?? {})) saved.set(name, at(result.data, path as string));
    });
  }
});

test("próba dodania usługi niczego nie zostawia w cenniku", async (t) => {
  const simulator = await startSimulator();
  t.after(() => simulator.close());
  const client = new SilkClient({ apiKey: "silk_sim_manager", signingSecret: "silk_sim_sig_manager", baseUrl: simulator.url });
  const before = (await client.listManagedServices()).data;
  const { body } = cases.calls.find((item: { name: string }) => item.name === "próba dodania usługi");
  await client.createService(body, { idempotencyKey: "usluga:proba" });
  assert.deepEqual((await client.listManagedServices()).data, before);
});

test("klucz i sekret nie wychodzą przez wypisanie klienta", () => {
  const client = new SilkClient({ apiKey: "silk_live_tajny", signingSecret: "silk_sig_tajny" });
  assert.ok(!inspect(client, { showHidden: true, depth: 9 }).includes("tajny"));
  assert.ok(!JSON.stringify(client).includes("tajny"));
});

test("przekierowanie jest odrzucane, a klucz nie idzie dalej", async () => {
  const calls: string[] = [];
  const client = new SilkClient({ apiKey: "silk_live_x", signingSecret: "s", fetch: (async (url: string) => {
    calls.push(url);
    return new Response(null, { status: 302, headers: { location: "https://example.com" } });
  }) as typeof fetch });
  await assert.rejects(client.listLocations(), { code: "redirect_refused" });
  assert.equal(calls.length, 1);
});

test("po błędzie sieci klient ponawia z nowym podpisem i tym samym kluczem idempotencji", async () => {
  const seen: Headers[] = [];
  const client = new SilkClient({ apiKey: "silk_live_x", signingSecret: "s", live: true, sleep: async () => {}, fetch: (async (_url: string, init: RequestInit) => {
    seen.push(new Headers(init.headers));
    throw new TypeError("fetch failed: Bearer silk_live_x");
  }) as typeof fetch });
  await assert.rejects(client.voidVoucher("v1", { external_order_id: "1" }, { idempotencyKey: "k1" }), (error: Error) => !error.message.includes("silk_live"));
  assert.equal(seen.length, 4);
  assert.equal(new Set(seen.map((headers) => headers.get("silk-nonce"))).size, 4);
  assert.deepEqual([...new Set(seen.map((headers) => headers.get("idempotency-key")))], ["k1"]);
});

test("odpowiedź bez potwierdzenia próby zatrzymuje pracę", async () => {
  const answer = (headers: Record<string, string>) => new SilkClient({ apiKey: "silk_live_x", signingSecret: "s", fetch: (async () => new Response('{"id":"v1"}', { status: 201, headers })) as typeof fetch });
  const write = (client: SilkClient) => client.voidVoucher("v1", { external_order_id: "1" }, { idempotencyKey: "k1" });
  await assert.rejects(write(answer({})), { code: "dry_run_not_honored" });
  assert.equal((await write(answer({ "silk-dry-run": "1" }))).dryRun, true);
});

test("strona zamiast pliku PDF nie staje się fakturą", async () => {
  const client = new SilkClient({ apiKey: "silk_live_x", signingSecret: "s", fetch: (async () => new Response("<html>", { headers: { "content-type": "text/html" } })) as typeof fetch });
  await assert.rejects(client.getBillingInvoicePdf("f1"), { code: "response_invalid" });
});

test("klient odmawia pracy w przeglądarce", () => {
  Object.defineProperty(globalThis, "document", { value: {}, configurable: true });
  try {
    assert.throws(() => new SilkClient({ apiKey: "silk_live_x", signingSecret: "s" }), { code: "config_browser" });
  } finally {
    Reflect.deleteProperty(globalThis, "document");
  }
});
