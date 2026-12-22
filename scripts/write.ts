import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";

/**
 * Makes `dir` hold exactly `files`. A file that has not changed is not written
 * again, so the dev server reloads only what did.
 */
export function writeTree(dir: string, files: ReadonlyMap<string, string>) {
  for (const [path, content] of files) {
    const target = join(dir, path);
    if (existsSync(target) && readFileSync(target, "utf8") === content)
      continue;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    if (!files.has(relative(dir, path))) rmSync(path);
  }
}

export const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
