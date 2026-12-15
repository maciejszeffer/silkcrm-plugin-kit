/** Uruchamianie Pythona i PHP z testów. Bez PHP na komputerze: `npm run test:docker`. */
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));

const works = (command: string, args: string[]) => spawnSync(command, args, { stdio: "ignore" }).status === 0;
export const hasPython = works("python3", ["--version"]);
export const hasPhp = works("php", ["-r", "exit(extension_loaded('curl') ? 0 : 1);"]);

/** Symulator żyje w tym samym procesie, więc podproces nie może go blokować. */
export function run(command: string, args: string[], env: Record<string, string | undefined> = {}, cwd = ROOT): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env } });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.once("error", reject).once("close", (code) => resolve({ code, output }));
  });
}
