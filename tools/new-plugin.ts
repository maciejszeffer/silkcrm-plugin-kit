/**
 * Zakłada nową wtyczkę z szablonu, razem z klientem API:
 *   npm run new-plugin -- moja-wtyczka --template connector-node
 *   npm run new-plugin -- moja-wtyczka --refresh      podmienia samego klienta na wersję z zestawu
 * `--out <katalog>` zmienia miejsce (domyślnie `plugins/`, poza gitem zestawu).
 */
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { isMain } from "./is-main.ts";

const KIT = fileURLToPath(new URL("..", import.meta.url));

/** Katalog klienta w zestawie dla szablonu. Wtyczka ma go zawsze w `silkcrm/`. */
export const TEMPLATES: Record<string, string> = {
  "connector-node": "clients/typescript",
  "connector-python": "clients/python/silkcrm",
  "woocommerce-plugin": "clients/php",
};

const skipCache = (source: string) => !/__pycache__|\.pyc$/.test(source);

function copyClient(template: string, target: string): void {
  cpSync(join(KIT, TEMPLATES[template] ?? ""), join(target, "silkcrm"), { recursive: true, filter: skipCache });
}

export function createPlugin(input: { name: string; template: string; out: string }): string {
  if (!/^[a-z][a-z0-9-]{1,49}$/.test(input.name)) throw new Error("Nazwa: małe litery, cyfry i myślniki, np. vouchery-sklep.");
  if (!Object.hasOwn(TEMPLATES, input.template)) throw new Error(`Szablony: ${Object.keys(TEMPLATES).join(", ")}.`);
  const target = resolve(input.out, input.name);
  if (existsSync(target)) throw new Error(`Katalog już istnieje: ${target}`);
  cpSync(join(KIT, "templates", input.template), target, { recursive: true, filter: skipCache });
  copyClient(input.template, target);
  // Wtyczka dostaje własne repozytorium, więc zasady dla agentów idą razem z nią.
  for (const item of ["AGENTS.md", "CLAUDE.md", ".claude", ".agents", "docs", "spec"]) {
    cpSync(join(KIT, item), join(target, item), { recursive: true, filter: (source) => !source.endsWith("settings.local.json") });
  }
  writeFileSync(join(target, ".silkcrm-kit.json"), `${JSON.stringify({ template: input.template }, null, 2)}\n`);
  // npm pomija `.gitignore` w paczkach, więc szablon trzyma go pod inną nazwą.
  writeFileSync(join(target, ".gitignore"), readFileSync(join(KIT, "templates", "gitignore"), "utf8"));
  return target;
}

export function refreshClient(input: { name: string; out: string }): string {
  const target = resolve(input.out, input.name);
  const { template } = JSON.parse(readFileSync(join(target, ".silkcrm-kit.json"), "utf8")) as { template: string };
  if (!Object.hasOwn(TEMPLATES, template)) throw new Error(`Nieznany szablon: ${template}`);
  copyClient(template, target);
  cpSync(join(KIT, "spec"), join(target, "spec"), { recursive: true });
  return target;
}

if (isMain(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { template: { type: "string" }, out: { type: "string", default: join(KIT, "plugins") }, refresh: { type: "boolean", default: false } },
  });
  try {
    const name = positionals[0] ?? "";
    const target = values.refresh ? refreshClient({ name, out: values.out }) : createPlugin({ name, template: values.template ?? "", out: values.out });
    console.log(`${values.refresh ? "Odświeżono klienta" : "Utworzono"}: ${target}\nPliki: ${readdirSync(target).join(", ")}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
