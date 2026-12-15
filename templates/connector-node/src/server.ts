import { realpathSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { pathToFileURL } from "node:url";
import { SilkClient, SilkWebhookError, verifyWebhook } from "../silkcrm/index.ts";
import { handleEvent } from "./handle-event.ts";
import { EventQueue } from "./queue.ts";

const MAX_BODY_BYTES = 256 * 1024;

async function readBody(request: IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

export function createWebhookServer(options: { secret: string; queue: EventQueue; onQueued: () => void }): Server {
  return createServer((request, response) => {
    void (async () => {
      if (request.method !== "POST" || request.url !== "/webhooks/silkcrm") return response.writeHead(404).end();
      const rawBody = await readBody(request);
      if (!rawBody) return response.writeHead(413, { connection: "close" }).end();
      const { deliveryId, event } = verifyWebhook({ secret: options.secret, rawBody, headers: request.headers });
      options.queue.add(deliveryId, event);
      response.writeHead(200).end();
      options.onQueued();
    })().catch((error: unknown) => {
      if (error instanceof SilkWebhookError) {
        console.warn(`Odrzucona dostawa: ${error.code}`);
        return response.writeHead(401).end();
      }
      console.error(`Błąd odbioru: ${error instanceof Error ? error.name : "nieznany"}`);
      response.writeHead(500).end();
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const secret = process.env.SILK_WEBHOOK_SECRET;
  if (!secret) throw new Error("Ustaw SILK_WEBHOOK_SECRET w .env.");
  let client: SilkClient | undefined;
  const silk = () => (client ??= SilkClient.fromEnv());
  const queue = new EventQueue(process.env.QUEUE_FILE ?? "queue.sqlite");
  let running = false;
  const work = async () => {
    if (running) return;
    running = true;
    try {
      while (await queue.process((event, deliveryId) => handleEvent(event, deliveryId, silk)));
    } finally {
      running = false;
    }
  };
  const start = () => void work().catch((error: unknown) => console.error(`Kolejka: ${error instanceof Error ? error.name : "błąd"}`));
  setInterval(start, 15_000);
  const port = Number(process.env.PORT ?? 3000);
  createWebhookServer({ secret, queue, onQueued: start }).listen(port, () =>
    console.log(`Connector słucha na porcie ${port}. Zapisy do Silka: ${process.env.SILK_LIVE === "1" ? "PRAWDZIWE" : "próba"}.`));
}
