import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { EventQueue } from "../src/queue.ts";
import { createWebhookServer } from "../src/server.ts";

const SECRET = "sekret-testowy";

async function setup(t: { after: (fn: () => void) => void }) {
  const queue = new EventQueue(":memory:");
  const server = createWebhookServer({ secret: SECRET, queue, onQueued: () => {} });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
    queue.close();
  });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhooks/silkcrm`;
  const send = async (delivery: string, secret = SECRET, body = JSON.stringify({ id: "e", type: "client.created", data: { client_id: "k1" } })) => {
    const timestamp = new Date().toISOString();
    const signature = createHmac("sha256", secret).update(`${timestamp}.${delivery}.${body}`).digest("hex");
    return (await fetch(url, { method: "POST", body, headers: { "x-beautycrm-delivery": delivery, "x-beautycrm-timestamp": timestamp, "x-beautycrm-signature": `sha256=${signature}` } })).status;
  };
  return { queue, send };
}

test("zły podpis = 401 i nic w kolejce", async (t) => {
  const { queue, send } = await setup(t);
  assert.equal(await send(randomUUID(), "inny-sekret"), 401);
  assert.equal(queue.count("pending"), 0);
});

test("powtórzona dostawa jest obsługiwana raz", async (t) => {
  const { queue, send } = await setup(t);
  const delivery = randomUUID();
  assert.deepEqual([await send(delivery), await send(delivery)], [200, 200]);
  const handled: string[] = [];
  await queue.process(async (event) => void handled.push(event.type));
  assert.equal(await send(delivery), 200);
  await queue.process(async (event) => void handled.push(event.type));
  assert.deepEqual(handled, ["client.created"]);
});

test("nieudana obsługa wraca, a po pięciu próbach zostaje do wyjaśnienia", async (t) => {
  const { queue, send } = await setup(t);
  await send(randomUUID());
  let now = Date.now();
  for (let i = 0; i < 5; i += 1) {
    await queue.process(async () => { throw new Error("awaria"); }, now);
    now += 3_600_000;
  }
  assert.equal(queue.count("failed"), 1);
  await queue.process(async () => {}, now);
  assert.equal(queue.storedPayloads(), 1);
  await queue.process(async () => {}, now + 40 * 24 * 3_600_000);
  assert.equal(queue.storedPayloads(), 0);
});

test("za duża treść = 413", async (t) => {
  const { send } = await setup(t);
  assert.equal(await send(randomUUID(), SECRET, "x".repeat(300_000)), 413);
});
