import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Czy moduł uruchomiono jako program. Porównuje ścieżki po rozwinięciu dowiązań i spacji. */
export function isMain(moduleUrl: string): boolean {
  return process.argv[1] !== undefined && moduleUrl === pathToFileURL(realpathSync(process.argv[1])).href;
}
