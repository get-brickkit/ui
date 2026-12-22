/*
 * Serves a folder the way static hosts do: `/docs/x` answers with
 * `docs/x.html`, and an unknown address with `404.html` and status 404.
 *
 *   bun scripts/static-server.ts dist/client 5291
 */
import { existsSync, statSync } from "node:fs";
import { join, normalize } from "node:path";

export function serveStatic(dir: string, port: number) {
  const file = (path: string) => {
    const full = join(dir, normalize(path));
    return full.startsWith(dir) && existsSync(full) && statSync(full).isFile()
      ? Bun.file(full)
      : null;
  };
  return Bun.serve({
    port,
    fetch(request) {
      const path = decodeURIComponent(new URL(request.url).pathname);
      const found =
        file(path === "/" ? "/index.html" : path) ?? file(`${path}.html`);
      if (found) return new Response(found);
      const missing = file("/404.html");
      return new Response(missing ?? "Not found", {
        status: 404,
        headers: missing ? { "content-type": "text/html" } : {},
      });
    },
  });
}

if (import.meta.main) {
  const [dir = "dist/client", port = "5291"] = process.argv.slice(2);
  const server = serveStatic(join(process.cwd(), dir), Number(port));
  console.log(`http://localhost:${server.port}`);
}
